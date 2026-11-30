import "server-only";
// "Mis personajes" (docs/sql/personajes_kit.sql): el elenco de cada marca
// con parámetros del kit, y los elementos que faltan en el kit.
import { supabaseAdmin } from "@/lib/supabase";
import { FichaKitSchema, MAX_SECUNDARIOS, type Elenco, type FichaKit } from "@/video/ilustrado/kit/elenco";
import type { FaltanteKit, PlanIlustrado } from "@/video/ilustrado/motor/plan";

export const MENSAJE_FALTA_SQL_PERSONAJES = "\"Mis personajes\" todavía no está activado en la base de datos (falta correr docs/sql/personajes_kit.sql).";
export const MAX_PERSONAJES_POR_MARCA = 30;

export type PersonajeMarca = { id: string; nombre: string; ficha: FichaKit; creado_en: string };

export function esFaltaDeSql(error: { message?: string; code?: string } | null | undefined): boolean {
  return !!error && (error.code === "42P01" || error.code === "42703" || /does not exist|schema cache/i.test(error.message ?? ""));
}
const fallo = (error: { message?: string; code?: string }, que: string) => new Error(esFaltaDeSql(error) ? MENSAJE_FALTA_SQL_PERSONAJES : `${que}: ${error.message}`);

// Una ficha guardada que ya no valida (por ejemplo, el kit cambió) no se
// pierde: se descarta de la lista con su motivo en el log.
function leer(fila: { id: string; nombre: string; ficha: unknown; creado_en: string }): PersonajeMarca | null {
  const f = FichaKitSchema.safeParse({ ...(fila.ficha as object), nombre: fila.nombre });
  if (!f.success) {
    console.error(`Personaje ${fila.id} con ficha inválida:`, f.error.issues.map((i) => i.message).join("; "));
    return null;
  }
  return { id: fila.id, nombre: fila.nombre, ficha: f.data, creado_en: fila.creado_en };
}

export async function listarPersonajes(userId: string): Promise<PersonajeMarca[]> {
  const { data, error } = await supabaseAdmin.from("personajes_marca").select("id, nombre, ficha, creado_en").eq("user_id", userId).order("creado_en");
  if (error) throw fallo(error, "No se pudieron leer los personajes");
  return (data ?? []).map(leer).filter((x): x is PersonajeMarca => !!x);
}

export async function crearPersonaje(userId: string, ficha: FichaKit): Promise<PersonajeMarca> {
  const { count, error: errCount } = await supabaseAdmin.from("personajes_marca").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (errCount) throw fallo(errCount, "No se pudo crear el personaje");
  if ((count ?? 0) >= MAX_PERSONAJES_POR_MARCA) throw new Error(`Puedes tener hasta ${MAX_PERSONAJES_POR_MARCA} personajes. Borra alguno para crear otro.`);
  const { nombre, ...rasgos } = ficha;
  const { data, error } = await supabaseAdmin.from("personajes_marca").insert({ user_id: userId, nombre, ficha: rasgos }).select("id, nombre, ficha, creado_en").single();
  if (error || !data) throw fallo(error ?? {}, "No se pudo crear el personaje");
  return leer(data)!;
}

export async function actualizarPersonaje(userId: string, id: string, ficha: FichaKit): Promise<PersonajeMarca | null> {
  const { nombre, ...rasgos } = ficha;
  const { data, error } = await supabaseAdmin.from("personajes_marca").update({ nombre, ficha: rasgos, actualizado_en: new Date().toISOString() }).eq("id", id).eq("user_id", userId).select("id, nombre, ficha, creado_en").maybeSingle();
  if (error) throw fallo(error, "No se pudo guardar el personaje");
  return data ? leer(data) : null;
}

export async function borrarPersonaje(userId: string, id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("personajes_marca").delete().eq("id", id).eq("user_id", userId).select("id");
  if (error) throw fallo(error, "No se pudo borrar el personaje");
  return (data ?? []).length > 0;
}

// Ids elegidos para un reel -> solo los que son de este usuario.
export async function validarIdsPersonajes(userId: string, ids: string[]): Promise<string[]> {
  const unicos = [...new Set(ids.filter((x) => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)))];
  if (!unicos.length) return [];
  const { data, error } = await supabaseAdmin.from("personajes_marca").select("id").eq("user_id", userId).in("id", unicos);
  if (error) throw fallo(error, "No se pudieron leer los personajes");
  const propios = new Set((data ?? []).map((d) => d.id as string));
  return unicos.filter((x) => propios.has(x));
}

// El elenco de un reel: el protagonista y los secundarios elegidos (por
// id). Un personaje borrado o inválido simplemente no entra.
export async function elencoDeIds(userId: string, protagonistaId: string | null, secundariosIds: string[]): Promise<Elenco | null> {
  if (!protagonistaId) return null;
  const ids = [protagonistaId, ...secundariosIds.slice(0, MAX_SECUNDARIOS)];
  const { data, error } = await supabaseAdmin.from("personajes_marca").select("id, nombre, ficha, creado_en").eq("user_id", userId).in("id", ids);
  if (error) {
    if (esFaltaDeSql(error)) return null;
    throw fallo(error, "No se pudieron leer los personajes del reel");
  }
  const porId = new Map((data ?? []).map((d) => [d.id as string, leer(d)]));
  const prota = porId.get(protagonistaId);
  if (!prota) return null;
  const secundarios = secundariosIds.map((x) => porId.get(x)?.ficha).filter((x): x is FichaKit => !!x);
  return { prota: prota.ficha, ...(secundarios.length ? { secundarios } : {}) };
}

// Los faltantes del plan, uno por fila (agregados en el admin). Nunca
// bloquea la generación.
export async function registrarFaltantes(userId: string, piezaId: string, plan: PlanIlustrado | null | undefined, narraciones: { id: string; narracion: string }[]): Promise<void> {
  const faltantes: FaltanteKit[] = plan?.faltantes ?? [];
  if (!faltantes.length) return;
  const frase = Object.fromEntries(narraciones.map((n) => [n.id, n.narracion]));
  const { error } = await supabaseAdmin.from("elementos_faltantes_kit").insert(
    faltantes.map((f) => ({ user_id: userId, pieza_id: piezaId, elemento: f.elemento.trim().toLowerCase().slice(0, 60), frase: (frase[f.escena_id] ?? "").slice(0, 300) }))
  );
  if (error) console.error("No se pudieron registrar los elementos que faltan en el kit:", error.message);
}

// El elenco elegido de una pieza (para heredarlo). Tolerante: si las
// columnas todavía no existen (SQL sin correr), devuelve null.
export async function elencoIdsDePieza(userId: string, piezaId: string): Promise<{ protagonista_id: string; secundarios_ids: string[] } | null> {
  const { data, error } = await supabaseAdmin.from("publicaciones_organicas").select("protagonista_id, secundarios_ids").eq("id", piezaId).eq("user_id", userId).maybeSingle();
  if (error || !data?.protagonista_id) return null;
  return { protagonista_id: data.protagonista_id as string, secundarios_ids: (data.secundarios_ids as string[] | null) ?? [] };
}
