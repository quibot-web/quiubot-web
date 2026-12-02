// ADN de marca -> tema visual del video (campo "tema" del guion, sección 4
// del plan). Se calcula aquí, en código, y NUNCA se le pide a la IA que
// invente los hex. Reusa la misma fórmula de contraste WCAG que ya existe
// en Mi marca (app/marca/page.tsx), pero el contraste ya NO se decide una
// vez al armar el tema: cada escena tiene su propio fondo (colores de
// marca, degradados, o la foto/video real del producto), así que
// colorTextoSobre() se llama en cada escena contra lo que esa escena
// pinta de fondo -- así cualquier color de marca, por claro u oscuro que
// sea, siempre queda con texto legible encima.

export type EstiloFuente = "impacto" | "moderna" | "elegante" | "amigable";

const COLOR_PRIMARIO_DEFECTO = "#534AB7";
const COLOR_SECUNDARIO_DEFECTO = "#7F77DD";
const BLANCO = "#FFFFFF";
const OSCURO = "#15120A";

function esHexValido(v: unknown): v is string {
  return typeof v === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
}

function hexARgb(hex: string): [number, number, number] {
  let limpio = hex.replace("#", "");
  if (limpio.length === 3) limpio = limpio.split("").map((c) => c + c).join("");
  const num = parseInt(limpio, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// "#RRGGBB" (o "#RGB") + opacidad -> "rgba(...)", para sombras y luces
// con transparencia (estilo Noche).
export function hexConAlfa(hex: string, alfa: number): string {
  const [r, g, b] = hexARgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alfa))})`;
}

function luminanciaRelativa(hex: string): number {
  const [r, g, b] = hexARgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Mezcla lineal entre dos colores de marca -- usado para el "arco de
// color" de contenido orgánico (FondoMarca.tsx): el fondo se inclina
// hacia el secundario a medida que avanza el bloque narrativo (gancho
// -> desarrollo -> cierre), en vez de quedar fijo primario->secundario
// toda la pieza. t=0 da hexA, t=1 da hexB.
export function mezclarColoresHex(hexA: string, hexB: string, t: number): string {
  const tClamp = Math.max(0, Math.min(1, t));
  const [rA, gA, bA] = hexARgb(hexA);
  const [rB, gB, bB] = hexARgb(hexB);
  const mezclar = (a: number, b: number) => Math.round(a + (b - a) * tClamp);
  const aHex2 = (n: number) => n.toString(16).padStart(2, "0");
  return `#${aHex2(mezclar(rA, rB))}${aHex2(mezclar(gA, gB))}${aHex2(mezclar(bA, bB))}`;
}

// "Ninguna escena queda quieta más de 1.5s... la de marca y la del cta
// tienen animación continua" (revisión de calidad, contenido orgánico):
// respiración lenta y sutil (3% de escala, ida y vuelta cada ~2.4s) --
// nunca tan rápido que se sienta nervioso. Compartida entre Cta.tsx y
// RevelacionMarca.tsx (las dos escenas que el pedido nombra), sin
// useCurrentFrame/useVideoConfig propios -- recibe frame/fps para que
// cada caller decida si la usa (solo en uso "organico").
export function respiracion(frame: number, fps: number): number {
  return 1 + Math.sin((frame / fps / 2.4) * Math.PI * 2) * 0.03;
}

export function contrasteHex(hex1: string, hex2: string): number {
  const l1 = luminanciaRelativa(hex1);
  const l2 = luminanciaRelativa(hex2);
  const [claro, oscuro] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (claro + 0.05) / (oscuro + 0.05);
}

// Dado cualquier color de fondo, devuelve blanco o un oscuro casi negro
// -- el que de mejor contraste contra ESE fondo. Se llama por escena,
// nunca una sola vez para todo el video.
export function colorTextoSobre(fondoHex: string): string {
  return contrasteHex(BLANCO, fondoHex) >= contrasteHex(OSCURO, fondoHex) ? BLANCO : OSCURO;
}

// Para acentos que SÍ tienen que distinguirse del fondo (el recuadro de
// palabra_clave, el círculo numerado) -- no basta con "legible", tiene
// que notarse. Prueba cada candidato (normalmente color_secundario,
// a veces color_primario) y se queda con el de mejor contraste contra
// el fondo real de la escena; si ninguno gana al respaldo blanco/negro,
// usa ese respaldo. Así una paleta beige-sobre-beige nunca queda invisible.
export function colorMasContraste(candidatos: string[], fondoHex: string, respaldo: string): string {
  let mejor = respaldo;
  let mejorRatio = contrasteHex(respaldo, fondoHex);
  for (const c of candidatos) {
    const ratio = contrasteHex(c, fondoHex);
    if (ratio > mejorRatio) {
      mejor = c;
      mejorRatio = ratio;
    }
  }
  return mejor;
}

