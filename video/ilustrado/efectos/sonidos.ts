// Sonidos de los efectos, SINTETIZADOS POR CÓDIGO (1 dic 2026): 100 %
// originales, sin archivos de terceros (osciladores, ruido con semilla
// fija y envolventes). Si algún día se usa una biblioteca, solo con
// licencia comercial verificada y registrada.
//
// Todo se mezcla en UNA pista para el reel (un solo <Audio>), con volumen
// bajo y atenuada automáticamente bajo la voz: la voz siempre manda. Puro.
import type { EfectoSonidoKit, TipoSonido } from "./emociones";

export const SR_EFECTOS = 44100;
// Pico de un efecto sin voz encima (-18 dBFS) y cuánto baja bajo la voz
// (x0,3 = -10,5 dB más: ~-28,5 dBFS, la voz TTS pica cerca de -3 dBFS).
export const NIVEL_EFECTOS = 0.125;
export const NIVEL_BAJO_LA_VOZ = 0.3;
// La atenuación arranca un poco antes de cada palabra y suelta un poco después.
const ANTES_DE_VOZ_S = 0.08;
const DESPUES_DE_VOZ_S = 0.1;
const RAMPA_DUCK_S = 0.05;

// Ruido blanco determinista (mismo sonido en cada render).
function ruido(semilla: number): () => number {
  let x = semilla >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5;
    x >>>= 0;
    return (x / 4294967296) * 2 - 1;
  };
}
const muestrasDe = (s: number) => Math.round(s * SR_EFECTOS);
const TAU = Math.PI * 2;

function normalizar(a: Float32Array): Float32Array {
  let pico = 0;
  for (const v of a) pico = Math.max(pico, Math.abs(v));
  if (pico > 0) for (let i = 0; i < a.length; i++) a[i] /= pico;
  return a;
}

// Golpe grave con caída de tono (latido, golpe).
function bombo(a: Float32Array, desde: number, f0: number, f1: number, dur: number, amp: number): void {
  const n = muestrasDe(dur);
  let fase = 0;
  for (let i = 0; i < n && desde + i < a.length; i++) {
    const t = i / SR_EFECTOS;
    const f = f1 + (f0 - f1) * Math.exp(-t * 18);
    fase += (TAU * f) / SR_EFECTOS;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / (dur * 0.35));
    a[desde + i] += amp * env * Math.sin(fase);
  }
}

export function sintetizar(tipo: TipoSonido): Float32Array {
  switch (tipo) {
    case "latido": {
      // lub-dub
      const a = new Float32Array(muestrasDe(0.55));
      bombo(a, 0, 85, 48, 0.22, 1);
      bombo(a, muestrasDe(0.2), 75, 44, 0.2, 0.7);
      return normalizar(a);
    }
    case "golpe": {
      // Golpe grave (momento duro): bombo largo y un poco de ruido sordo.
      const a = new Float32Array(muestrasDe(0.9));
      bombo(a, 0, 110, 38, 0.8, 1);
      const r = ruido(7);
      let lp = 0;
      for (let i = 0; i < muestrasDe(0.25); i++) {
        lp += 0.04 * (r() - lp);
        a[i] += 2.2 * lp * Math.exp(-i / muestrasDe(0.06));
      }
      return normalizar(a);
    }
    case "tictac": {
      // Cuatro tics alternados (tic, tac), clic seco con un tono corto.
      const a = new Float32Array(muestrasDe(2.1));
      const r = ruido(11);
      for (let k = 0; k < 4; k++) {
        const desde = muestrasDe(k * 0.5);
        const f = k % 2 ? 1900 : 2500;
        for (let i = 0; i < muestrasDe(0.04); i++) {
          const t = i / SR_EFECTOS;
          a[desde + i] += (0.6 * Math.sin(TAU * f * t) + 0.4 * r()) * Math.exp(-t / 0.006);
        }
      }
      return normalizar(a);
    }
    case "vibracion": {
      // Zumbido del celular: dos pulsos de ~150 Hz con armónicos.
      const a = new Float32Array(muestrasDe(0.75));
      for (const [ini, dur] of [[0, 0.28], [0.42, 0.28]] as const) {
        const desde = muestrasDe(ini);
        for (let i = 0; i < muestrasDe(dur); i++) {
          const t = i / SR_EFECTOS;
          const env = Math.min(1, t / 0.01, (dur - t) / 0.02);
          const onda = Math.sin(TAU * 150 * t) + 0.5 * Math.sin(TAU * 300 * t) + 0.3 * Math.sin(TAU * 450 * t);
          a[desde + i] += env * onda * (0.8 + 0.2 * Math.sin(TAU * 22 * t));
        }
      }
      return normalizar(a);
    }
    case "chaching": {
      // "cha" (ruido corto) + "ching" (campana metálica: parciales inarmónicos).
      const a = new Float32Array(muestrasDe(0.8));
      const r = ruido(23);
      let hp = 0;
      let prev = 0;
      for (let i = 0; i < muestrasDe(0.07); i++) {
        const x = r();
        hp = 0.85 * (hp + x - prev);
        prev = x;
        a[i] += 0.5 * hp * Math.exp(-i / muestrasDe(0.02));
      }
      const desde = muestrasDe(0.1);
      for (let i = 0; i < muestrasDe(0.65); i++) {
        const t = i / SR_EFECTOS;
        let v = 0;
        for (const [f, g] of [[1760, 1], [2650, 0.6], [3960, 0.4], [5310, 0.25]] as const) v += g * Math.sin(TAU * f * t);
        a[desde + i] += v * Math.min(1, t / 0.002) * Math.exp(-t / 0.16);
      }
      return normalizar(a);
    }
    case "whoosh": {
      // Ruido filtrado que sube y baja (cambio de escena).
      const dur = 0.4;
      const a = new Float32Array(muestrasDe(dur));
      const r = ruido(31);
      let lp = 0;
      for (let i = 0; i < a.length; i++) {
        const t = i / a.length;
        const corte = 0.02 + 0.18 * Math.sin(Math.PI * t);
        lp += corte * (r() - lp);
        a[i] = lp * Math.sin(Math.PI * t) ** 2;
      }
      return normalizar(a);
    }
    case "pop": {
      // Pop suave: tono que cae rápido.
      const a = new Float32Array(muestrasDe(0.12));
      let fase = 0;
      for (let i = 0; i < a.length; i++) {
        const t = i / SR_EFECTOS;
        fase += (TAU * (320 + 600 * Math.exp(-t * 60))) / SR_EFECTOS;
        a[i] = Math.sin(fase) * Math.min(1, t / 0.002) * Math.exp(-t / 0.03);
      }
      return normalizar(a);
    }
  }
}

