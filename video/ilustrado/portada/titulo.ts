// Título o subtítulo corto de la portada (puro, sin dependencias: lo usa
// también el validador del plan). Sin "Parte k de N", sin signos sueltos,
// a lo sumo 5 palabras y 36 letras (lo que se lee en una miniatura).
export const MAX_PALABRAS_TITULO = 5;
export const MAX_CARACTERES_TITULO = 36;
export function tituloCorto(texto: string | null | undefined): string {
  const palabras = (texto ?? "")
    .replace(/^\s*parte\s+\d+\s+de\s+\d+\s*[.:-]?\s*/i, "")
    .replace(/[¿?¡!.,:;"“”()]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_PALABRAS_TITULO);
  while (palabras.length > 1 && palabras.join(" ").length > MAX_CARACTERES_TITULO) palabras.pop();
  return palabras.join(" ").slice(0, MAX_CARACTERES_TITULO);
}
