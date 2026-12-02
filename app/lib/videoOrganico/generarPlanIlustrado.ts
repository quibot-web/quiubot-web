import { frasesDelCartel } from "@/app/lib/historiaNarrada";
import { conIlustracionesVigentes } from "@/video/ilustrado/motor/plan";
// Reel ilustrado, fase 2: la IA escribe el plan (escena + acción +
// palabra por frase) sobre una narración ya validada. Hasta 3 intentos,
// cada reintento con los problemas del anterior. Si no sale válido, el
// reel sigue con su estilo de siempre (nunca se bloquea la pieza).
import type { PlanIlustrado } from "@/video/ilustrado/motor/plan";
import { ajustarPlanConTiempos, arreglarFormaDeAcciones, escenarioDeNarracion, rellenarRitmoPorTiempo, repararRitmoPorPalabras, validarPlanIlustrado, type OpcionesDeHistoria, repararEmocionesSinMotivo } from "@/video/ilustrado/motor/validarPlan";
import { construirPromptPlanIlustrado } from "@/video/ilustrado/promptPlanIlustrado";
import { elegirVariedad, type HuellaVisual } from "@/video/ilustrado/kit/variedad";
import { aplicarElenco, fichaDistinta, tipoDelProta, type Elenco, type FichaKit } from "@/video/ilustrado/kit/elenco";
import { esAdulto } from "@/video/ilustrado/kit/catalogoKit";
import type { VestidoMarca } from "@/video/ilustrado/kit/vestidoMarca";
import { MARCA_ENTREGA_CERTIFICADO } from "@/video/ilustrado/motor/validarPlan";

// "historial": los problemas de CADA intento (se registran todos, no solo el último).
export type ResultadoPlanIlustrado =
  | { ok: true; plan: PlanIlustrado; intentos: number; ajustes: string[]; historial: string[][] }
  | { ok: false; errores: string[]; intentos: number; historial: string[][] };

export async function generarPlanIlustrado(
  escenas: { id: string; narracion: string }[],
  llamarIA: (prompt: string) => Promise<string>,
  maxIntentos = 3,
  // soloKit: cada frase con una composición del kit o el celular (cuando se
  // nombra la pantalla); elenco: la ficha del protagonista elegido (si no
  // hay, se arma una distinta a las de historialFichas).
  // marca: el kit vestido con la marca (lugar principal; se copia al plan).
  // fuentesReales: lo que el usuario y la marca escribieron (el certificado
  // solo si la marca dice que lo entrega). Sin fuentes: ninguno.
  opciones: { conKit?: boolean; soloKit?: boolean; elenco?: Elenco | null; historialFichas?: FichaKit[]; historial?: HuellaVisual[]; opcionesDeHistoria?: OpcionesDeHistoria; marca?: VestidoMarca | null; fuentesReales?: string } = {}
): Promise<ResultadoPlanIlustrado> {
  const historialVisual = opciones.historial ?? [];
  let errores: string[] | undefined;
  const historial: string[][] = [];
  for (let intento = 1; intento <= maxIntentos; intento++) {
    const elencoPrompt = opciones.elenco ? { prota: { tipo: opciones.elenco.prota.tipo, nombre: opciones.elenco.prota.nombre }, secundarios: (opciones.elenco.secundarios ?? []).map((x) => ({ tipo: x.tipo, nombre: x.nombre })) } : undefined;
    const fuentesReales = opciones.fuentesReales ?? "";
    const marcaPrompt = { lugar: opciones.marca?.lugar ?? null, entregaCertificado: MARCA_ENTREGA_CERTIFICADO.test(fuentesReales) };
    const respuesta = await llamarIA(construirPromptPlanIlustrado(escenas, errores, { conKit: opciones.conKit, soloKit: opciones.soloKit, elenco: elencoPrompt, historial: historialVisual, opcionesDeHistoria: opciones.opcionesDeHistoria, marca: marcaPrompt }));
    let crudo: unknown;
    try {
      crudo = JSON.parse(respuesta);
    } catch {
      errores = ["La respuesta no fue un JSON válido."];
      historial.push(errores);
      continue;
    }
    // Si la forma es válida, primero se arreglan solos los huecos de
    // ritmo (micro-acciones) y recién después se valida todo.
    // Emociones sin motivo: se cambian por "quieto" en vez de rechazar el plan.
    const forma = arreglarFormaDeAcciones(crudo, escenas);
    const sinEmocionesFalsas = repararEmocionesSinMotivo(forma.plan, escenas);
    let candidato: unknown = sinEmocionesFalsas.plan;
    let ajustes: string[] = [...forma.ajustes, ...sinEmocionesFalsas.ajustes];
    // Problemas de ritmo (huecos entre acciones o al final del reel): se arreglan solos.
    const reglas = { historial: historialVisual, opcionesDeHistoria: opciones.opcionesDeHistoria, soloKit: opciones.soloKit, conProta: opciones.soloKit, marca: opciones.marca ?? null, fuentesReales };
    if (validarPlanIlustrado(candidato, escenas, reglas).every((p) => /ningún cambio/.test(p))) {
      const reparado = repararRitmoPorPalabras(candidato as PlanIlustrado, escenas);
      candidato = reparado.plan;
      ajustes = [...ajustes, ...reparado.ajustes];
    }
    const problemas = validarPlanIlustrado(candidato, escenas, reglas);
    if (problemas.length === 0) {
      // Variedad entre reels: pared, paleta de ropa y movimiento de cámara
      // que no repiten los de los últimos reels de la cuenta.
      // Escenario (rubro, mensajes): lo pone el código según la voz.
      const escenario = escenarioDeNarracion(escenas);
      // Kit vestido con la marca: lo copia el plan (el render no vuelve a leer la base).
      const base = { ...(candidato as PlanIlustrado), variedad: elegirVariedad(historialVisual, escenas.map((e) => e.narracion).join(" ")), ...(escenario ? { escenario } : {}), ...(opciones.marca ? { marca: opciones.marca } : {}) };
      // Elenco: la ficha elegida, o una nueva distinta a las de reels de
      // otras series. Solo en modo solo kit.
      // En una pastelería, la protagonista nueva lleva delantal.
      const nueva = () => {
        const f = fichaDistinta(tipoDelProta(base) ?? "emprendedora", opciones.historialFichas ?? [], escenas.map((e) => e.narracion).join(" "));
        return escenario?.rubro === "pasteleria" && esAdulto(f.tipo) ? { ...f, accesorio: "delantal" as const } : f;
      };
      const plan = opciones.soloKit ? aplicarElenco(base, opciones.elenco ?? { prota: nueva() }) : base;
      return { ok: true, plan, intentos: intento, ajustes, historial };
    }
    errores = problemas;
    historial.push(problemas);
  }
  return { ok: false, errores: errores ?? [], intentos: maxIntentos, historial };
}

