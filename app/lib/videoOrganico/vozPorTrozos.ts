import "server-only";
// Voz por trozos (29 nov 2026; una voz por frase desde el 30 nov 2026).
// Antes la voz se pedía de una sola vez (~30 s) y Whisper, en audios
// largos, a veces perdía la frase corta del final. Ahora:
//   1. Cada frase es su propia voz (WAV, duración exacta) + Whisper de ESA
//      frase. Dónde está su voz se mide en el PCM (tramoConVoz).
//   2. Si Whisper no reconoce la frase, se repite SOLO esa frase (hasta 3
//      veces en total); si aun así no, sus palabras se reparten en su voz
//      medida (un aviso, nunca un error).
//   3. Las frases se unen con una pausa corta, en el orden de la historia,
//      cada una con sus palabras corridas a su lugar en el audio final:
//      ninguna frase queda sin su tramo de audio real.
// Una falla de red se reintenta igual; solo si una frase no consigue voz
// en 3 intentos la generación falla (con un mensaje claro).
import { COBERTURA_MINIMA_FRASE, alinearPalabras } from "./alinearPalabras";
import { detectarSilenciosPcm } from "./detectarSilenciosReales";
import { llamarTranscripcion, llamarTTS, subirAudioACloudinary, type CredencialesCloudinary, type PalabraConTiempo, type ResultadoGenerarVoz } from "./generarVoz";

export const INTENTOS_POR_TROZO = 3;
export const PAUSA_ENTRE_TROZOS_S = 0.2;
const TROZOS_EN_PARALELO = 3;

type Narracion = { id: string; narracion: string };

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

// ---------- Una voz por frase (30 nov 2026, causa de fondo) ----------
// Antes un trozo juntaba 1-2 frases y el límite entre ellas lo decidía
// Whisper: si no oía una frase, esa frase quedaba sin tiempo propio y su
// audio pegado a la anterior (el cartel de la pregunta no salía). Ahora
// cada frase es su propia voz: dónde empieza y termina en el audio unido
// se SABE (se mide la energía del PCM de esa frase), y Whisper solo ubica
// las palabras DENTRO de ese tramo. Si Whisper falla en una frase, sus
// palabras se reparten en el tramo medido (aviso, nunca un error).

// Tramo con voz de un audio: de la primera a la última ventana de 10 ms
// con energía sobre el umbral (con un margen corto). Sin voz: todo.
export const UMBRAL_TRAMO_DB = -40;
export function tramoConVoz(a: AudioPcm, umbralDb = UMBRAL_TRAMO_DB): { inicio_s: number; fin_s: number } {
  const dur = duracionS(a);
  if (a.bitsPorMuestra !== 16) return { inicio_s: 0, fin_s: dur };
  const muestras = new Int16Array(a.datos.buffer, a.datos.byteOffset, Math.floor(a.datos.byteLength / 2));
  const porVentana = Math.max(1, Math.round(a.sampleRate * 0.01)) * a.canales;
  const umbral = 32768 * Math.pow(10, umbralDb / 20);
  let primera = -1;
  let ultima = -1;
  for (let v = 0; v * porVentana < muestras.length; v++) {
    let suma = 0;
    const fin = Math.min(muestras.length, (v + 1) * porVentana);
    for (let i = v * porVentana; i < fin; i++) suma += muestras[i] * muestras[i];
    if (Math.sqrt(suma / (fin - v * porVentana)) >= umbral) {
      if (primera < 0) primera = v;
      ultima = v;
    }
  }
  if (primera < 0) return { inicio_s: 0, fin_s: dur };
  return { inicio_s: Math.max(0, primera * 0.01 - 0.03), fin_s: Math.min(dur, (ultima + 1) * 0.01 + 0.03) };
}

