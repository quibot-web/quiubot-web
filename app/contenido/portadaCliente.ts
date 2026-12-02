// Portada automática en el navegador (2 dic 2026): del guion guardado a la
// portada dibujada, y su subida. La usan la cola de render (al terminar el
// video) y la revisión ("Regenerar portada"). Nunca frena el reel: si
// algo falla, la pieza se publica con la portada por defecto de Instagram.
import type { Guion } from "@/video/guion.schema";
import { datosPortada, disenoPortada, personajesDelPlan, semillaDePalabras, type DatosPortada, type EntradaPortada } from "@/video/ilustrado/portada/portada";
import { cargarFuentesPortada, dibujarPortada, portadaJpeg } from "@/video/ilustrado/portada/dibujarPortada";

export type SeriePortada = { nombre: string; color: string; parte: number; total: number; esPrimera: boolean };
export type PortadaGuardada = { url: string | null; titulo: string | null; subtitulo: string | null; personaje: string | null; omitida?: boolean };
export type ContextoPortada = { serie: SeriePortada | null; portada: PortadaGuardada; editable: boolean };

export function entradaDesdeGuion(guion: Guion, ctx: { serie: SeriePortada | null; titulo: string | null; subtitulo: string | null; personaje: string | null }): EntradaPortada | null {
  const plan = guion.ilustrado;
  if (!plan) return null;
  const duracion = new Map((guion.tiemposRender ?? []).map((t) => [t.escena_id, Math.max(0, t.fin_s - t.inicio_s)]));
  return {
    plan,
    semilla: semillaDePalabras(guion.palabrasPorEscena ?? []),
    frases: guion.escenas.map((e) => ({ id: e.id, narracion: e.narracion ?? "", duracion_s: duracion.get(e.id) ?? 1 })),
    colorMarca: guion.tema?.color_primario ?? "#534AB7",
    // En una serie, el nombre editado en la parte 1 manda (vista previa en vivo).
    serie: ctx.serie ? { nombre: ctx.serie.esPrimera && ctx.titulo ? ctx.titulo : ctx.serie.nombre, color: ctx.serie.color, parte: ctx.serie.parte } : null,
    titulo: ctx.titulo,
    subtitulo: ctx.subtitulo,
    personajeId: ctx.personaje,
  };
}

export function personajesDeGuion(guion: Guion): { id: string; etiqueta: string }[] {
  return guion.ilustrado ? personajesDelPlan(guion.ilustrado, semillaDePalabras(guion.palabrasPorEscena ?? [])).map(({ id, etiqueta }) => ({ id, etiqueta })) : [];
}

export async function lienzoDePortada(datos: DatosPortada, lienzo?: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  await cargarFuentesPortada("/");
  return dibujarPortada(disenoPortada(datos), lienzo);
}

export async function leerContextoPortada(piezaId: string): Promise<ContextoPortada | null> {
  const res = await fetch(`/api/contenido/${piezaId}/portada`);
  if (!res.ok) return null;
  return (await res.json()) as ContextoPortada;
}

// Dibuja y sube. campos: lo que se guarda junto (los editados en la revisión).
export async function generarYSubirPortada(piezaId: string, guion: Guion, campos?: { titulo: string | null; subtitulo: string | null; personaje: string | null }): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    const ctx = await leerContextoPortada(piezaId);
    if (!ctx) return { ok: false, error: "No se pudo leer la portada de esta pieza." };
    const valores = campos ?? { titulo: ctx.portada.titulo, subtitulo: ctx.portada.subtitulo, personaje: ctx.portada.personaje };
    const entrada = entradaDesdeGuion(guion, { serie: ctx.serie, ...valores });
    const datos = entrada && datosPortada(entrada);
    if (!datos) return { ok: false, error: "Este reel no tiene personajes del kit para la portada." };
    const jpeg = await portadaJpeg(await lienzoDePortada(datos));
    const form = new FormData();
    form.set("archivo", jpeg, "portada.jpg");
    if (campos) {
      form.set("titulo", campos.titulo ?? "");
      form.set("subtitulo", campos.subtitulo ?? "");
      form.set("personaje", campos.personaje ?? "");
    }
    const res = await fetch(`/api/contenido/${piezaId}/portada`, { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.portada?.url) return { ok: false, error: data?.error ?? "No se pudo subir la portada." };
    return { ok: true, url: data.portada.url as string };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo dibujar la portada." };
  }
}