// Tras editar una narración y regenerar la voz: el plan apunta a
// palabras por número, así que se revalida contra el texto nuevo. Si
// sigue válido se reajusta con los tiempos nuevos; si no, se pide uno
// nuevo (solo cuentas activas); si tampoco sale, la pieza vuelve a su
// estilo de siempre (sin "ilustrado").
export async function planTrasRegenerarVoz<G extends { escenas: { id: string; narracion?: string }[]; ilustrado?: PlanIlustrado; palabrasPorEscena?: { escena_id: string; palabras: { inicio_s: number }[] }[] }>(
  guion: G,
  opciones: { activo: boolean; llamarIA: (prompt: string) => Promise<string> }
): Promise<{ guion: G; estado: "sin_plan" | "se_mantiene" | "replanificado" | "respaldo" }> {
  if (!guion.ilustrado && !opciones.activo) return { guion, estado: "sin_plan" };
  const narraciones = guion.escenas.map((e) => ({ id: e.id, narracion: e.narracion ?? "" }));
  // Historia narrada con cartel de opciones: el cartel lo arma el código;
  // solo la historia (antes de la pregunta) se revalida o se replanifica.
  const cartel = guion.ilustrado?.opciones;
  const preguntaEn = cartel ? guion.ilustrado!.frases.findIndex((f) => f.acciones.some((a) => a.escena === "opciones")) : -1;
  const historia = preguntaEn > 0 ? narraciones.slice(0, preguntaEn) : narraciones;
  const conCartel = (plan: PlanIlustrado): PlanIlustrado => (preguntaEn > 0 && cartel ? { ...plan, frases: [...plan.frases.slice(0, preguntaEn), ...frasesDelCartel(narraciones, preguntaEn)], opciones: cartel } : plan);
  const soloHistoria = (plan: PlanIlustrado): PlanIlustrado => (preguntaEn > 0 ? { ...plan, frases: plan.frases.slice(0, preguntaEn), opciones: undefined } : plan);
  // Las ilustraciones IA de frases cuyo texto cambió se descartan.
  const ajustar = (plan: PlanIlustrado) => conIlustracionesVigentes(guion.palabrasPorEscena ? ajustarConVozReal(conCartel(plan), guion.palabrasPorEscena).plan : conCartel(plan), narraciones);
  if (guion.ilustrado && validarPlanIlustrado(soloHistoria(guion.ilustrado), historia).length === 0) return { guion: { ...guion, ilustrado: ajustar(guion.ilustrado) }, estado: "se_mantiene" };
  if (opciones.activo) {
    // Plan nuevo, mismo elenco (la misma persona aunque cambie la historia).
    const r = await generarPlanIlustrado(historia, opciones.llamarIA, 3, { conKit: true, soloKit: true, elenco: guion.ilustrado?.elenco ?? null, marca: guion.ilustrado?.marca ?? null });
    // Se conserva la variedad que ya tenía la pieza (pared, paleta, cámara).
    // Plan nuevo: se conservan las ilustraciones de las frases sin cambios.
    if (r.ok) return { guion: { ...guion, ilustrado: ajustar({ ...r.plan, ...(guion.ilustrado?.ilustracionesIA ? { ilustracionesIA: guion.ilustrado.ilustracionesIA } : {}), ...(guion.ilustrado?.variedad ? { variedad: guion.ilustrado.variedad } : {}), ...(escenarioDeNarracion(narraciones) ? { escenario: escenarioDeNarracion(narraciones) } : {}) }) }, estado: "replanificado" };
  }
  const sinPlan = { ...guion };
  delete sinPlan.ilustrado;
  return { guion: sinPlan, estado: "respaldo" };
}

// Con la voz real: separa acciones de lugares distintos muy juntas y
// rellena con micro-acciones cualquier tramo de más de 2,5 s sin cambio.
export function ajustarConVozReal(plan: PlanIlustrado, palabrasPorEscena: { escena_id: string; palabras: { inicio_s: number; fin_s?: number }[] }[]): { plan: PlanIlustrado; ajustes: string[] } {
  const separado = ajustarPlanConTiempos(plan, palabrasPorEscena);
  const rellenado = rellenarRitmoPorTiempo(separado.plan, palabrasPorEscena);
  return { plan: rellenado.plan, ajustes: [...separado.ajustes, ...rellenado.ajustes] };
}

