// La versión del reel que va a Instagram, lista y verificada ANTES de crear
// el contenedor (2 dic 2026). Causa del reel cortado ("Los ahorros de mamá ·
// Parte 2": 0:36 -> ~0:20): Instagram era el primero en pedir el derivado
// compatible (f_mp4,vc_h264,ac_aac...) y Cloudinary se lo transcodificaba al
// vuelo mientras lo bajaba (metadata del derivado: creado a las 15:01:01, un
// minuto después de la hora programada). Ahora:
//   1. se genera el derivado con la API de Cloudinary (explicit, sincrónico),
//   2. se lee su duración en la metadata de Cloudinary (Server-Timing
//      content-info de un HEAD: sin descargar el video), y
//   3. solo si mide lo esperado (el guion, o el original) se manda a Instagram.
import { v2 as cloudinary } from "cloudinary";
import { urlVideoCompatible } from "@/app/lib/cloudinaryUrl";
import { TOLERANCIA_DURACION_S, infoDeServerTiming } from "@/app/lib/duracionVideo";

export type Credenciales = { cloudName: string; apiKey: string; apiSecret: string };
export type DepsVersion = {
  generar: (publicId: string, transformacion: string, c: Credenciales) => Promise<void>;
  cabecera: (url: string) => Promise<{ ok: boolean; serverTiming: string | null }>;
  esperar: (ms: number) => Promise<void>;
};
export type ResultadoVersion = { ok: true; url: string; duracionS: number } | { ok: false; definitivo: boolean; motivo: string };

const DEPS: DepsVersion = {
  generar: async (publicId, transformacion, c) => {
    await cloudinary.uploader.explicit(publicId, { type: "upload", resource_type: "video", eager: [{ raw_transformation: transformacion }], eager_async: false, cloud_name: c.cloudName, api_key: c.apiKey, api_secret: c.apiSecret });
  },
  cabecera: async (url) => {
    const r = await fetch(url, { method: "HEAD", cache: "no-store" });
    return { ok: r.ok, serverTiming: r.headers.get("server-timing") };
  },
  esperar: (ms) => new Promise((ok) => setTimeout(ok, ms)),
};

// public_id del video a partir de su URL de entrega.
export function publicIdDeVideo(url: string): string | null {
  const m = /\/video\/upload\/(?:[^/]*_[^/]*\/)*(?:v\d+\/)?(.+)\.[a-z0-9]+$/i.exec(url);
  return m ? m[1] : null;
}

export async function prepararVersionInstagram(p: { urlVideo: string; ancho: number; esperadoS: number | null; credenciales: Credenciales | null }, deps: DepsVersion = DEPS): Promise<ResultadoVersion> {
  const url = urlVideoCompatible(p.urlVideo, p.ancho);
  const transformacion = url.match(/\/upload\/([^/]+)\//)![1];
  const publicId = publicIdDeVideo(p.urlVideo);
  if (!publicId) return { ok: false, definitivo: true, motivo: "la URL del video no es de Cloudinary" };
  if (!p.credenciales) return { ok: false, definitivo: true, motivo: "faltan las credenciales de Cloudinary para preparar el video" };
  try {
    await deps.generar(publicId, transformacion, p.credenciales);
  } catch (e) {
    return { ok: false, definitivo: false, motivo: `Cloudinary no pudo preparar la versión para Instagram (${e instanceof Error ? e.message : "error"})` };
  }
  // La metadata puede tardar un instante después de generarse.
  let info = { du: null as number | null, odu: null as number | null, bytes: null as number | null };
  for (let i = 0; i < 3; i++) {
    const h = await deps.cabecera(url).catch(() => ({ ok: false, serverTiming: null }));
    if (h.ok) info = infoDeServerTiming(h.serverTiming);
    if (info.du !== null) break;
    await deps.esperar(2000);
  }
  if (info.du === null) return { ok: false, definitivo: false, motivo: "Cloudinary no confirmó la duración de la versión para Instagram" };
  const esperado = p.esperadoS ?? info.odu;
  if (esperado === null) return { ok: false, definitivo: true, motivo: "no se sabe cuánto debe durar el video" };
  const f = (s: number) => `${s.toFixed(1).replace(".", ",")} s`;
  if (Math.abs(info.du - esperado) > TOLERANCIA_DURACION_S) return { ok: false, definitivo: true, motivo: `la versión para Instagram dura ${f(info.du)} y debería durar ${f(esperado)}` };
  if (info.odu !== null && Math.abs(info.du - info.odu) > TOLERANCIA_DURACION_S) return { ok: false, definitivo: true, motivo: `la versión para Instagram dura ${f(info.du)} y el video original ${f(info.odu)}` };
  return { ok: true, url, duracionS: info.du };
}
