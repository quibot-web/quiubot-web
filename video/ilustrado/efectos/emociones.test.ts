import { describe, expect, it } from "vitest";
import panaderia from "../fixtures/panaderiaNoche.json";
import { prepararReel } from "../motor/preparar";
import { PlanIlustradoSchema } from "../motor/validarPlan";
import type { PlanIlustrado } from "../motor/plan";
import type { TiemposIlustrado } from "../tiempoIlustrado";
import { EMOCIONES, RAMPA, estadoVisual, hablaDePlazo, normalizarEmocion, planDeEfectos, TOPES, VISUALES_DE_EMOCION, type Emocion } from "./emociones";
import { NIVEL_BAJO_LA_VOZ, NIVEL_EFECTOS, SR_EFECTOS, pistaDeEfectos, sintetizar, wavMono16 } from "./sonidos";
import { controlarArranquesDeVoz } from "@/app/lib/videoOrganico/controlArranquesVoz";

const tiempos = panaderia.tiempos as unknown as TiemposIlustrado;
// Las emociones que marcaría la IA en la historia de la panadería.
const EMOCIONES_PANADERIA: Emocion[] = ["neutra", "angustia", "tristeza", "tension", "alivio", "golpe", "alegria"];
const plan: PlanIlustrado = { ...(panaderia.plan as unknown as PlanIlustrado), frases: (panaderia.plan as unknown as PlanIlustrado).frases.map((f, i) => ({ ...f, emocion: EMOCIONES_PANADERIA[i] })) };
const reel = prepararReel(tiempos, plan, 30, JSON.stringify(tiempos.palabrasPorEscena.map((p) => p.palabras.length)));
const efectos = planDeEfectos(reel, plan);
const fps = 30;

describe("emoción por frase (lista cerrada)", () => {
  it("lo que escriba la IA se lleva a la lista; lo desconocido es neutra", () => {
    expect(normalizarEmocion("Tensión")).toBe("tension");
    expect(normalizarEmocion("sorpresa")).toBe("golpe");
    expect(normalizarEmocion("miedo")).toBe("angustia");
    expect(normalizarEmocion("alegría")).toBe("alegria");
    expect(normalizarEmocion("nostalgia rara")).toBe("neutra");
    expect(normalizarEmocion(undefined)).toBe("neutra");
  });

  it("el plan acepta la emoción como campo opcional (sin ella, sigue siendo válido)", () => {
    const base = { frases: [{ escena_id: "e1", acciones: [{ escena: "feed", accion: "aparece_anuncio", palabra: 1 }] }] };
    expect(PlanIlustradoSchema.safeParse(base).success).toBe(true);
    const conEmocion = PlanIlustradoSchema.parse({ frases: [{ ...base.frases[0], emocion: "Sorpresa" }] });
    expect(conEmocion.frases[0].emocion).toBe("golpe");
    expect(PlanIlustradoSchema.parse({ frases: [{ ...base.frases[0], emocion: "xyz" }] }).frases[0].emocion).toBe("neutra");
  });
});

describe("efectos de imagen: moderados y nunca más de 2 a la vez", () => {
  it("cada emoción da a lo sumo 2 efectos de imagen", () => {
    for (const e of EMOCIONES) expect(VISUALES_DE_EMOCION[e].length).toBeLessThanOrEqual(2);
  });

  it("en ningún cuadro hay más de 2 efectos de imagen activos, y ninguno pasa su tope", () => {
    for (let f = 0; f < reel.linea.duracionCuadros; f++) {
      const activos = efectos.visuales.filter((e) => f >= e.desde && f < e.hasta + RAMPA);
      expect(new Set(activos.map((e) => e.tipo)).size, `cuadro ${f}`).toBeLessThanOrEqual(2);
      const s = estadoVisual(efectos.visuales, f, fps);
      expect(Math.abs(s.dx)).toBeLessThanOrEqual(TOPES.temblorPx + 1e-6);
      expect(s.escala).toBeLessThanOrEqual((1 + TOPES.acercamiento) * (1 + TOPES.latido) + 1e-6);
      expect(s.vineta).toBeLessThanOrEqual(TOPES.vineta + 1e-6);
      expect(s.desaturar).toBeLessThanOrEqual(TOPES.desaturar + 1e-6);
      expect(s.destello).toBeLessThanOrEqual(TOPES.destello + 1e-6);
      expect(s.calida).toBeLessThanOrEqual(TOPES.calida + 1e-6);
    }
  });

  it("cada emoción marcada se ve: angustia -> viñeta y latido; golpe -> temblor y destello; tristeza -> desaturar", () => {
    const tipos = new Set(efectos.visuales.map((e) => e.tipo));
    for (const t of ["vineta", "latido", "temblor", "destello", "desaturar", "acercamiento", "calida"] as const) expect(tipos.has(t), t).toBe(true);
  });

  it("sin emociones marcadas (neutra), ningún efecto de imagen", () => {
    expect(planDeEfectos(reel, panaderia.plan as unknown as PlanIlustrado).visuales).toHaveLength(0);
  });
});