// 4.5:1 -- el umbral real de WCAG para texto normal (distinto del
// umbral más relajado que usa app/marca/page.tsx para un adorno
// decorativo, no texto real). Regla pedida explícitamente para la
// biblioteca de visuales (Fase O1/Fase B, pivote de contenido orgánico,
// 15 nov 2026): "el texto de color siempre va sobre un recuadro sólido
// o con contraste verificado (4.5:1 o más) con lo que tenga detrás" --
// caso real que lo motivó: un titular en color de alerta/éxito puesto
// directo sobre el degradado de marca (morado/azul) quedaba con poco
// contraste en varios tramos del degradado. Cualquier componente nuevo
// que pinte texto de color sobre algo que no sea un fondo sólido
// conocido debe llamar esto antes de confiar en la combinación.
export function contrasteSuficiente(colorTexto: string, colorFondo: string, minimo: number = 4.5): boolean {
  return contrasteHex(colorTexto, colorFondo) >= minimo;
}

// rasgos_cortos.tipografia (y tipografia.estilo como respaldo) son texto
// libre que ya genera n8n para mostrarlo en pantalla ("moderna y limpia",
// "elegante y clasica") -- no es un enum, así que se clasifica por
// palabras clave con "moderna" como respaldo si nada coincide.
function clasificarEstiloFuente(textoLibre: string): EstiloFuente {
  // Sin tildes: "clásica" también es clásica (la tilde dejaba esas marcas en "moderna").
  const t = textoLibre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/impact|bold|fuerte|atrevid|urban|robust/.test(t)) return "impacto";
  if (/elegante|clasic|sofistic|lujos|refinad/.test(t)) return "elegante";
  if (/amigable|cercan|calid[oa]|juguet|redonde/.test(t)) return "amigable";
  return "moderna";
}

export interface AdnMarcaParaTema {
  paleta_color?: {
    color_primario_hex?: string | null;
    color_secundario_hex?: string | null;
  } | null;
  rasgos_cortos?: { tipografia?: string | null } | null;
  tipografia?: { estilo?: string | null } | null;
  logo_url?: string | null;
  nombre_marca?: string | null;
}

export interface TemaGuion {
  color_primario: string;
  color_secundario: string;
  fuente: EstiloFuente;
  logo_url: string | null;
  // Respaldo para el cta "suave" cuando no hay logo -- sin esto no
  // queda nada que mostrar en esa escena.
  nombre_marca: string | null;
  // Fase B v2.0, ronda H: @usuario real de Instagram, resuelto por
  // quien llama (obtenerSaludInstagram(), nunca por este archivo --
  // no tiene nada que ver con el ADN de marca). Opcional (fixtures
  // existentes no lo traen) y null si no está conectado; el CTA cae a
  // "Seguir" genérico en ambos casos.
  instagramUsuario?: string | null;
}

export function construirTemaDesdeAdn(adn: AdnMarcaParaTema | null | undefined, instagramUsuario: string | null = null): TemaGuion {
  const paleta = adn?.paleta_color || {};
  const primario = esHexValido(paleta.color_primario_hex) ? paleta.color_primario_hex : COLOR_PRIMARIO_DEFECTO;
  const secundario = esHexValido(paleta.color_secundario_hex) ? paleta.color_secundario_hex : COLOR_SECUNDARIO_DEFECTO;
  const textoTipografia = adn?.rasgos_cortos?.tipografia || adn?.tipografia?.estilo || "";

  return {
    color_primario: primario,
    color_secundario: secundario,
    fuente: clasificarEstiloFuente(textoTipografia),
    logo_url: adn?.logo_url ?? null,
    nombre_marca: adn?.nombre_marca ?? null,
    instagramUsuario,
  };
}

// Tono fijo para el bloque "problema" (sección 3 del plan) -- el único
// que NO usa los colores de marca a propósito, para que el contraste
// visual entre "problema" (alerta) y "solución" (marca) se sienta.
export const COLOR_ALERTA_PRIMARIO = "#E8460B";
export const COLOR_ALERTA_SECUNDARIO = "#6E1600";