// Las palabras de una frase dentro de su tramo con voz. Con Whisper: sus
// tiempos, llevados al tramo (la primera empieza donde empieza la voz y la
// última termina donde termina). Sin Whisper (o casi sin palabras): se
// reparten en el tramo según el largo de cada palabra.
export function palabrasDeFrase(n: Narracion, palabrasWhisper: PalabraConTiempo[], voz: { inicio_s: number; fin_s: number }): { palabras: PalabraConTiempo[]; faltas: string[]; encontradas: number; total: number } {
  const al = alinearPalabras([n], palabrasWhisper);
  const { encontradas, total } = al.cobertura[0] ?? { encontradas: 0, total: 0 };
  // Por frase basta con que Whisper encuentre la mitad de sus palabras (las
  // demás se interpolan entre las encontradas); el 85 % global era para
  // toda la historia junta ("trescientos mil" escrito "300 mil" no es falta).
  const faltas = total > 0 && encontradas / total < COBERTURA_MINIMA_FRASE ? [`${n.id}: Whisper encontró ${encontradas} de ${total} palabras`] : [];
  // Sin nada de Whisper, la alineación no devuelve palabras: las de la frase.
  const alineadas = al.palabrasPorEscena[0]?.palabras ?? [];
  const textos = alineadas.length ? alineadas.map((p) => p.texto) : n.narracion.trim().split(/\s+/).filter(Boolean);
  if (!textos.length) return { palabras: [], faltas, encontradas, total };
  if (faltas.length) {
    const pesos = textos.map((t) => Math.max(2, t.replace(/[^\p{L}\p{N}]/gu, "").length));
    const suma = pesos.reduce((a, b) => a + b, 0);
    let t0 = voz.inicio_s;
    const palabras = textos.map((texto, i) => {
      const d = ((voz.fin_s - voz.inicio_s) * pesos[i]) / suma;
      const p = { texto, inicio_s: t0, fin_s: t0 + d };
      t0 += d;
      return p;
    });
    return { palabras, faltas, encontradas, total };
  }
  const dentro = (x: number) => Math.max(voz.inicio_s, Math.min(voz.fin_s, x));
  const palabras = al.palabrasPorEscena[0].palabras.map((p) => ({ texto: p.texto, inicio_s: dentro(p.inicio_s), fin_s: dentro(Math.max(p.inicio_s, p.fin_s)) }));
  palabras[0] = { ...palabras[0], inicio_s: voz.inicio_s };
  palabras[palabras.length - 1] = { ...palabras[palabras.length - 1], fin_s: voz.fin_s };
  return { palabras, faltas, encontradas, total };
}

export type FraseGenerada = { audio: AudioPcm; voz: { inicio_s: number; fin_s: number }; palabras: PalabraConTiempo[]; faltas: string[]; encontradas: number; total: number; intentos: number };

async function intentarFrase(n: Narracion, openaiKey: string, voz: string): Promise<Omit<FraseGenerada, "intentos">> {
  const wav = await llamarTTS(openaiKey, n.narracion, voz, "wav");
  const audio = leerWav(wav);
  const tramo = tramoConVoz(audio);
  // Whisper que falla (red, respuesta rara) no tumba la frase: sus palabras
  // se reparten en el tramo medido.
  let whisper: PalabraConTiempo[] = [];
  try {
    whisper = await llamarTranscripcion(openaiKey, wav, { nombre: "frase.wav", tipo: "audio/wav" });
  } catch (err) {
    if (/no tiene créditos|insufficient_quota|invalid_api_key|Incorrect API key/i.test(String(err))) throw err;
  }
  return { audio, voz: tramo, ...palabrasDeFrase(n, whisper, tramo) };
}

