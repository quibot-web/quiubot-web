import "server-only";
// Lectura y escritura de la "carpeta de estilo" de la marca, las series y
// sus personajes (tablas de docs/sql/ilustraciones_ia.sql), y la subida de
// imágenes al Cloudinary del usuario.
import { v2 as cloudinary } from "cloudinary";
import { supabaseAdmin } from "@/lib/supabase";
import { ESTILO_POR_DEFECTO, esIdEstilo, type IdEstilo } from "./estilos";
import type { PersonajeSerie } from "./escenasIA";
import type { CalidadImagen } from "./openaiImagenes";
import type { Subida } from "./generarIlustraciones";

export const MENSAJE_FALTA_SQL = "Las ilustraciones con IA todavía no están activadas en la base de datos (falta correr docs/sql/ilustraciones_ia.sql).";

// "relation does not exist" / columna que falta: el SQL no se ha corrido.
export function esFaltaDeSql(error: { message?: string; code?: string } | null | undefined): boolean {
  return !!error && (error.code === "42P01" || error.code === "42703" || /does not exist|schema cache/i.test(error.message ?? ""));
}

export async function estiloDeMarca(userId: string): Promise<{ preset: IdEstilo; calidad: CalidadImagen }> {
  const { data, error } = await supabaseAdmin.from("estilos_marca").select("preset, calidad").eq("user_id", userId).maybeSingle();
  if (error && !esFaltaDeSql(error)) throw new Error(`No se pudo leer el estilo de la marca: ${error.message}`);
  const preset = esIdEstilo(data?.preset) ? data.preset : ESTILO_POR_DEFECTO;
  const calidad = data?.calidad === "low" || data?.calidad === "high" ? data.calidad : "medium";
  return { preset, calidad };
}

export async function guardarEstiloMarca(userId: string, preset: IdEstilo, calidad: CalidadImagen): Promise<void> {
  const { error } = await supabaseAdmin.from("estilos_marca").upsert({ user_id: userId, preset, calidad, actualizado_en: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(esFaltaDeSql(error) ? MENSAJE_FALTA_SQL : `No se pudo guardar el estilo: ${error.message}`);
}

// La serie de una pieza: la suya, o la de la pieza que continúa (sube por
// continua_de_id hasta 10 episodios).
export async function serieDePieza(pieza: { id: string; serie_id?: string | null; continua_de_id?: string | null }, userId: string): Promise<{ id: string; estilo: IdEstilo } | null> {
  let serieId = pieza.serie_id ?? null;
  let anterior = pieza.continua_de_id ?? null;
  for (let k = 0; !serieId && anterior && k < 10; k++) {
    const { data, error } = await supabaseAdmin.from("publicaciones_organicas").select("serie_id, continua_de_id").eq("id", anterior).eq("user_id", userId).maybeSingle();
    if (error) throw new Error(esFaltaDeSql(error) ? MENSAJE_FALTA_SQL : error.message);
    serieId = (data?.serie_id as string | null) ?? null;
    anterior = (data?.continua_de_id as string | null) ?? null;
  }
  if (!serieId) return null;
  const { data, error } = await supabaseAdmin.from("series_organicas").select("id, estilo").eq("id", serieId).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(esFaltaDeSql(error) ? MENSAJE_FALTA_SQL : error.message);
  return data ? { id: data.id as string, estilo: esIdEstilo(data.estilo) ? data.estilo : ESTILO_POR_DEFECTO } : null;
}

export async function crearSerie(userId: string, titulo: string, estilo: IdEstilo): Promise<string> {
  const { data, error } = await supabaseAdmin.from("series_organicas").insert({ user_id: userId, titulo: titulo.slice(0, 120), estilo }).select("id").single();
  if (error || !data) throw new Error(esFaltaDeSql(error) ? MENSAJE_FALTA_SQL : `No se pudo crear la serie: ${error?.message}`);
  return data.id as string;
}

export async function personajesDeSerie(serieId: string): Promise<PersonajeSerie[]> {
  const { data, error } = await supabaseAdmin.from("personajes_serie").select("clave, nombre, rol, descripcion, imagen_url").eq("serie_id", serieId).order("creado_en");
  if (error) throw new Error(esFaltaDeSql(error) ? MENSAJE_FALTA_SQL : error.message);
  return (data ?? []) as PersonajeSerie[];
}

export async function guardarPersonajes(serieId: string, userId: string, nuevos: (PersonajeSerie & { cloudinary_public_id: string })[]): Promise<void> {
  if (!nuevos.length) return;
  const { error } = await supabaseAdmin.from("personajes_serie").upsert(
    nuevos.map((p) => ({ serie_id: serieId, user_id: userId, clave: p.clave, nombre: p.nombre, rol: p.rol, descripcion: p.descripcion, imagen_url: p.imagen_url, cloudinary_public_id: p.cloudinary_public_id })),
    { onConflict: "serie_id,clave" }
  );
  if (error) throw new Error(`No se pudieron guardar los personajes: ${error.message}`);
}

export function carpetaMarca(nombreMarca: string | null | undefined): string {
  const slug = (nombreMarca ?? "marca").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `quiubot/${slug || "marca"}`;
}

export function crearSubida(cred: { cloudName: string; apiKey: string; apiSecret: string }) {
  return async (bytes: Uint8Array, p: { carpeta: string; nombre: string; formato: "png" | "jpeg" }): Promise<Subida> => {
    cloudinary.config({ cloud_name: cred.cloudName, api_key: cred.apiKey, api_secret: cred.apiSecret });
    const dataUri = `data:image/${p.formato};base64,${Buffer.from(bytes).toString("base64")}`;
    const r = await cloudinary.uploader.upload(dataUri, { resource_type: "image", folder: p.carpeta, public_id: p.nombre, overwrite: true });
    return { url: r.secure_url, public_id: r.public_id };
  };
}

export async function descargarImagen(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo descargar la ficha del personaje (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}