describe("sonidos sintetizados por código", () => {
  it("cada sonido existe, es corto, no está vacío y siempre suena igual (sin archivos)", () => {
    for (const t of ["latido", "tictac", "vibracion", "chaching", "golpe", "whoosh", "pop"] as const) {
      const a = sintetizar(t);
      expect(a.length / SR_EFECTOS).toBeLessThan(2.5);
      let pico = 0;
      let suma = 0;
      for (let i = 0; i < a.length; i++) {
        pico = Math.max(pico, Math.abs(a[i]));
        suma += a[i] * (i % 97);
      }
      expect(pico).toBeCloseTo(1, 5);
      const b = sintetizar(t);
      let sumaB = 0;
      for (let i = 0; i < b.length; i++) sumaB += b[i] * (i % 97);
      expect(b.length).toBe(a.length);
      expect(sumaB).toBe(suma);
    }
  });

  it("los del reel: latido en la angustia, golpe en el golpe, whoosh al cambiar de lugar; nunca dos encima", () => {
    const tipos = efectos.sonidos.map((s) => s.tipo);
    expect(tipos).toContain("latido");
    expect(tipos).toContain("golpe");
    expect(tipos).toContain("whoosh");
    expect(tipos).toContain("chaching"); // la caja registradora se abre
    for (let i = 1; i < efectos.sonidos.length; i++) expect(efectos.sonidos[i].cuadro - efectos.sonidos[i - 1].cuadro).toBeGreaterThanOrEqual(Math.round(0.35 * fps));
    expect(hablaDePlazo("mañana pagas el alquiler")).toBe(true);
    expect(hablaDePlazo("a las cuatro de la tarde")).toBe(true);
    expect(hablaDePlazo("vendiste la mitad")).toBe(false);
  });

  it("la voz manda: la pista queda baja y bajo cada palabra se atenúa", () => {
    const voz = reel.linea.palabras.map((p) => ({ inicio_s: p.desde / fps, fin_s: p.hasta / fps }));
    const pista = pistaDeEfectos(efectos.sonidos, fps, reel.linea.duracionCuadros / fps, voz);
    let pico = 0;
    for (let i = 0; i < pista.length; i++) pico = Math.max(pico, Math.abs(pista[i]));
    expect(pico).toBeLessThanOrEqual(NIVEL_EFECTOS + 1e-6);
    let bajoLaVoz = 0;
    for (const p of voz) for (let i = Math.round(p.inicio_s * SR_EFECTOS); i < Math.round(p.fin_s * SR_EFECTOS); i++) bajoLaVoz = Math.max(bajoLaVoz, Math.abs(pista[i]));
    expect(bajoLaVoz).toBeLessThanOrEqual(NIVEL_EFECTOS * NIVEL_BAJO_LA_VOZ + 1e-6);
    expect(bajoLaVoz).toBeGreaterThan(0); // hay efectos bajo la voz, atenuados
    expect(wavMono16(pista).length).toBe(44 + pista.length * 2);
  });

  it("con los efectos mezclados, el control de voz post-render sigue pasando (voz audible y entera)", () => {
    // Voz de prueba: una "palabra" (tono con ataque) en cada palabra del reel.
    const sr = SR_EFECTOS;
    const dur = reel.linea.duracionCuadros / fps;
    const original = new Float32Array(Math.round(dur * sr));
    const voz = reel.linea.palabras.map((p) => ({ inicio_s: p.desde / fps, fin_s: Math.max(p.desde / fps + 0.12, p.hasta / fps - 0.03) }));
    for (const p of voz) for (let i = Math.round(p.inicio_s * sr); i < Math.round(p.fin_s * sr); i++) original[i] = 0.5 * Math.sin((2 * Math.PI * 180 * i) / sr) * Math.min(1, (i / sr - p.inicio_s) / 0.01);
    const pista = pistaDeEfectos(efectos.sonidos, fps, dur, voz);
    const final = new Float32Array(original.length);
    for (let i = 0; i < final.length; i++) final[i] = original[i] + pista[i];
    const r = controlarArranquesDeVoz({ original: { muestras: original, sampleRate: sr }, final: { muestras: final, sampleRate: sr }, tramos: [{ original: { inicio_s: 0, fin_s: dur }, compactado: { inicio_s: 0, fin_s: dur } }] });
    expect(r.hallazgos).toEqual([]);
    expect(r.arranques.length).toBeGreaterThan(10);
  });
});
