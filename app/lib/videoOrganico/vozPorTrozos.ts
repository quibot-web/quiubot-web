import "server-only";
// Voz por trozos (29 nov 2026). Antes la voz se pedía de una sola vez
// (~30 s) y Whisper, en audios largos, a veces perdía la frase corta del
// final ("Comenta A o B."): el control de voz incompleta tumbaba el reel
// entero aunque la voz la había dicho. Ahora:
//   1. La narración se parte en trozos cortos (1-2 frases, ≤ 22 palabras).
//   2. Cada trozo: voz en WAV (duración exacta) + Whisper de ESE trozo.
//   3. Si un trozo llegó incompleto, se repite SOLO ese trozo (hasta 3 veces
//      en total); si aun así no alinea, se queda el mejor intento y sus
//      palabras faltantes usan tiempos estimados (un aviso, nunca un error).
//   4. Los trozos se unen con una pausa corta, en el orden de la historia,
//      con los tiempos de Whisper corridos a su lugar en el audio final.
// Una falla de red de un trozo se reintenta igual; solo si un trozo no
// consigue voz en 3 intentos la generación falla (con un mensaje claro).
import { alinearPalabras, vozIncompleta } from "./alinearPalabras";
import { detectarSilenciosPcm } from "./detectarSilenciosReales";
import { llamarTranscripcion, llamarTTS, subirAudioACloudinary, type CredencialesCloudinary, type PalabraConTiempo, type ResultadoGenerarVoz } from "./generarVoz";

export const MAX_PALABRAS_TROZO = 22;
export const INTENTOS_POR_TROZO = 3;
export const PAUSA_ENTRE_TROZOS_S = 0.2;
const TROZOS_EN_PARALELO = 3;

type Narracion = { id: string; narracion: string };
const contar = (t: string) => t.split(/\s+/).filter(Boolean).length;

// Frases seguidas mientras no pasen de MAX_PALABRAS_TROZO (una frase más
// larga va sola). Devuelve los índices de las frases de cada trozo.
export function partirEnTrozos(narraciones: Narracion[], maxPalabras = MAX_PALABRAS_TROZO): number[][] {
  const trozos: number[][] = [];
  let actual: number[] = [];
  let palabras = 0;
  narraciones.forEach((n, i) => {
    const w = contar(n.narracion);
    if (actual.length && palabras + w > maxPalabras) {
      trozos.push(actual);
      actual = [];
      palabras = 0;
    }
    actual.push(i);
    palabras += w;
  });
  if (actual.length) trozos.push(actual);
  return trozos;
}

export type AudioPcm = { sampleRate: number; canales: number; bitsPorMuestra: number; datos: Uint8Array };

// Lee un WAV PCM (el de OpenAI puede traer el tamaño de "data" en 0xFFFFFFFF
// por ser streaming: entonces se toma hasta el final del archivo).
export function leerWav(buf: ArrayBuffer): AudioPcm {
  const v = new DataView(buf);
  const texto = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (buf.byteLength < 44 || texto(0) !== "RIFF" || texto(8) !== "WAVE") throw new Error("La voz no llegó como WAV válido.");
  let o = 12;
  let fmt: { sampleRate: number; canales: number; bitsPorMuestra: number } | null = null;
  while (o + 8 <= buf.byteLength) {
    const id = texto(o);
    const tam = v.getUint32(o + 4, true);
    if (id === "fmt ") fmt = { canales: v.getUint16(o + 10, true), sampleRate: v.getUint32(o + 12, true), bitsPorMuestra: v.getUint16(o + 22, true) };
    if (id === "data") {
      if (!fmt) throw new Error("WAV sin formato antes de los datos.");
      const fin = tam === 0xffffffff || o + 8 + tam > buf.byteLength ? buf.byteLength : o + 8 + tam;
      const bytesPorBloque = fmt.canales * (fmt.bitsPorMuestra / 8);
      const largo = fin - (o + 8);
      return { ...fmt, datos: new Uint8Array(buf, o + 8, largo - (largo % bytesPorBloque)) };
    }
    o += 8 + tam + (tam % 2);
  }
  throw new Error("WAV sin datos de audio.");
}

export function duracionS(a: AudioPcm): number {
  return a.datos.byteLength / (a.sampleRate * a.canales * (a.bitsPorMuestra / 8));
}

export function escribirWav(a: Omit<AudioPcm, "datos">, datos: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(44 + datos.byteLength);
  const v = new DataView(buf);
  const escribir = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  const bytesPorMuestra = a.bitsPorMuestra / 8;
  escribir(0, "RIFF");
  v.setUint32(4, 36 + datos.byteLength, true);
  escribir(8, "WAVE");
  escribir(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, a.canales, true);
  v.setUint32(24, a.sampleRate, true);
  v.setUint32(28, a.sampleRate * a.canales * bytesPorMuestra, true);
  v.setUint16(32, a.canales * bytesPorMuestra, true);
  v.setUint16(34, a.bitsPorMuestra, true);
  escribir(36, "data");
  v.setUint32(40, datos.byteLength, true);
  new Uint8Array(buf, 44).set(datos);
  return buf;
}

