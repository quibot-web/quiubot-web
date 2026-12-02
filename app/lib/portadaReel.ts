// Portada automática del reel ilustrado (2 dic 2026): lo que necesita el
// servidor (puro, probado). El dibujo vive en video/ilustrado/portada/ y
// se hace en el navegador, igual que el reel.
import { colorDeSerieDePlan, eleccionColor, semillaDePalabras, tituloCorto } from "@/video/ilustrado/portada/portada";
import type { Guion } from "@/video/guion.schema";

// Estados en que se puede (re)generar la portada: antes de que el
// publicador tome la pieza. Publicada, cancelada o en manos de Instagram: no.
export const ESTADOS_QUE_ACEPTAN_PORTADA = ["borrador", "aprobada", "renderizando", "lista", "error", "vencida"] as const;
export const MAX_BYTES_PORTADA = 4 * 1024 * 1024;
export const MENSAJE_FALTA_SQL_PORTADA = "Falta correr el SQL de las portadas (docs/sql/portadas_reels.sql).";
export const esErrorFaltaColumnaPortada = (mensaje: string | undefined) => !!mensaje && /portada_/.test(mensaje);

export type FilaSerie = { id: string; tema: string | null; guion: unknown; portada_titulo?: string | null; portada_color?: string | null; continua_de_id?: string | null };

// Nombre de la serie: el que se fijó (o editó) en la parte 1; si no, el
// que propuso la IA; si no, la idea de la parte 1.
export function nombreDeSerie(primera: FilaSerie): string {
  const plan = (primera.guion as Guion | null)?.ilustrado;
  return tituloCorto(primera.portada_titulo) || tituloCorto(plan?.portada?.titulo) || tituloCorto(primera.tema) || "Mi serie";
}

// Nombre y color de la serie, calculados con la parte 1 (así son iguales
// en todas las partes): el color elegido en la parte 1 o el automático.
// colorMarca: el de la marca de la pieza.
export function serieDePortada(primera: FilaSerie, colorMarca: string): { nombre: string; color: string } {
  const g = primera.guion as Guion | null;
  const nombre = nombreDeSerie(primera);
  const color = colorDeSerieDePlan(nombre, colorMarca, g?.ilustrado, semillaDePalabras(g?.palabrasPorEscena ?? []), eleccionColor(primera.portada_color));
  return { nombre, color };
}

// Lo que llega del formulario de la revisión: textos cortos (o null para
// volver a la propuesta de la IA), un id de personaje del plan y el color
// ("" = automático, "marca" o uno de los 8 de serie; otro valor: automático).
export function camposDePortada(form: { titulo?: unknown; subtitulo?: unknown; personaje?: unknown; color?: unknown }): { portada_titulo?: string | null; portada_subtitulo?: string | null; portada_personaje?: string | null; portada_color?: string | null } {
  const texto = (v: unknown) => (typeof v === "string" ? tituloCorto(v) || null : undefined);
  const r: ReturnType<typeof camposDePortada> = {};
  const t = texto(form.titulo);
  if (t !== undefined) r.portada_titulo = t;
  const s = texto(form.subtitulo);
  if (s !== undefined) r.portada_subtitulo = s;
  if (typeof form.personaje === "string") r.portada_personaje = /^[a-z][a-z0-9_]{0,20}$/.test(form.personaje) ? form.personaje : null;
  if (typeof form.color === "string") r.portada_color = eleccionColor(form.color);
  return r;
}

// Es JPEG de verdad (Instagram solo acepta JPEG en cover_url).
export function esJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