// Una frase con sus reintentos: se repite si Whisper no la reconoce (puede
// ser una voz cortada) o si falla la red; gana el intento con menos faltas.
export async function generarFrase(n: Narracion, openaiKey: string, voz: string, intentos = INTENTOS_POR_TROZO): Promise<FraseGenerada> {
  let mejor: FraseGenerada | null = null;
  let ultimoError: unknown = null;
  for (let k = 1; k <= intentos; k++) {
    try {
      const r = await intentarFrase(n, openaiKey, voz);
      if (!mejor || r.faltas.length < mejor.faltas.length) mejor = { ...r, intentos: k };
      if (r.faltas.length === 0) return mejor;
    } catch (err) {
      ultimoError = err;
      // Sin créditos o llave inválida: reintentar no sirve.
      if (/no tiene créditos|insufficient_quota|invalid_api_key|Incorrect API key/i.test(String(err))) throw err;
    }
  }
  // Se usaron todos los intentos (el mejor puede ser uno anterior).
  if (mejor) return { ...mejor, intentos };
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

// Une las frases en un solo audio con PAUSA_ENTRE_TROZOS_S entre ellas y
// corre los tiempos de cada una a su lugar en el audio final. Devuelve
// también dónde quedó la voz de cada frase (medida, no estimada).
export function unirTrozos(trozos: (Pick<FraseGenerada, "audio" | "palabras"> & { voz?: FraseGenerada["voz"] })[], pausaS = PAUSA_ENTRE_TROZOS_S): { wav: ArrayBuffer; palabras: PalabraConTiempo[]; porTrozo: PalabraConTiempo[][]; tramos: { inicio_s: number; fin_s: number }[]; duracion_s: number } {
  const base = trozos[0].audio;
  for (const t of trozos) {
    if (t.audio.sampleRate !== base.sampleRate || t.audio.canales !== base.canales || t.audio.bitsPorMuestra !== base.bitsPorMuestra) throw new Error("Los trozos de voz llegaron con formatos distintos.");
  }
  const bytesPorSegundo = base.sampleRate * base.canales * (base.bitsPorMuestra / 8);
  const bloque = base.canales * (base.bitsPorMuestra / 8);
  const bytesPausa = Math.round((pausaS * bytesPorSegundo) / bloque) * bloque;
  const total = trozos.reduce((s, t) => s + t.audio.datos.byteLength, 0) + bytesPausa * (trozos.length - 1);
  const datos = new Uint8Array(total); // ceros = silencio en PCM con signo
  const porTrozo: PalabraConTiempo[][] = [];
  const tramos: { inicio_s: number; fin_s: number }[] = [];
  let cursor = 0;
  trozos.forEach((t, i) => {
    const desfase = cursor / bytesPorSegundo;
    datos.set(t.audio.datos, cursor);
    porTrozo.push(t.palabras.map((p) => ({ texto: p.texto, inicio_s: p.inicio_s + desfase, fin_s: p.fin_s + desfase })));
    const v = t.voz ?? { inicio_s: 0, fin_s: duracionS(t.audio) };
    tramos.push({ inicio_s: v.inicio_s + desfase, fin_s: v.fin_s + desfase });
    cursor += t.audio.datos.byteLength + (i < trozos.length - 1 ? bytesPausa : 0);
  });
  return { wav: escribirWav(base, datos), palabras: porTrozo.flat(), porTrozo, tramos, duracion_s: total / bytesPorSegundo };
}

export type ResultadoVozPorTrozos = ResultadoGenerarVoz & {
  avisos: string[];
  trozos: number;
  reintentos: number;
  // Las palabras de cada frase, siempre dentro de su propia voz medida.
  palabrasPorEscena?: { escena_id: string; palabras: PalabraConTiempo[] }[];
  // Dónde está la voz de cada frase en el audio unido (medido en el PCM).
  tramosPorEscena?: { escena_id: string; inicio_s: number; fin_s: number }[];
  puntaje?: number;
};

export async function generarVozPorTrozos(
  narraciones: Narracion[],
  opciones: { openaiKey: string; voz: string; cloudinary: CredencialesCloudinary }
): Promise<ResultadoVozPorTrozos> {
  const generadas = await enParalelo(narraciones, TROZOS_EN_PARALELO, (n) => generarFrase(n, opciones.openaiKey, opciones.voz));
  const unido = unirTrozos(generadas);
  // Silencios medidos sobre el PCM unido (sin ffmpeg: no abre WAV).
  const silencios = detectarSilenciosPcm(leerWav(unido.wav));
  const audioUrl = await subirAudioACloudinary(unido.wav, opciones.cloudinary, "wav");
  const avisos = generadas.flatMap((t, k) => (t.faltas.length ? [`frase ${narraciones[k].id}: ${t.faltas.join("; ")} -- palabras repartidas en su voz medida`] : []));
  const total = generadas.reduce((s, t) => s + t.total, 0);
  return {
    audioUrl,
    palabras: unido.palabras,
    silencios,
    avisos,
    trozos: narraciones.length,
    reintentos: generadas.reduce((s, t) => s + t.intentos - 1, 0),
    palabrasPorEscena: narraciones.map((n, k) => ({ escena_id: n.id, palabras: unido.porTrozo[k] })),
    tramosPorEscena: narraciones.map((n, k) => ({ escena_id: n.id, ...unido.tramos[k] })),
    puntaje: total ? generadas.reduce((s, t) => s + t.encontradas, 0) / total : 0,
  };
}
