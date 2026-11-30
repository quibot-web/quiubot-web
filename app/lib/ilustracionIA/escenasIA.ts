// Núcleo puro de las ilustraciones por escena: qué frases se ilustran con
// IA, el prompt con el que la IA de texto describe cada escena (y los
// personajes recurrentes de la serie) y el prompt de cada imagen.
//
// Qué se ilustra: las frases que el plan muestra con el kit o con escenas
// de objeto (multitud, reloj, billetera, gráfica) -- lo que se repetía.
// Lo que debe ser exacto (celular: publicación, anuncio, chat, feed; y el
// cartel A/B) sigue siendo código.
import { z } from "zod";
import { REGISTRO_CATALOGO } from "@/video/ilustrado/motor/registro";
import type { PlanIlustrado } from "@/video/ilustrado/motor/plan";
import type { Estilo } from "./estilos";

import { MOVIMIENTOS_CAMARA_IA as MOVIMIENTOS_CAMARA } from "@/video/ilustrado/motor/plan";
export { MOVIMIENTOS_CAMARA };

export type PersonajeSerie = { clave: string; nombre: string; rol: string; descripcion: string; imagen_url: string };

export const MAX_PERSONAJES_NUEVOS = 2;
export const MAX_REFERENCIAS_POR_ESCENA = 2;

export function frasesIlustrables(plan: PlanIlustrado): string[] {
  return plan.frases
    .filter((f) => f.acciones.length > 0 && f.acciones.every((a) => a.escena !== "opciones" && !REGISTRO_CATALOGO.escena(a.escena)?.celular))
    .map((f) => f.escena_id);
}

const Clave = z.string().regex(/^[a-z][a-z0-9_]{1,30}$/);
export const RespuestaEscenasSchema = z.object({
  personajes_nuevos: z
    .array(z.object({ clave: Clave, nombre: z.string().min(1).max(40), rol: z.string().min(2).max(80), descripcion: z.string().min(40).max(500) }))
    .max(MAX_PERSONAJES_NUEVOS),
  escenas: z
    .array(
      z.object({
        escena_id: z.string(),
        descripcion: z.string().min(40).max(700),
        personajes: z.array(Clave).max(MAX_REFERENCIAS_POR_ESCENA),
        camara: z.enum(MOVIMIENTOS_CAMARA),
      })
    )
    .min(1),
});
export type RespuestaEscenas = z.infer<typeof RespuestaEscenasSchema>;

export function construirPromptEscenas(p: {
  narraciones: { id: string; narracion: string }[];
  ilustrables: string[];
  personajesSerie: PersonajeSerie[];
  negocio: string;
  erroresPrevios?: string[];
}): string {
  const frases = p.narraciones.map((n) => `${n.id}${p.ilustrables.includes(n.id) ? " [ILUSTRAR]" : " [no ilustrar: la muestra el celular o el cartel]"}: ${n.narracion}`).join("\n");
  const serie = p.personajesSerie.length
    ? p.personajesSerie.map((x) => `- ${x.clave}: ${x.nombre}, ${x.rol}. ${x.descripcion}`).join("\n")
    : "(ninguno todavía: este es el episodio 1)";
  return `Eres director de arte de un reel vertical narrado. Describe, para cada frase marcada [ILUSTRAR], UNA imagen que muestre literalmente lo que dice la frase.

HISTORIA (frase por frase):
${frases}

NEGOCIO DE LA MARCA: ${p.negocio || "(sin datos)"}

PERSONAJES RECURRENTES DE LA SERIE (úsalos con su clave; NO cambies su aspecto):
${serie}

REGLAS
1. Una escena por cada frase [ILUSTRAR], en el mismo orden. Nada para las otras.
2. Literal: el lugar, la acción y los objetos que nombra la frase (si dice "vitrina con ocho tortas", se ven ocho tortas en una vitrina). Nada genérico (nada de "una multitud", "un reloj" o "un celular" si la frase no los nombra).
3. El "tú" de la historia es el dueño o la dueña del negocio: es el protagonista. Si la serie ya lo tiene, usa su clave. Si no, créalo en personajes_nuevos (máximo ${MAX_PERSONAJES_NUEVOS}, solo protagonistas que van a volver; clientes o extras de una sola escena se describen dentro de la escena, sin clave).
4. descripcion de un personaje nuevo: en inglés, aspecto FIJO y concreto (edad aproximada adulta, pelo, tono de piel, contextura, ropa con colores, un accesorio). Latinoamericano, cotidiano, sin parecerse a ninguna persona famosa.
5. descripcion de cada escena: en inglés, 1-3 oraciones visuales (lugar, quién está, qué hace, expresión, objetos clave, luz). Continuidad: si la historia sigue en el mismo lugar, el mismo lugar.
6. Emociones con motivo: alegría o celebración solo si la frase habla de algo que salió bien; preocupación si habla de un problema.
7. SIN texto, letras, números, logos ni pantallas legibles. Si aparece un celular, se ve de lado o de espaldas, sin pantalla legible. Las cifras y montos de la frase NO se escriben: se representan (dinero con monedas o una billetera, NUNCA billetes, porque llevan impresiones; tiempo con la luz del día).
8. personajes: las claves de los recurrentes que aparecen en la escena (máximo ${MAX_REFERENCIAS_POR_ESCENA}).
9. camara: una de ${MOVIMIENTOS_CAMARA.join(", ")} (acercar = tensión o detalle; alejar = mostrar el lugar; paneo = recorrer algo ancho; quieta = momento de pausa).
${p.erroresPrevios?.length ? `\nCORRIGE ESTO DEL INTENTO ANTERIOR:\n${p.erroresPrevios.map((e) => `- ${e}`).join("\n")}\n` : ""}
Responde SOLO un JSON: {"personajes_nuevos":[{"clave":"duena","nombre":"...","rol":"...","descripcion":"..."}],"escenas":[{"escena_id":"e1","descripcion":"...","personajes":["duena"],"camara":"acercar"}]}`;
}