export type TrozoGenerado = { audio: AudioPcm; wav: ArrayBuffer; palabras: PalabraConTiempo[]; faltas: string[]; intentos: number };

async function intentarTrozo(narr: Narracion[], openaiKey: string, voz: string): Promise<Omit<TrozoGenerado, "intentos">> {
  const wav = await llamarTTS(openaiKey, narr.map((n) => n.narracion).join(" "), voz, "wav");
  const audio = leerWav(wav);
  const palabras = await llamarTranscripcion(openaiKey, wav, { nombre: "trozo.wav", tipo: "audio/wav" });
  return { audio, wav, palabras, faltas: vozIncompleta(alinearPalabras(narr, palabras)) };
}

// Un trozo con sus reintentos: se repite si llega incompleto o si falla la
// red; gana el intento con menos faltas.
export async function generarTrozo(narr: Narracion[], openaiKey: string, voz: string, intentos = INTENTOS_POR_TROZO): Promise<TrozoGenerado> {
  let mejor: TrozoGenerado | null = null;
  let ultimoError: unknown = null;
  for (let k = 1; k <= intentos; k++) {
    try {
      const r = await intentarTrozo(narr, openaiKey, voz);
      if (!mejor || r.faltas.length < mejor.faltas.length) mejor = { ...r, intentos: k };
      if (r.faltas.length === 0) return mejor;
    } catch (err) {
      ultimoError = err;
      // Sin créditos o llave inválida: reintentar no sirve.
      if (/no tiene créditos|insufficient_quota|invalid_api_key|Incorrect API key/i.test(String(err))) throw err;
    }
  }
  if (mejor) return mejor;
  throw ultimoError instanceof Error ? ultimoError : new Error(String(ultimoError));
}

async function enParalelo<T, R>(items: T[], limite: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let siguiente = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, items.length) }, async () => {
      while (siguiente < items.length) {
        const i = siguiente++;
        out[i] = await fn(items[i], i);
      }
    })
  );
  return out;
}

// Une los trozos en un solo audio con PAUSA_ENTRE_TROZOS_S entre ellos y
// corre los tiempos de Whisper de cada trozo a su lugar en el audio final.
export function unirTrozos(trozos: Pick<TrozoGenerado, "audio" | "palabras">[], pausaS = PAUSA_ENTRE_TROZOS_S): { wav: ArrayBuffer; palabras: PalabraConTiempo[]; duracion_s: number } {
  const base = trozos[0].audio;
  for (const t of trozos) {
    if (t.audio.sampleRate !== base.sampleRate || t.audio.canales !== base.canales || t.audio.bitsPorMuestra !== base.bitsPorMuestra) throw new Error("Los trozos de voz llegaron con formatos distintos.");
  }
  const bytesPorSegundo = base.sampleRate * base.canales * (base.bitsPorMuestra / 8);
  const bloque = base.canales * (base.bitsPorMuestra / 8);
  const bytesPausa = Math.round((pausaS * bytesPorSegundo) / bloque) * bloque;
  const total = trozos.reduce((s, t) => s + t.audio.datos.byteLength, 0) + bytesPausa * (trozos.length - 1);
  const datos = new Uint8Array(total); // ceros = silencio en PCM con signo
  const palabras: PalabraConTiempo[] = [];
  let cursor = 0;
  trozos.forEach((t, i) => {
    const desfase = cursor / bytesPorSegundo;
    datos.set(t.audio.datos, cursor);
    for (const p of t.palabras) palabras.push({ texto: p.texto, inicio_s: p.inicio_s + desfase, fin_s: p.fin_s + desfase });
    cursor += t.audio.datos.byteLength + (i < trozos.length - 1 ? bytesPausa : 0);
  });
  return { wav: escribirWav(base, datos), palabras, duracion_s: total / bytesPorSegundo };
}

export type ResultadoVozPorTrozos = ResultadoGenerarVoz & { avisos: string[]; trozos: number; reintentos: number };

export async function generarVozPorTrozos(
  narraciones: Narracion[],
  opciones: { openaiKey: string; voz: string; cloudinary: CredencialesCloudinary }
): Promise<ResultadoVozPorTrozos> {
  const grupos = partirEnTrozos(narraciones);
  const generados = await enParalelo(grupos, TROZOS_EN_PARALELO, (g) => generarTrozo(g.map((i) => narraciones[i]), opciones.openaiKey, opciones.voz));
  const unido = unirTrozos(generados);
  // Silencios medidos sobre el PCM unido (sin ffmpeg: no abre WAV).
  const silencios = detectarSilenciosPcm(leerWav(unido.wav));
  const audioUrl = await subirAudioACloudinary(unido.wav, opciones.cloudinary, "wav");
  const avisos = generados.flatMap((t, k) => (t.faltas.length ? [`trozo ${k + 1} (${grupos[k].map((i) => narraciones[i].id).join(", ")}): ${t.faltas.join("; ")} -- tiempos estimados`] : []));
  return { audioUrl, palabras: unido.palabras, silencios, avisos, trozos: grupos.length, reintentos: generados.reduce((s, t) => s + t.intentos - 1, 0) };
}