// Volumen de cada tipo (relativo a NIVEL_EFECTOS): los graves suenan menos fuerte al oído.
const GANANCIA: Record<TipoSonido, number> = { golpe: 1, latido: 1, chaching: 0.7, vibracion: 0.6, tictac: 0.55, whoosh: 0.6, pop: 0.6 };

// Ganancia de la pista en cada muestra: baja bajo la voz (con rampas).
export function gananciaBajoLaVoz(total: number, voz: { inicio_s: number; fin_s: number }[]): Float32Array {
  const g = new Float32Array(total).fill(1);
  const rampa = muestrasDe(RAMPA_DUCK_S);
  for (const v of voz) {
    const a = muestrasDe(v.inicio_s - ANTES_DE_VOZ_S);
    const b = muestrasDe(v.fin_s + DESPUES_DE_VOZ_S);
    for (let i = Math.max(0, a - rampa); i < Math.min(total, b + rampa); i++) {
      const k = i < a ? (a - i) / rampa : i > b ? (i - b) / rampa : 0;
      g[i] = Math.min(g[i], NIVEL_BAJO_LA_VOZ + (1 - NIVEL_BAJO_LA_VOZ) * Math.min(1, k));
    }
  }
  return g;
}

// La pista de efectos del reel (mono, SR_EFECTOS), ya atenuada bajo la voz.
export function pistaDeEfectos(sonidos: EfectoSonidoKit[], fps: number, duracion_s: number, voz: { inicio_s: number; fin_s: number }[]): Float32Array {
  const total = muestrasDe(duracion_s);
  const pista = new Float32Array(total);
  const cache = new Map<TipoSonido, Float32Array>();
  for (const s of sonidos) {
    let x = cache.get(s.tipo);
    if (!x) cache.set(s.tipo, (x = sintetizar(s.tipo)));
    const desde = muestrasDe(s.cuadro / fps);
    const k = NIVEL_EFECTOS * GANANCIA[s.tipo];
    for (let i = 0; i < x.length && desde + i < total; i++) if (desde + i >= 0) pista[desde + i] += k * x[i];
  }
  const g = gananciaBajoLaVoz(total, voz);
  for (let i = 0; i < total; i++) pista[i] = Math.max(-1, Math.min(1, pista[i] * g[i]));
  return pista;
}

// WAV PCM 16 bits mono.
export function wavMono16(muestras: Float32Array, sr = SR_EFECTOS): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(44 + muestras.length * 2);
  const v = new DataView(buf);
  const txt = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, "RIFF");
  v.setUint32(4, 36 + muestras.length * 2, true);
  txt(8, "WAVE");
  txt(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  txt(36, "data");
  v.setUint32(40, muestras.length * 2, true);
  for (let i = 0; i < muestras.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, muestras[i])) * 32767), true);
  return new Uint8Array(buf);
}
