import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { desencriptarSiHaceFalta } from "@/lib/crypto";
import { verificarLimite } from "@/lib/rateLimit";
import { registrarError } from "@/lib/registrarError";
import { accesoContenido } from "@/app/lib/accesoContenido";
import { errorDeOpenAI, respuestaErrorOpenAI } from "@/app/lib/openaiErrores";
import { reelIlustradoActivo } from "@/app/lib/reelIlustrado";
import { llamarOpenAI } from "@/app/lib/videoOrganico/generarGuionConVoz";
import { ESTILOS, IDS_ESTILO, esIdEstilo } from "@/app/lib/ilustracionIA/estilos";
import { frasesIlustrables } from "@/app/lib/ilustracionIA/escenasIA";
import { estimarCostoReel } from "@/app/lib/ilustracionIA/costos";
import { generarIlustraciones } from "@/app/lib/ilustracionIA/generarIlustraciones";
import { MODELO_IMAGEN_POR_DEFECTO, type CalidadImagen } from "@/app/lib/ilustracionIA/openaiImagenes";
import { MENSAJE_FALTA_SQL, carpetaMarca, crearSerie, crearSubida, descargarImagen, estiloDeMarca, guardarEstiloMarca, guardarPersonajes, personajesDeSerie, serieDePieza } from "@/app/lib/ilustracionIA/datos";
import type { Guion } from "@/video/guion.schema";
import { ILUSTRACIONES_IA_ACTIVAS } from "@/app/lib/ilustracionIA/config";

// Ilustraciones por escena con IA (fases 1 y 2). Solo cuentas de
// REELS_ILUSTRADOS_EMAILS. GET: el estimado de costo (antes de gastar).
// POST: genera, con confirmación explícita del usuario.

type Pieza = { id: string; estado: string; tema: string | null; guion: Guion | null; serie_id?: string | null; continua_de_id?: string | null };
const CALIDADES: CalidadImagen[] = ["low", "medium", "high"];
const esCalidad = (x: unknown): x is CalidadImagen => typeof x === "string" && (CALIDADES as string[]).includes(x);

const DESACTIVADAS = () => NextResponse.json({ error: "Las ilustraciones con IA están desactivadas." }, { status: 404 });

async function cargar(id: string) {
  const acceso = await accesoContenido<{ openai_key: string | null; cloudinary_name: string | null; cloudinary_key: string | null; cloudinary_secret: string | null }>("openai_key, cloudinary_name, cloudinary_key, cloudinary_secret");
  if (acceso.error) return { error: acceso.error } as const;
  const { usuario, email } = acceso;
  if (!reelIlustradoActivo(email)) return { error: NextResponse.json({ error: "Las ilustraciones con IA todavía no están disponibles para tu cuenta." }, { status: 403 }) } as const;
  const { data: pieza, error } = await supabaseAdmin.from("publicaciones_organicas").select("id, estado, tema, guion, serie_id, continua_de_id").eq("id", id).eq("user_id", usuario.id).maybeSingle();
  if (error) return { error: NextResponse.json({ error: /serie_id/.test(error.message) ? MENSAJE_FALTA_SQL : "No se pudo leer la pieza." }, { status: 500 }) } as const;
  if (!pieza) return { error: NextResponse.json({ error: "Pieza no encontrada." }, { status: 404 }) } as const;
  return { usuario, email, pieza: pieza as unknown as Pieza } as const;
}

