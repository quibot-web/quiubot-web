import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { accesoContenido } from "@/app/lib/accesoContenido";
import { reelIlustradoActivo } from "@/app/lib/reelIlustrado";
import { esErrorFaltaTablaKit, leerKitMarca, MENSAJE_FALTA_SQL_KIT, textoNegocioDeMarca } from "@/app/lib/kitMarca";
import { KIT_VACIO, KitMarcaSchema, rubroSugerido, type DatosMarcaKit } from "@/video/ilustrado/kit/vestidoMarca";
import { construirTemaDesdeAdn } from "@/video/tema";

// "Mi kit" (2 dic 2026, solo cuentas del reel ilustrado): el kit de los
// reels vestido con la marca. GET: lo guardado (o el automático) y los
// datos de la marca para la vista previa. PUT: guarda (tabla kits_marca).

async function datosDeMarca(email: string, userId: string): Promise<{ datos: DatosMarcaKit; rubroSugerido: ReturnType<typeof rubroSugerido> } | null> {
  const { data: marca } = await supabaseAdmin.from("marcas").select("adn_marca, nombre_marca, logo_url, info_adicional, sector").eq("email", email).maybeSingle();
  if (!marca?.adn_marca) return null;
  const tema = construirTemaDesdeAdn({ ...(marca.adn_marca as Record<string, unknown>), logo_url: marca.logo_url ?? null, nombre_marca: marca.nombre_marca ?? null });
  const { data: productos } = await supabaseAdmin.from("productos").select("nombre, destacar").eq("user_id", userId).eq("activo", true).limit(15);
  const texto = textoNegocioDeMarca(marca.info_adicional as string | null, (productos ?? []) as { nombre: string; destacar: string | null }[], marca.sector as string | null);
  return {
    // textoNegocio no viaja al navegador: solo el rubro que sugiere.
    datos: { nombre: tema.nombre_marca, colorPrimario: tema.color_primario, colorSecundario: tema.color_secundario, logoUrl: tema.logo_url, fuente: tema.fuente, textoNegocio: null },
    rubroSugerido: rubroSugerido(texto),
  };
}

export async function GET() {
  const acceso = await accesoContenido("", { soloLectura: true });
  if (acceso.error) return acceso.error;
  if (!reelIlustradoActivo(acceso.email)) return NextResponse.json({ disponible: false });
  const marca = await datosDeMarca(acceso.email, acceso.usuario.id);
  if (!marca) return NextResponse.json({ disponible: false, motivo: "Genera primero el ADN de tu marca en Mi marca: de ahí salen los colores de tu kit." });
  const { kit, faltaSql } = await leerKitMarca(acceso.usuario.id);
  return NextResponse.json({ disponible: true, kit: kit ?? KIT_VACIO, ...marca, ...(faltaSql ? { aviso: MENSAJE_FALTA_SQL_KIT } : {}) });
}

export async function PUT(req: NextRequest) {
  const acceso = await accesoContenido();
  if (acceso.error) return acceso.error;
  if (!reelIlustradoActivo(acceso.email)) return NextResponse.json({ error: "\"Mi kit\" todavía no está disponible para tu cuenta." }, { status: 403 });
  const kit = KitMarcaSchema.safeParse(await req.json().catch(() => null));
  if (!kit.success) return NextResponse.json({ error: "Revisa los datos de tu kit." }, { status: 400 });
  const { error } = await supabaseAdmin
    .from("kits_marca")
    .upsert({ user_id: acceso.usuario.id, ...kit.data, actualizado_en: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: esErrorFaltaTablaKit(error.message) ? MENSAJE_FALTA_SQL_KIT : "No se pudo guardar tu kit." }, { status: esErrorFaltaTablaKit(error.message) ? 503 : 500 });
  return NextResponse.json({ ok: true, kit: kit.data });
}