export function leerRespuestaEscenas(crudo: unknown, ilustrables: string[], personajesSerie: PersonajeSerie[]): { ok: true; r: RespuestaEscenas } | { ok: false; errores: string[] } {
  const p = RespuestaEscenasSchema.safeParse(crudo);
  if (!p.success) return { ok: false, errores: p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  const errores: string[] = [];
  const ids = p.data.escenas.map((e) => e.escena_id);
  for (const id of ilustrables) if (!ids.includes(id)) errores.push(`falta la escena de ${id}`);
  for (const id of ids) if (!ilustrables.includes(id)) errores.push(`${id} no se ilustra (no estaba marcada [ILUSTRAR])`);
  const claves = new Set([...personajesSerie.map((x) => x.clave), ...p.data.personajes_nuevos.map((x) => x.clave)]);
  for (const nuevo of p.data.personajes_nuevos) if (personajesSerie.some((x) => x.clave === nuevo.clave)) errores.push(`${nuevo.clave} ya existe en la serie: úsalo, no lo crees de nuevo`);
  for (const e of p.data.escenas) for (const c of e.personajes) if (!claves.has(c)) errores.push(`${e.escena_id}: el personaje "${c}" no existe`);
  return errores.length ? { ok: false, errores } : { ok: true, r: p.data };
}

// Encuadre pensado para el reel ilustrado: el subtítulo va ARRIBA (top
// 14,5 %, ver motor/Subtitulo.tsx) y los lados se recortan (la imagen es 2:3
// y el video 9:16). Caras, manos y objetos clave entre el 30 % y el 85 % de
// la altura (muestra del 30 nov: el subtítulo tapaba la cara).
const ENCUADRE =
  "Composition for a vertical video: the top 30% of the image will be covered by subtitles, so keep faces, hands and key objects between 30% and 85% of the image height (middle and lower-middle), with calm background only in the top 30%. Keep everything important away from the left and right edges (they get cropped).";

export function promptEscena(estilo: Estilo, escena: { descripcion: string }, personajes: PersonajeSerie[], correccion?: string): string {
  const recurrentes = personajes.length
    ? `\nRecurring characters, keep them EXACTLY as in the reference image(s): same face, hair, skin tone, body proportions and clothes.\n${personajes.map((x) => `- ${x.nombre} (${x.rol}): ${x.descripcion}`).join("\n")}`
    : "";
  return `${estilo.prompt}\nScene: ${escena.descripcion}${recurrentes}\n${ENCUADRE}${correccion ? `\nFix from the previous attempt: ${correccion}` : ""}`;
}

export function promptFicha(estilo: Estilo, p: { nombre: string; rol: string; descripcion: string }): string {
  return `${estilo.prompt}\nCharacter reference sheet: one single full-body character, front view, neutral relaxed standing pose, friendly calm expression, centered, isolated on a transparent background. ${p.nombre}, ${p.rol}. ${p.descripcion}`;
}