function narracionesDe(guion: Guion): { id: string; narracion: string }[] {
  return guion.escenas.map((e) => ({ id: e.id, narracion: e.narracion ?? "" }));
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!ILUSTRACIONES_IA_ACTIVAS) return DESACTIVADAS();
  const { id } = await params;
  const c = await cargar(id);
  if ("error" in c && c.error) return c.error;
  const { usuario, pieza } = c;
  const plan = pieza.guion?.ilustrado;
  if (!plan) return NextResponse.json({ disponible: false, motivo: "Este reel no tiene plan ilustrado." });
  try {
    const [estilo, serie] = await Promise.all([estiloDeMarca(usuario.id), serieDePieza(pieza, usuario.id)]);
    const personajes = serie ? await personajesDeSerie(serie.id) : [];
    const escenas = frasesIlustrables(plan).length;
    // Episodio 1 de una serie: se crea la ficha del protagonista (1 imagen).
    const personajesNuevos = personajes.length ? 0 : 1;
    return NextResponse.json({
      disponible: escenas > 0,
      escenas,
      personajesNuevos,
      personajesDeSerie: personajes.map((p) => ({ nombre: p.nombre, rol: p.rol, imagen_url: p.imagen_url })),
      // El estilo de una serie ya creada manda (sus personajes nacieron así).
      estilo: serie?.estilo ?? estilo.preset,
      estiloFijadoPorSerie: !!serie,
      calidad: estilo.calidad,
      modelo: MODELO_IMAGEN_POR_DEFECTO,
      estimado: estimarCostoReel({ escenas, personajesNuevos, calidad: estilo.calidad }),
      estilos: IDS_ESTILO.map((e) => ({ id: e, nombre: ESTILOS[e].nombre, descripcion: ESTILOS[e].descripcion })),
      yaGeneradas: plan.ilustracionesIA?.length ?? 0,
    });
  } catch (err) {
    return NextResponse.json({ disponible: false, motivo: String(err).includes("ilustraciones_ia.sql") ? MENSAJE_FALTA_SQL : "No se pudo calcular el estimado." }, { status: 200 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!ILUSTRACIONES_IA_ACTIVAS) return DESACTIVADAS();
  const { id } = await params;
  const cuerpo = (await req.json().catch(() => null)) as { estilo?: unknown; calidad?: unknown; confirmado?: unknown } | null;
  if (cuerpo?.confirmado !== true) return NextResponse.json({ error: "Confirma el costo estimado antes de generar las ilustraciones." }, { status: 400 });
  if (!esIdEstilo(cuerpo.estilo) || !esCalidad(cuerpo.calidad)) return NextResponse.json({ error: "Elige un estilo y una calidad válidos." }, { status: 400 });
  const c = await cargar(id);
  if ("error" in c && c.error) return c.error;
  const { usuario, email, pieza } = c;
  if (!verificarLimite(`contenido-ilustraciones:${email}`, 4, 10 * 60 * 1000)) return NextResponse.json({ error: "Estás generando ilustraciones muy seguido. Espera unos minutos." }, { status: 429 });
  if (pieza.estado !== "borrador") return NextResponse.json({ error: `Esta pieza está en estado "${pieza.estado}": las ilustraciones se generan antes de crear el video.` }, { status: 400 });
  const guion = pieza.guion;
  const plan = guion?.ilustrado;
  if (!guion || !plan) return NextResponse.json({ error: "Primero genera el guion del reel." }, { status: 400 });
  if (!usuario.openai_key || !usuario.cloudinary_name || !usuario.cloudinary_key || !usuario.cloudinary_secret) return NextResponse.json({ error: "Conecta OpenAI y Cloudinary en Integraciones." }, { status: 400 });

  let apiKey: string, cloudKey: string, cloudSecret: string;
  try {
    apiKey = desencriptarSiHaceFalta(usuario.openai_key);
    cloudKey = desencriptarSiHaceFalta(usuario.cloudinary_key);
    cloudSecret = desencriptarSiHaceFalta(usuario.cloudinary_secret);
  } catch {
    return NextResponse.json({ error: "No se pudieron leer tus llaves guardadas." }, { status: 500 });
  }

  try {
    const { data: marca } = await supabaseAdmin.from("marcas").select("nombre_marca, info_adicional").eq("email", email).maybeSingle();
    // Serie: la de la pieza o la del episodio anterior; si no hay, nace aquí
    // con el estilo elegido (el episodio 1).
    let serie = await serieDePieza(pieza, usuario.id);
    const estiloUsado = serie?.estilo ?? cuerpo.estilo;
    if (!serie) serie = { id: await crearSerie(usuario.id, (pieza.tema ?? "Serie").split(/[.!?\n]/)[0], estiloUsado), estilo: estiloUsado };
    if (pieza.serie_id !== serie.id) await supabaseAdmin.from("publicaciones_organicas").update({ serie_id: serie.id }).eq("id", pieza.id).eq("user_id", usuario.id);
    await guardarEstiloMarca(usuario.id, cuerpo.estilo, cuerpo.calidad);
    const personajesSerie = await personajesDeSerie(serie.id);
    const base = `${carpetaMarca(marca?.nombre_marca as string | null)}/series/${serie.id}`;

    const r = await generarIlustraciones(
      {
        narraciones: narracionesDe(guion),
        plan,
        estilo: estiloUsado,
        calidad: cuerpo.calidad,
        personajesSerie,
        negocio: ((marca?.info_adicional as string | null) ?? "").slice(0, 600),
        carpetaEpisodio: `${base}/episodios/${pieza.id}`,
        carpetaPersonajes: `${base}/personajes`,
      },
      { apiKey, llamarTexto: (p) => llamarOpenAI(apiKey, p), subir: crearSubida({ cloudName: usuario.cloudinary_name, apiKey: cloudKey, apiSecret: cloudSecret }), descargar: descargarImagen }
    );
    await guardarPersonajes(serie.id, usuario.id, r.personajesNuevos);

    const guionNuevo: Guion = { ...guion, ilustrado: { ...plan, ilustracionesIA: r.ilustraciones }, costoIlustracionesIA: r.costo };
    const { error } = await supabaseAdmin
      .from("publicaciones_organicas")
      .update({ guion: guionNuevo, actualizado_en: new Date().toISOString() })
      .eq("id", pieza.id)
      .eq("user_id", usuario.id);
    if (error) throw new Error(`No se pudo guardar: ${error.message}`);
    const conKit = r.escenas.filter((e) => e.estado === "kit");
    if (conKit.length) {
      registrarError({ origen: "contenido_ilustraciones", userId: usuario.id, email, paso: "control_calidad", errorMensaje: `${conKit.length} escena(s) quedaron con el kit (no pasaron el control dos veces).`, detalleTecnico: conKit.map((e) => `${e.escena_id}: ${e.problema}`).join(" || ") });
    }
    return NextResponse.json({ guion: guionNuevo, escenas: r.escenas, costo: r.costo, ms: r.ms });
  } catch (err) {
    const detalle = String(err);
    registrarError({ origen: "contenido_ilustraciones", userId: usuario.id, email, paso: "generar", errorMensaje: "No se pudieron generar las ilustraciones.", detalleTecnico: detalle.slice(0, 1500) });
    const errorOpenAI = errorDeOpenAI(detalle);
    if (errorOpenAI) {
      const res = respuestaErrorOpenAI(errorOpenAI);
      return NextResponse.json(res.cuerpo, { status: res.status });
    }
    if (detalle.includes("ilustraciones_ia.sql")) return NextResponse.json({ error: MENSAJE_FALTA_SQL }, { status: 503 });
    return NextResponse.json({ error: "No pudimos generar las ilustraciones esta vez (ya lo reintentamos). El reel sigue listo con las ilustraciones de siempre; vuelve a intentar en unos minutos." }, { status: 503 });
  }
}
