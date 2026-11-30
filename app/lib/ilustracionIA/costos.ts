// Estimado de costo de las ilustraciones de un reel, para mostrarlo ANTES
// de generar (el usuario confirma). Calibrado con mediciones reales del
// 30 nov 2026 (gpt-image-2.6-flare, 1024x1536, `usage` de la API):
//   salida: low 664 · medium 1132 · high 1353 tokens de imagen ($30 / 1M)
//   cada imagen de referencia: 1536 tokens de entrada ($8 / 1M)
//   prompt de texto: ~220 tokens ($5 / 1M)
// El costo REAL de cada llamada se guarda aparte (openaiImagenes.costoUsdDeUso).
import { PRECIO_USD_POR_MILLON, type CalidadImagen } from "./openaiImagenes";

export const TOKENS_SALIDA: Record<CalidadImagen, number> = { low: 664, medium: 1132, high: 1353 };
export const TOKENS_POR_REFERENCIA = 1536;
export const TOKENS_PROMPT = 220;
// Revisión por visión (gpt-5.6-sol: $4 / 1M entrada, $20 / 1M salida).
// Medido en 4 reels de muestra (30 nov): ~$0,011 por imagen revisada
// (imagen en detalle "auto" + fichas + razonamiento).
export const PRECIO_QC_POR_MILLON = { entrada: 4, salida: 20 } as const;
const QC_ENTRADA_POR_IMAGEN = 2200;
const QC_SALIDA_POR_IMAGEN = 120;
// Fracción de imágenes que se espera regenerar tras el control de calidad.
export const MARGEN_REGENERACION = 0.2;

export function costoImagenUsd(calidad: CalidadImagen, referencias: number): number {
  return (
    (TOKENS_SALIDA[calidad] * PRECIO_USD_POR_MILLON.imagenSalida +
      referencias * TOKENS_POR_REFERENCIA * PRECIO_USD_POR_MILLON.imagenEntrada +
      TOKENS_PROMPT * PRECIO_USD_POR_MILLON.textoEntrada) /
    1_000_000
  );
}

export function costoQcUsd(imagenes: number): number {
  return (imagenes * (QC_ENTRADA_POR_IMAGEN * PRECIO_QC_POR_MILLON.entrada + QC_SALIDA_POR_IMAGEN * PRECIO_QC_POR_MILLON.salida)) / 1_000_000;
}

export type EstimadoReel = { escenas: number; personajesNuevos: number; imagenes: number; costoUsd: number; porCalidad: Record<CalidadImagen, number> };

// escenas: frases que se ilustran con IA. personajesNuevos: fichas que hay
// que crear (solo el episodio 1 de una serie). Cada escena usa la ficha de
// hasta `referenciasPorEscena` personajes recurrentes.
export function estimarCostoReel(p: { escenas: number; personajesNuevos: number; referenciasPorEscena?: number; calidad: CalidadImagen }): EstimadoReel {
  const refs = p.referenciasPorEscena ?? 1;
  const calcular = (calidad: CalidadImagen) => {
    const escenas = p.escenas * costoImagenUsd(calidad, refs) * (1 + MARGEN_REGENERACION);
    const fichas = p.personajesNuevos * costoImagenUsd(calidad, 0);
    const qc = costoQcUsd(p.escenas * (1 + MARGEN_REGENERACION));
    return Math.round((escenas + fichas + qc) * 1000) / 1000;
  };
  return {
    escenas: p.escenas,
    personajesNuevos: p.personajesNuevos,
    imagenes: Math.ceil(p.escenas * (1 + MARGEN_REGENERACION)) + p.personajesNuevos,
    costoUsd: calcular(p.calidad),
    porCalidad: { low: calcular("low"), medium: calcular("medium"), high: calcular("high") },
  };
}
