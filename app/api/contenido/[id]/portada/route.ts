import { NextRequest, NextResponse } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { supabaseAdmin } from "@/lib/supabase";
import { accesoContenido } from "@/app/lib/accesoContenido";
import { desencriptarSiHaceFalta } from "@/lib/crypto";
import { registrarError } from "@/lib/registrarError";
import { reelIlustradoActivo } from "@/app/lib/reelIlustrado";
import { camposDePortada, esErrorFaltaColumnaPortada, esJpeg, ESTADOS_QUE_ACEPTAN_PORTADA, MAX_BYTES_PORTADA, MENSAJE_FALTA_SQL_PORTADA, serieDePortada, type FilaSerie } from "@/app/lib/portadaReel";
import type { Guion } from "@/video/guion.schema";

// Portada automática del reel ilustrado (2 dic 2026), solo cuentas de
// REELS_ILUSTRADOS_EMAILS. La portada se dibuja en el navegador (mismo kit
// que el reel) al terminar el render o con "Regenerar portada".
// GET: nombre y color de la serie (resueltos con la parte 1) y lo guardado.
// POST: guarda título/subtítulo/personaje y, si viene, sube el JPEG al
// Cloudinary del usuario (siempre el mismo archivo por pieza: sin basura).

const COLUMNAS = "id, estado, tema, guion, continua_de_id, portada_url, portada_titulo, portada_subtitulo, portada_personaje, portada_color, portada_omitida";
type Pieza = FilaSerie & { estado: string; portada_url: string | null; portada_titulo: string | null; portada_subtitulo: string | null; portada_personaje: string | null; portada_color: string | null; portada_omitida: boolean | null };

async function cargar<Extra extends object = Record<never, never>>(id: string, campos = "") {
  const acceso = await accesoContenido<Extra>(campos);
  if (acceso.error) return { error: acceso.error } as const;
  const { usuario, email } = acceso;
  if (!reelIlustradoActivo(email)) return { error: NextResponse.json({ error: "Las portadas automáticas todavía no están disponibles para tu cuenta." }, { status: 403 }) } as const;
  const { data, error } = await supabaseAdmin.from("publicaciones_organicas").select(COLUMNAS).eq("id", id).eq("user_id", usuario.id).maybeSingle();
  if (error) return { error: NextResponse.json({ error: esErrorFaltaColumnaPortada(error.message) ? MENSAJE_FALTA_SQL_PORTADA : "No se pudo leer la pieza." }, { status: 500 }) } as const;
  if (!data) return { error: NextResponse.json({ error: "Pieza no encontrada." }, { status: 404 }) } as const;
  return { usuario, email, pieza: data as unknown as Pieza } as const;
}

// La serie de la pieza: sube por continua_de_id hasta la parte 1.
async function serieDe(pieza: Pieza, userId: string) {
  const guion = pieza.guion as Guion | null;
  if (!guion?.serie) return null;
  let primera: FilaSerie = pieza;
  for (let k = 0; primera.continua_de_id && k < 5; k++) {
    const { data } = await supabaseAdmin.from("publicaciones_organicas").select("id, tema, guion, continua_de_id, portada_titulo, portada_color").eq("id", primera.continua_de_id).eq("user_id", userId).maybeSingle();
    if (!data) break;
    primera = data as unknown as FilaSerie;
  }
  const colorMarca = guion.tema?.color_primario ?? "#534AB7";
  return { ...serieDePortada(primera, colorMarca), parte: guion.serie.parte, total: guion.serie.total, esPrimera: primera.id === pieza.id };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await cargar(id);
  if ("error" in c && c.error) return c.error;
  const { usuario, pieza } = c;
  return NextResponse.json({
    serie: await serieDe(pieza, usuario.id),
    portada: { url: pieza.portada_url, titulo: pieza.portada_titulo, subtitulo: pieza.portada_subtitulo, personaje: pieza.portada_personaje, color: pieza.portada_color, omitida: !!pieza.portada_omitida },
    editable: (ESTADOS_QUE_ACEPTAN_PORTADA as readonly string[]).includes(pieza.estado),
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await cargar<{ cloudinary_name: string | null; cloudinary_key: string | null; cloudinary_secret: string | null }>(id, "cloudinary_name, cloudinary_key, cloudinary_secret");
  if ("error" in c && c.error) return c.error;
  const { usuario, email, pieza } = c;
  if (!(ESTADOS_QUE_ACEPTAN_PORTADA as readonly string[]).includes(pieza.estado)) {
    return NextResponse.json({ error: `Esta pieza está en estado "${pieza.estado}": la portada ya no se puede cambiar.` }, { status: 400 });
  }
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Faltan los datos de la portada." }, { status: 400 });
  const cambios: Record<string, unknown> = camposDePortada({ titulo: form.get("titulo") ?? undefined, subtitulo: form.get("subtitulo") ?? undefined, personaje: form.get("personaje") ?? undefined, color: form.get("color") ?? undefined });
  // En una serie, el color se elige en la parte 1 (las demás lo heredan).
  if ((pieza.guion as Guion | null)?.serie && pieza.continua_de_id) delete cambios.portada_color;

  const archivo = form.get("archivo");
  if (archivo instanceof Blob) {
    if (archivo.size > MAX_BYTES_PORTADA) return NextResponse.json({ error: "La portada pesa demasiado." }, { status: 400 });
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    if (!esJpeg(bytes)) return NextResponse.json({ error: "La portada tiene que ser JPEG." }, { status: 400 });
    if (!usuario.cloudinary_name || !usuario.cloudinary_key || !usuario.cloudinary_secret) {
      return NextResponse.json({ error: "Configura tus credenciales de Cloudinary en Integraciones" }, { status: 400 });
    }
    cloudinary.config({ cloud_name: usuario.cloudinary_name, api_key: desencriptarSiHaceFalta(usuario.cloudinary_key), api_secret: desencriptarSiHaceFalta(usuario.cloudinary_secret) });
    try {
      // Mismo archivo por pieza (overwrite): regenerar no deja portadas huérfanas.
      const subida = await cloudinary.uploader.upload(`data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`, { resource_type: "image", public_id: `quiubot_portadas/portada_${id}`, overwrite: true, invalidate: true, format: "jpg" });
      cambios.portada_url = subida.secure_url;
      // Portada nueva: si la anterior la rechazó Instagram, se vuelve a intentar con esta.
      cambios.portada_omitida = false;
    } catch (err) {
      registrarError({ origen: "contenido_portada", userId: usuario.id, email, paso: "subida_cloudinary", errorMensaje: "No se pudo subir la portada.", detalleTecnico: String(err) });
      return NextResponse.json({ error: "No se pudo subir la portada. Intenta de nuevo." }, { status: 503 });
    }
  }
  if (Object.keys(cambios).length === 0) return NextResponse.json({ error: "No hay nada que guardar." }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("publicaciones_organicas")
    .update({ ...cambios, actualizado_en: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", usuario.id)
    .in("estado", ESTADOS_QUE_ACEPTAN_PORTADA as unknown as string[])
    .select("portada_url, portada_titulo, portada_subtitulo, portada_personaje, portada_color")
    .maybeSingle();
  if (error) return NextResponse.json({ error: esErrorFaltaColumnaPortada(error.message) ? MENSAJE_FALTA_SQL_PORTADA : "No se pudo guardar la portada." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "La pieza cambió de estado mientras guardabas la portada." }, { status: 409 });
  return NextResponse.json({ ok: true, portada: { url: data.portada_url, titulo: data.portada_titulo, subtitulo: data.portada_subtitulo, personaje: data.portada_personaje, color: data.portada_color } });
}
