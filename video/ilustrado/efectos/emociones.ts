// Efectos según la emoción (1 dic 2026). La IA marca por frase una emoción
// de una lista cerrada; el CÓDIGO decide qué efectos de imagen y de sonido
// van, con intensidad moderada y nunca más de 2 efectos de imagen a la vez
// (cada frase da a lo sumo 2 y las frases no se pisan). Puro.
//
// Sonidos de contexto (no dependen de la emoción): whoosh al cambiar de
// lugar, pop cuando algo aparece, vibración del celular, "cha-ching" de una
// venta y tic-tac cuando la frase habla de un plazo o una hora.
import type { ReelPreparado } from "../motor/preparar";
import type { PlanIlustrado } from "../motor/plan";

export const EMOCIONES = ["tension", "tristeza", "golpe", "angustia", "alivio", "alegria", "neutra"] as const;
export type Emocion = (typeof EMOCIONES)[number];

// Lo que escriba la IA -> una emoción de la lista (lo desconocido es "neutra",
// nunca un error: es un adorno).
export function normalizarEmocion(texto: string | undefined | null): Emocion {
  const t = (texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
  if ((EMOCIONES as readonly string[]).includes(t)) return t as Emocion;
  if (/sorpres|golpe|shock|impact/.test(t)) return "golpe";
  if (/mied|angust|desesper|panic/.test(t)) return "angustia";
  if (/tens|suspens|nervi/.test(t)) return "tension";
  if (/trist|pena|melanc/.test(t)) return "tristeza";
  if (/alivi|calma|tranquil/.test(t)) return "alivio";
  if (/alegr|feliz|euforia|celebr/.test(t)) return "alegria";
  return "neutra";
}

export type TipoVisual = "temblor" | "acercamiento" | "vineta" | "desaturar" | "destello" | "latido" | "calida";
export type EfectoVisual = { tipo: TipoVisual; desde: number; hasta: number; intensidad: number };
export type TipoSonido = "latido" | "tictac" | "vibracion" | "chaching" | "golpe" | "whoosh" | "pop";
export type EfectoSonidoKit = { tipo: TipoSonido; cuadro: number };
export type PlanDeEfectos = { visuales: EfectoVisual[]; sonidos: EfectoSonidoKit[] };

// Qué imagen da cada emoción (a lo sumo 2).
export const VISUALES_DE_EMOCION: Record<Emocion, TipoVisual[]> = {
  golpe: ["temblor", "destello"],
  tension: ["acercamiento"],
  angustia: ["vineta", "latido"],
  tristeza: ["desaturar"],
  alivio: ["calida"],
  alegria: ["calida"],
  neutra: [],
};
// Cada efecto entra y sale en RAMPA cuadros, y termina de salir antes de que
// empiece la frase siguiente (nunca se suman los de dos frases).
export const RAMPA = 8;
const DURACION_TEMBLOR_S = 0.4;
const DURACION_DESTELLO_S = 0.35;
// Latido: un golpe cada ~0,85 s (70 por minuto), hasta 3.
export const PERIODO_LATIDO_S = 0.85;
const MAX_LATIDOS = 3;
// Entre dos sonidos, al menos esto (si no, se queda el de más prioridad).
const SEPARACION_SONIDOS_S = 0.35;
const PRIORIDAD: Record<TipoSonido, number> = { golpe: 6, chaching: 5, vibracion: 4, latido: 3, tictac: 2, whoosh: 1, pop: 0 };

// Plazo u hora en la frase: "mañana pagas", "a las cuatro", "en tres días", "antes del lunes".
const HABLA_DE_PLAZO = /\b(hora|horas|minutos?|plazo|ma[nñ]ana|medianoche|mediod[ií]a|reloj|las (una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)|d[ií]as?|semanas?|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|vence|antes de|quincena|fin de mes)\b/i;

export function hablaDePlazo(texto: string): boolean {
  return HABLA_DE_PLAZO.test(texto);
}

export function planDeEfectos(reel: Pick<ReelPreparado, "linea" | "disparos" | "tomas" | "registro">, plan: Pick<PlanIlustrado, "frases">): PlanDeEfectos {
  const fps = reel.linea.fps;
  const s = (seg: number) => Math.round(seg * fps);
  const visuales: EfectoVisual[] = [];
  const sonidos: EfectoSonidoKit[] = [];
  const emocionDe = new Map(plan.frases.map((f) => [f.escena_id, normalizarEmocion(f.emocion)]));

  for (const e of reel.linea.escenas) {
    if (e.duracion <= 0) continue;
    const emocion = emocionDe.get(e.id) ?? "neutra";
    const palabras = reel.linea.palabras.filter((p) => p.escena === e.id);
    const texto = palabras.map((p) => p.texto).join(" ");
    const inicio = palabras[0]?.desde ?? e.desde;
    const fin = e.desde + e.duracion - RAMPA;
    if (fin <= inicio) continue;
    for (const tipo of VISUALES_DE_EMOCION[emocion]) {
      if (tipo === "temblor") visuales.push({ tipo, desde: inicio, hasta: Math.min(fin, inicio + s(DURACION_TEMBLOR_S)), intensidad: 1 });
      else if (tipo === "destello") visuales.push({ tipo, desde: inicio, hasta: Math.min(fin, inicio + s(DURACION_DESTELLO_S)), intensidad: 1 });
      else if (tipo === "latido") visuales.push({ tipo, desde: inicio, hasta: Math.min(fin, inicio + s(PERIODO_LATIDO_S * MAX_LATIDOS)), intensidad: 1 });
      else visuales.push({ tipo, desde: e.desde, hasta: fin, intensidad: emocion === "alegria" ? 0.6 : 1 });
    }
    if (emocion === "golpe") sonidos.push({ tipo: "golpe", cuadro: inicio });
    if (emocion === "angustia") for (let k = 0; k < MAX_LATIDOS && inicio + s(k * PERIODO_LATIDO_S) < fin - s(0.3); k++) sonidos.push({ tipo: "latido", cuadro: inicio + s(k * PERIODO_LATIDO_S) });
    if (hablaDePlazo(texto) && emocion !== "alegria" && emocion !== "alivio") {
      // La primera palabra donde arranca la mención (ventanas de 3 palabras: "a las cuatro").
      const i = palabras.findIndex((_, k) => hablaDePlazo(palabras.slice(k, k + 3).map((p) => p.texto).join(" ")));
      sonidos.push({ tipo: "tictac", cuadro: palabras[Math.max(0, i)]?.desde ?? inicio });
    }
  }

  for (const d of reel.disparos) {
    const [sujeto, verbo] = d.accion.includes(".") ? d.accion.split(".") : ["", d.accion];
    if (verbo === "vibra" || verbo === "llega_mensaje") sonidos.push({ tipo: "vibracion", cuadro: d.cuadro });
    else if (d.accion === "recibe_moneda" || d.accion === "se_vuelve_venta" || (verbo === "se_abre" && /caja/.test(sujeto))) sonidos.push({ tipo: "chaching", cuadro: d.cuadro });
    else if (verbo === "aparece" || d.accion === "aparece_anuncio") sonidos.push({ tipo: "pop", cuadro: d.cuadro });
  }

  // Whoosh: cada cambio de lugar (no el primer plano).
  const islaDe = (t: (typeof reel.tomas)[number]) => (t.celular ? "celular" : t.escena ? (reel.registro.escena(t.escena)?.isla ?? t.escena) : null);
  let anterior: string | null = null;
  for (const t of reel.tomas) {
    const isla = islaDe(t);
    if (isla && anterior && isla !== anterior) sonidos.push({ tipo: "whoosh", cuadro: Math.max(0, t.desde - 4) });
    if (isla) anterior = isla;
  }

  return { visuales: visuales.sort((a, b) => a.desde - b.desde), sonidos: espaciarSonidos(sonidos, s(SEPARACION_SONIDOS_S)) };
}

// Nunca dos sonidos encima: se queda el de más prioridad.
function espaciarSonidos(sonidos: EfectoSonidoKit[], separacion: number): EfectoSonidoKit[] {
  const porPrioridad = [...sonidos].sort((a, b) => PRIORIDAD[b.tipo] - PRIORIDAD[a.tipo] || a.cuadro - b.cuadro);
  const elegidos: EfectoSonidoKit[] = [];
  for (const x of porPrioridad) if (elegidos.every((y) => Math.abs(y.cuadro - x.cuadro) >= separacion)) elegidos.push(x);
  return elegidos.sort((a, b) => a.cuadro - b.cuadro);
}

// ---------- Imagen: cuánto de cada efecto en un cuadro ----------
export type EstadoVisual = { dx: number; dy: number; escala: number; vineta: number; desaturar: number; destello: number; calida: number };
export const SIN_EFECTO: EstadoVisual = { dx: 0, dy: 0, escala: 1, vineta: 0, desaturar: 0, destello: 0, calida: 0 };
// Intensidad moderada (topes).
export const TOPES = { temblorPx: 14, acercamiento: 0.035, vineta: 0.45, desaturar: 0.6, destello: 0.32, latido: 0.015, calida: 0.16 } as const;

export function estadoVisual(efectos: EfectoVisual[], frame: number, fps: number): EstadoVisual {
  const r: EstadoVisual = { ...SIN_EFECTO };
  for (const e of efectos) {
    if (frame < e.desde || frame >= e.hasta + RAMPA) continue;
    const t = frame - e.desde;
    const largo = Math.max(1, e.hasta - e.desde);
    // Entra y sale en RAMPA cuadros (nunca un escalón).
    const env = Math.min(1, t / RAMPA, Math.max(0, (e.hasta + RAMPA - frame) / RAMPA)) * e.intensidad;
    switch (e.tipo) {
      case "temblor": {
        const decae = Math.max(0, 1 - t / largo);
        r.dx += Math.sin(t * 2.9) * TOPES.temblorPx * decae * e.intensidad;
        r.dy += Math.cos(t * 3.7) * TOPES.temblorPx * 0.6 * decae * e.intensidad;
        break;
      }
      case "acercamiento":
        r.escala *= 1 + TOPES.acercamiento * Math.min(1, t / largo) * Math.min(1, Math.max(0, (e.hasta + RAMPA - frame) / RAMPA)) * e.intensidad;
        break;
      case "latido": {
        const periodo = PERIODO_LATIDO_S * fps;
        const fase = (t % periodo) / periodo;
        // Dos golpes cortos (lub-dub) por periodo.
        const golpe = (c: number, w: number) => Math.max(0, 1 - Math.abs(fase - c) / w);
        r.escala *= 1 + TOPES.latido * Math.max(golpe(0.04, 0.06), 0.6 * golpe(0.25, 0.06)) * Math.min(1, Math.max(0, (e.hasta - frame) / RAMPA + 1));
        break;
      }
      case "vineta":
        r.vineta = Math.max(r.vineta, TOPES.vineta * env);
        break;
      case "desaturar":
        r.desaturar = Math.max(r.desaturar, TOPES.desaturar * env);
        break;
      case "destello":
        r.destello = Math.max(r.destello, TOPES.destello * Math.max(0, 1 - t / largo) * e.intensidad);
        break;
      case "calida":
        r.calida = Math.max(r.calida, TOPES.calida * env);
        break;
    }
  }
  return r;
}
