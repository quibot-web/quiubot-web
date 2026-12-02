// "Mi kit" (kit vestido con la marca, 2 dic 2026; solo cuentas del reel
// ilustrado): leer lo guardado (tabla kits_marca, docs/sql/kits_marca.sql)
// y armar el vestido que copia el plan. Solo lectura acá; la ruta
// /api/contenido/mi-kit guarda. Sin el SQL corrido: el kit automático (la
// paleta de la marca), nunca un error que frene el reel.
import { supabaseAdmin } from "@/lib/supabase";
import { KitMarcaSchema, vestidoDeMarca, type KitMarca, type VestidoMarca } from "@/video/ilustrado/kit/vestidoMarca";
import type { TemaGuion } from "@/video/tema";

export const MENSAJE_FALTA_SQL_KIT = "Falta correr el SQL de Mi kit (docs/sql/kits_marca.sql): por ahora se usa el kit automático y los cambios no se guardan.";
export const esErrorFaltaTablaKit = (mensaje: string | undefined) => !!mensaje && /kits_marca/.test(mensaje);

export async function leerKitMarca(userId: string): Promise<{ kit: KitMarca | null; faltaSql: boolean }> {
  // Nunca frena el guion: si la consulta falla, el kit automático.
  let data: unknown = null;
  try {
    const r = await supabaseAdmin.from("kits_marca").select("rubro, lugar_principal, colores, logo_en").eq("user_id", userId).maybeSingle();
    if (r.error) return { kit: null, faltaSql: esErrorFaltaTablaKit(r.error.message) };
    data = r.data;
  } catch {
    return { kit: null, faltaSql: false };
  }
  if (!data) return { kit: null, faltaSql: false };
  const r = KitMarcaSchema.safeParse(data);
  return { kit: r.success ? r.data : null, faltaSql: false };
}

// Lo que la marca escribió de sí misma (para sugerir el rubro): info
// adicional, sector y nombres de sus productos. Nunca el ADN (es estilo).
export function textoNegocioDeMarca(infoAdicional: string | null | undefined, productos: { nombre: string; destacar?: string | null }[], sector?: string | null): string {
  return [sector ?? "", infoAdicional ?? "", ...productos.map((p) => `${p.nombre} ${p.destacar ?? ""}`)].join("\n");
}

export function vestidoDesdeTema(kit: KitMarca | null, tema: Pick<TemaGuion, "color_primario" | "color_secundario" | "logo_url" | "nombre_marca" | "fuente">, textoNegocio: string): VestidoMarca {
  return vestidoDeMarca(kit, { nombre: tema.nombre_marca, colorPrimario: tema.color_primario, colorSecundario: tema.color_secundario, logoUrl: tema.logo_url, fuente: tema.fuente, textoNegocio });
}
