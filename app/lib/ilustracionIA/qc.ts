// Control de calidad por visión de las ilustraciones de un reel: UNA
// llamada con todas las imágenes (más las fichas de los personajes
// recurrentes para comparar). Por cada escena: ¿muestra lo que dice la
// frase?, ¿tiene letras o texto?, ¿el personaje recurrente es el mismo?
import { z } from "zod";
import { PRECIO_QC_POR_MILLON } from "./costos";

export type ItemQc = { escena_id: string; frase: string; descripcion: string; bytes: Uint8Array; tipo: string; personajes: string[] };
export type FichaQc = { clave: string; nombre: string; bytes: Uint8Array; tipo: string };

const VeredictoSchema = z.object({
  escenas: z.array(
    z.object({
      escena_id: z.string(),
      muestra_la_frase: z.boolean(),
      tiene_texto: z.boolean(),
      personaje_igual: z.boolean().nullable(),
      // false si una CARA cae en el 22 % superior (ahí va el subtítulo).
      zona_subtitulo_libre: z.boolean().default(true),
      problema: z.string().max(300).nullable(),
    })
  ),
});
// aprobada: todo bien. aceptable: sin problemas graves (texto, personaje
// distinto, no muestra la frase); el encuadre solo motiva un reintento.
export type Veredicto = z.infer<typeof VeredictoSchema>["escenas"][number] & { aprobada: boolean; aceptable: boolean };

const dataUrl = (bytes: Uint8Array, tipo: string) => `data:${tipo};base64,${Buffer.from(bytes).toString("base64")}`;

export function aceptable(v: Pick<Veredicto, "muestra_la_frase" | "tiene_texto" | "personaje_igual">): boolean {
  return v.muestra_la_frase && !v.tiene_texto && v.personaje_igual !== false;
}
export function aprobada(v: Pick<Veredicto, "muestra_la_frase" | "tiene_texto" | "personaje_igual" | "zona_subtitulo_libre">): boolean {
  return aceptable(v) && v.zona_subtitulo_libre !== false;
}

export async function revisarIlustraciones(apiKey: string, items: ItemQc[], fichas: FichaQc[], modelo = "gpt-5.6-sol"): Promise<{ veredictos: Veredicto[]; costoUsd: number }> {
  const contenido: unknown[] = [
    {
      type: "text",
      text: `Eres el control de calidad de las ilustraciones de un reel. Primero vienen las FICHAS de los personajes recurrentes (si hay) y después una imagen por escena, cada una con su frase.
Para cada escena responde:
- muestra_la_frase: true si la imagen muestra lo CONCRETO y visible de la frase (lugar, personas, acción, objetos clave). Sé estricto con lo concreto: si la frase dice "ocho tortas en la vitrina", tiene que haber tortas en una vitrina. Lo abstracto no se puede dibujar sin texto y NO se exige: para qué es algo ("para anuncios"), cuándo ("este mes"), cuántas oportunidades, intenciones. Las imágenes NUNCA llevan números ni texto: cifras, montos, porcentajes o plazos ("trescientos mil pesos", "este mes", "20 %") no tienen que leerse; basta con que la idea se represente (dinero con monedas o una billetera, tiempo con luz o un reloj sin números).
- tiene_texto: true si hay letras, palabras, números, logos o texto deformado en cualquier parte (carteles, etiquetas, pantallas, ropa).
- personaje_igual: si la escena lleva un personaje recurrente, true si es claramente la MISMA persona de su ficha (cara, pelo, tono de piel, ropa); false si cambió; null si la escena no lleva recurrentes.
- zona_subtitulo_libre: false solo si una CARA está dentro del 22 % superior de la imagen (ahí va el subtítulo y la taparía). Objetos, paredes o estantes arriba no cuentan.
- Los celulares se muestran a propósito sin pantalla legible: nunca pidas mostrar una pantalla.
- problema: en una frase corta y concreta, qué corregir (o null).
Responde SOLO un JSON: {"escenas":[{"escena_id":"e1","muestra_la_frase":true,"tiene_texto":false,"personaje_igual":true,"zona_subtitulo_libre":true,"problema":null}]}`,
    },
  ];
  for (const f of fichas) {
    contenido.push({ type: "text", text: `FICHA de ${f.clave} (${f.nombre}):` });
    contenido.push({ type: "image_url", image_url: { url: dataUrl(f.bytes, f.tipo), detail: "low" } });
  }
  for (const it of items) {
    contenido.push({ type: "text", text: `ESCENA ${it.escena_id}. Frase: "${it.frase}". Recurrentes que deberían aparecer: ${it.personajes.length ? it.personajes.join(", ") : "ninguno"}.` });
    contenido.push({ type: "image_url", image_url: { url: dataUrl(it.bytes, it.tipo), detail: "auto" } });
  }
  let ultimo: unknown;
  for (let k = 1; k <= 3; k++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120_000);
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: modelo, messages: [{ role: "user", content: contenido }], response_format: { type: "json_object" }, max_completion_tokens: 8000 }),
        signal: controller.signal,
      });
      const texto = await res.text();
      if (!res.ok) throw new Error(`Error de OpenAI (${res.status}): ${texto.slice(0, 300)}`);
      const data = JSON.parse(texto) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      const parseado = VeredictoSchema.safeParse(JSON.parse(data.choices?.[0]?.message?.content ?? "{}"));
      if (!parseado.success) throw new Error("El control de calidad no devolvió un JSON válido.");
      const costoUsd = ((data.usage?.prompt_tokens ?? 0) * PRECIO_QC_POR_MILLON.entrada + (data.usage?.completion_tokens ?? 0) * PRECIO_QC_POR_MILLON.salida) / 1_000_000;
      const porId = new Map(parseado.data.escenas.map((e) => [e.escena_id, e]));
      // Una escena que el control no devolvió se trata como aprobada: el
      // control es una ayuda, no debe tumbar una imagen por omisión.
      const veredictos = items.map((it) => {
        const v = porId.get(it.escena_id) ?? { escena_id: it.escena_id, muestra_la_frase: true, tiene_texto: false, personaje_igual: null, zona_subtitulo_libre: true, problema: null };
        return { ...v, aprobada: aprobada(v), aceptable: aceptable(v) };
      });
      return { veredictos, costoUsd };
    } catch (err) {
      ultimo = err;
      if (/insufficient_quota|invalid_api_key|\(401\)/.test(String(err)) || k === 3) break;
      await new Promise((r) => setTimeout(r, 2000 * k));
    } finally {
      clearTimeout(timer);
    }
  }
  // Si el control mismo falla, no se bloquean las imágenes (quedan sin
  // revisar y se registra).
  console.error("Control de calidad de ilustraciones no disponible:", String(ultimo).slice(0, 300));
  return { veredictos: items.map((it) => ({ escena_id: it.escena_id, muestra_la_frase: true, tiene_texto: false, personaje_igual: null, zona_subtitulo_libre: true, problema: "sin revisar (falló el control)", aprobada: true, aceptable: true })), costoUsd: 0 };
}
