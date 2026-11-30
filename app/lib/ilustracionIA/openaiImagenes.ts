// Cliente de la API de imágenes de OpenAI para las ilustraciones por escena
// (fase 1, 30 nov 2026). Solo fetch, sin "server-only": lo usan la ruta y
// los scripts locales de muestra.
//
// Modelos (confirmado en developers.openai.com, 30 nov 2026):
//   - gpt-image-1-mini se apaga el 1 de diciembre de 2026: NO se usa.
//   - gpt-image-2.6-flare ("fast iteration") por defecto; -sunburst para
//     más precisión. Mismo precio por token:
//       texto entrada $5 / 1M, imagen entrada $8 / 1M, imagen salida $30 / 1M.
//   El costo de cada llamada se calcula con el `usage` que devuelve la API,
//   no con una tabla: la cantidad de tokens por imagen depende del modelo y
//   de la calidad (la guía no publica una tabla para 2.6).
export const MODELO_IMAGEN_POR_DEFECTO = "gpt-image-2.6-flare";
export type ModeloImagen = "gpt-image-2.6-flare" | "gpt-image-2.6-sunburst";
export type CalidadImagen = "low" | "medium" | "high";

export const PRECIO_USD_POR_MILLON = { textoEntrada: 5, imagenEntrada: 8, imagenSalida: 30 } as const;

export type UsoImagen = {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { text_tokens?: number; image_tokens?: number };
  output_tokens_details?: { image_tokens?: number; text_tokens?: number };
};

export function costoUsdDeUso(u: UsoImagen | undefined): number {
  if (!u) return 0;
  const textoIn = u.input_tokens_details?.text_tokens ?? 0;
  const imagenIn = u.input_tokens_details?.image_tokens ?? Math.max(0, (u.input_tokens ?? 0) - textoIn);
  // La salida de un modelo de imágenes se cobra como imagen.
  const salida = u.output_tokens ?? 0;
  return (textoIn * PRECIO_USD_POR_MILLON.textoEntrada + imagenIn * PRECIO_USD_POR_MILLON.imagenEntrada + salida * PRECIO_USD_POR_MILLON.imagenSalida) / 1_000_000;
}

export type ResultadoImagen = { bytes: Uint8Array; formato: "png" | "jpeg" | "webp"; uso: UsoImagen | undefined; costoUsd: number; ms: number };

export class ErrorImagenUsuario extends Error {
  // Bloqueo de contenido u otro error que solo se arregla cambiando el
  // pedido: no se reintenta igual.
  constructor(mensaje: string, public codigo: string) {
    super(mensaje);
    this.name = "ErrorImagenUsuario";
  }
}

const TIMEOUT_MS = 180_000; // la guía avisa hasta 2 minutos en prompts complejos
const INTENTOS = 3;

type Comunes = {
  apiKey: string;
  prompt: string;
  modelo?: ModeloImagen;
  calidad?: CalidadImagen;
  tamano?: string; // "1024x1536" (vertical) por defecto
  fondo?: "transparent" | "opaque" | "auto";
  formato?: "png" | "jpeg" | "webp";
  complejidad?: "low" | "medium" | "high";
};

function reintentable(status: number, cuerpo: string): boolean {
  if (/insufficient_quota|credit_balance_exhausted|invalid_api_key/i.test(cuerpo)) return false;
  return status === 429 || status >= 500;
}

async function llamar(url: string, init: () => RequestInit, formato: ResultadoImagen["formato"]): Promise<ResultadoImagen> {
  let ultimo: unknown;
  for (let k = 1; k <= INTENTOS; k++) {
    const t0 = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...init(), signal: controller.signal });
      const texto = await res.text();
      if (!res.ok) {
        if (/moderation_blocked|image_generation_user_error/.test(texto)) {
          const codigo = /moderation_blocked/.test(texto) ? "moderation_blocked" : "image_generation_user_error";
          throw new ErrorImagenUsuario(`OpenAI rechazó la imagen (${codigo}).`, codigo);
        }
        const err = new Error(`Error de OpenAI (${res.status}): ${texto.slice(0, 500)}`);
        if (!reintentable(res.status, texto) || k === INTENTOS) throw err;
        ultimo = err;
      } else {
        const data = JSON.parse(texto) as { data?: { b64_json?: string }[]; usage?: UsoImagen };
        const b64 = data.data?.[0]?.b64_json;
        if (!b64) throw new Error("OpenAI no devolvió la imagen.");
        return { bytes: new Uint8Array(Buffer.from(b64, "base64")), formato, uso: data.usage, costoUsd: costoUsdDeUso(data.usage), ms: Date.now() - t0 };
      }
    } catch (err) {
      if (err instanceof ErrorImagenUsuario) throw err;
      const t = String(err);
      if (!/AbortError|aborted|fetch failed|ECONNRESET|ETIMEDOUT|\((429|5\d\d)\)/.test(t) || k === INTENTOS) throw err;
      ultimo = err;
    } finally {
      clearTimeout(timer);
    }
    await new Promise((r) => setTimeout(r, 2000 * k));
  }
  throw ultimo instanceof Error ? ultimo : new Error(String(ultimo));
}

export function generarImagen(p: Comunes): Promise<ResultadoImagen> {
  const formato = p.formato ?? "png";
  return llamar(
    "https://api.openai.com/v1/images/generations",
    () => ({
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.apiKey}` },
      body: JSON.stringify({
        model: p.modelo ?? MODELO_IMAGEN_POR_DEFECTO,
        prompt: p.prompt,
        size: p.tamano ?? "1024x1536",
        quality: p.calidad ?? "medium",
        background: p.fondo ?? "auto",
        output_format: formato,
        ...(p.complejidad ? { complexity: p.complejidad } : {}),
        n: 1,
      }),
    }),
    formato
  );
}

// Edición con imágenes de referencia (estilo, personaje): multipart image[].
export function editarImagen(p: Comunes & { referencias: { bytes: Uint8Array; nombre: string; tipo?: string }[] }): Promise<ResultadoImagen> {
  const formato = p.formato ?? "png";
  return llamar(
    "https://api.openai.com/v1/images/edits",
    () => {
      const fd = new FormData();
      fd.append("model", p.modelo ?? MODELO_IMAGEN_POR_DEFECTO);
      fd.append("prompt", p.prompt);
      fd.append("size", p.tamano ?? "1024x1536");
      fd.append("quality", p.calidad ?? "medium");
      fd.append("background", p.fondo ?? "auto");
      fd.append("output_format", formato);
      if (p.complejidad) fd.append("complexity", p.complejidad);
      for (const r of p.referencias) fd.append("image[]", new Blob([new Uint8Array(r.bytes)], { type: r.tipo ?? "image/png" }), r.nombre);
      return { method: "POST", headers: { Authorization: `Bearer ${p.apiKey}` }, body: fd };
    },
    formato
  );
}
