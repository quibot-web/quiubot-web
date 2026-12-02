// Kit vestido con la marca (fases A y B, 2 dic 2026; solo cuentas del reel
// ilustrado). Puro: qué guarda cada marca en "Mi kit" (rubro, lugar
// principal, colores, dónde va el logo) y lo que el plan copia ya resuelto
// (el render nunca vuelve a leer la base: el reel sale igual aunque la
// marca cambie después, como el elenco).
//
// Colores: "automático" sale de la paleta de la marca (ADN). La pared va
// en un tinte muy claro del color principal (el personaje siempre se
// recorta contra ella); toldo, uniforme y empaque en el color principal.
// Logo: el de la marca; sin logo, el nombre de la marca escrito con su
// fuente (nunca un logo inventado).
import { z } from "zod";
import type { Fondo } from "./catalogoKit";
import { aclarar, oscurecer } from "./dibujoPersonaje";

// ---------- Rubros y su lugar ----------
export const RUBROS_KIT = ["joyeria", "ropa", "pasteleria", "belleza", "general"] as const;
export type RubroKit = (typeof RUBROS_KIT)[number];
export const NOMBRE_RUBRO: Record<RubroKit, string> = { joyeria: "Joyería", ropa: "Ropa", pasteleria: "Pastelería", belleza: "Belleza y cosméticos", general: "Tienda (otro negocio)" };
export const LUGAR_DE_RUBRO: Record<RubroKit, Fondo> = { joyeria: "joyeria", ropa: "tienda_ropa", pasteleria: "pasteleria", belleza: "tienda_belleza", general: "tienda" };
// Los lugares que son "el negocio": se visten con la marca (pared, letrero,
// uniforme). La cocina, el salón, la calle ajena y el estudio, no.
export const LUGARES_DE_NEGOCIO = ["tienda", "tienda_ropa", "pasteleria", "tienda_belleza", "joyeria"] as const satisfies readonly Fondo[];
export const esLugarDeNegocio = (f: Fondo) => (LUGARES_DE_NEGOCIO as readonly string[]).includes(f);
// Lo que se puede elegir como lugar principal (el negocio de la marca).
export const LUGARES_PRINCIPALES = LUGARES_DE_NEGOCIO;

// El rubro según lo que la marca escribió de sí misma (info adicional,
// productos, sector). Es una sugerencia: el usuario la confirma en "Mi kit".
const DE_JOYERIA = /\b(joyer[ií]as?|joyas?|anillos?|aretes?|topos?|collar(es)?|cadenas? de oro|manillas?|pulseras?|esmeraldas?|diamantes?|oro\s?\d{2}\s?k|quilates?|kilates?)\b/i;
const DE_ROPA = /\b(ropa|prendas?|vestidos?|camisas?|blusas?|jeans?|pantalones?|faldas?|moda)\b/i;
const DE_PASTELERIA = /\b(tortas?|pasteles?|postres?|ponqu[eé]s?|cupcakes?|reposter[ií]a|pasteler[ií]a)\b/i;
const DE_BELLEZA = /\b(cremas?|cosm[eé]ticos?|maquillaje|labiales?|skincare|belleza|u[nñ]as|pesta[nñ]as)\b/i;
export function rubroSugerido(texto: string | null | undefined): RubroKit {
  const t = texto ?? "";
  // El más nombrado gana (una joyería puede mencionar "ropa" de pasada).
  const cuenta = (re: RegExp) => (t.match(new RegExp(re.source, "gi")) ?? []).length;
  const puntos: [RubroKit, number][] = [["joyeria", cuenta(DE_JOYERIA)], ["ropa", cuenta(DE_ROPA)], ["pasteleria", cuenta(DE_PASTELERIA)], ["belleza", cuenta(DE_BELLEZA)]];
  const [mejor, n] = puntos.reduce((a, b) => (b[1] > a[1] ? b : a));
  return n > 0 ? mejor : "general";
}

// ---------- Lo que guarda "Mi kit" (tabla kits_marca) ----------
const Hex = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/)
  .transform((s) => s.toUpperCase());
export const ELEMENTOS_COLOR = ["pared", "toldo", "uniforme", "empaque"] as const;
export type ElementoColor = (typeof ELEMENTOS_COLOR)[number];
export const NOMBRE_ELEMENTO_COLOR: Record<ElementoColor, string> = { pared: "Paredes del local", toldo: "Toldo y letrero", uniforme: "Uniforme de quien atiende", empaque: "Bolsas, cajas y estuches" };
export const SITIOS_LOGO = ["letrero", "bolsa", "empaque", "perfil"] as const;
export type SitioLogo = (typeof SITIOS_LOGO)[number];
export const NOMBRE_SITIO_LOGO: Record<SitioLogo, string> = { letrero: "Letrero del local", bolsa: "Bolsas de compra", empaque: "Cajas y estuches", perfil: "Perfil en el celular" };
const LogoEnSchema = z.object({ letrero: z.boolean().default(true), bolsa: z.boolean().default(true), empaque: z.boolean().default(true), perfil: z.boolean().default(true) }).strip();
export const KitMarcaSchema = z
  .object({
    // null: el sugerido por los datos de la marca.
    rubro: z.enum(RUBROS_KIT).nullable().default(null),
    // null: el del rubro.
    lugar_principal: z.enum(LUGARES_PRINCIPALES).nullable().default(null),
    // Cada color que falta es "automático" (de la paleta de la marca).
    colores: z.object({ pared: Hex.optional(), toldo: Hex.optional(), uniforme: Hex.optional(), empaque: Hex.optional() }).strip().default({}),
    logo_en: LogoEnSchema.default({ letrero: true, bolsa: true, empaque: true, perfil: true }),
  })
  .strip();
export type KitMarca = z.output<typeof KitMarcaSchema>;
export const KIT_VACIO: KitMarca = KitMarcaSchema.parse({});

// ---------- Lo que copia el plan (lo pone el código) ----------
export const VestidoMarcaSchema = z
  .object({
    // El nombre de la marca (sin nombre cargado: null, nunca uno inventado).
    nombre: z.string().min(1).max(40).nullable(),
    rubro: z.enum(RUBROS_KIT),
    lugar: z.enum(LUGARES_PRINCIPALES),
    colores: z.object({ pared: Hex, toldo: Hex, uniforme: Hex, empaque: Hex, acento: Hex }).strict(),
    logoUrl: z.string().url().max(600).nullable(),
    logoEn: z.object({ letrero: z.boolean(), bolsa: z.boolean(), empaque: z.boolean(), perfil: z.boolean() }).strict(),
    fuente: z.enum(["impacto", "moderna", "elegante", "amigable"]),
  })
  .strict();
export type VestidoMarca = z.output<typeof VestidoMarcaSchema>;

// ---------- Color ----------
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export function contrasteColores(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const esHex = (c: string | null | undefined): c is string => !!c && /^#[0-9a-fA-F]{6}$/.test(c);
// La pared: un tinte claro del color (el personaje se lee contra ella y el
// texto negro del subtítulo no compite). Luminancia >= 0,72.
export function tintePared(hex: string): string {
  const c = esHex(hex) ? hex : "#534AB7";
  // El mínimo aclarado que alcanza (así conserva lo más posible del color).
  let k = 0.6;
  while (k < 0.95 && lum(aclarar(c, k)) < 0.72) k += 0.05;
  return aclarar(c, k).toUpperCase();
}
// Toldo, uniforme y empaque: el color de la marca, pero que se distinga de
// la pared clara (contraste >= 3): si el principal no alcanza (una marca
// blanca o amarilla), el secundario; si tampoco, el que más se acerque, oscurecido.
function colorDeFuerza(primario: string, secundario: string, pared: string): string {
  for (const c of [primario, secundario]) if (contrasteColores(c, pared) >= 3) return c.toUpperCase();
  let c = contrasteColores(primario, pared) >= contrasteColores(secundario, pared) ? primario : secundario;
  for (let i = 0; i < 40 && contrasteColores(c, pared) < 3; i++) c = oscurecer(c, 0.06);
  return c.toUpperCase();
}
export function coloresAutomaticos(primario: string, secundario: string): VestidoMarca["colores"] {
  const p = esHex(primario) ? primario : "#534AB7";
  const s = esHex(secundario) ? secundario : aclarar(p, 0.5);
  const pared = tintePared(p);
  const fuerza = colorDeFuerza(p, s, pared);
  return { pared, toldo: fuerza, uniforme: fuerza, empaque: fuerza, acento: s.toUpperCase() };
}

// Texto sobre un color (el nombre de la marca en el letrero): blanco o
// tinta oscura, el que contraste más (>= 4,5 casi siempre; nunca menos de 3).
export function tintaSobre(fondo: string): string {
  return contrasteColores(fondo, "#FFFFFF") >= contrasteColores(fondo, "#1A1A1A") ? "#FFFFFF" : "#1A1A1A";
}

// ---------- Del kit guardado + la marca al vestido del plan ----------
export type DatosMarcaKit = {
  nombre: string | null;
  colorPrimario: string;
  colorSecundario: string;
  logoUrl: string | null;
  fuente: VestidoMarca["fuente"];
  // Lo que la marca escribió de sí misma (para sugerir el rubro).
  textoNegocio: string | null;
};
export function vestidoDeMarca(kit: KitMarca | null | undefined, m: DatosMarcaKit): VestidoMarca {
  const k = kit ?? KIT_VACIO;
  const rubro = k.rubro ?? rubroSugerido(m.textoNegocio);
  const auto = coloresAutomaticos(m.colorPrimario, m.colorSecundario);
  return {
    nombre: m.nombre?.trim() ? m.nombre.trim().slice(0, 40) : null,
    rubro,
    lugar: k.lugar_principal ?? (LUGAR_DE_RUBRO[rubro] as VestidoMarca["lugar"]),
    colores: { pared: k.colores.pared ?? auto.pared, toldo: k.colores.toldo ?? auto.toldo, uniforme: k.colores.uniforme ?? auto.uniforme, empaque: k.colores.empaque ?? auto.empaque, acento: auto.acento },
    logoUrl: m.logoUrl && /^https:\/\//.test(m.logoUrl) ? m.logoUrl : null,
    logoEn: { ...k.logo_en },
    fuente: m.fuente,
  };
}

// Firma corta del vestido (claves de las piezas: si cambia un color o el
// logo, la pieza se vuelve a dibujar; nunca se reusa la de otra marca).
export function firmaVestido(v: VestidoMarca | null | undefined): string {
  if (!v) return "";
  const t = JSON.stringify([v.colores, v.logoUrl, v.logoEn, v.nombre, v.fuente]);
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}

// ---------- El logo ya listo para dibujar (lo prepara el navegador) ----------
// url: PNG en data URI (se incrusta en el SVG de la pieza). placa: el color
// detrás del logo (claro para un logo de la marca, cuyo color no se conoce;
// el del toldo para el nombre escrito, que ya viene en su color de tinta).
export type LogoKit = { url: string; ancho: number; alto: number; placa: string };

// El logo (o el nombre) centrado en una caja, sin deformar.
export function imagenLogo(logo: LogoKit, x: number, y: number, ancho: number, alto: number): string {
  const k = Math.min(ancho / logo.ancho, alto / logo.alto);
  const w = logo.ancho * k;
  const h = logo.alto * k;
  return `<image href="${logo.url}" x="${(x + (ancho - w) / 2).toFixed(1)}" y="${(y + (alto - h) / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`;
}

// Letrero del local (sobre la puerta o en la fachada): marco del color del
// toldo, placa y el logo (o el nombre). Sin logo listo: solo la placa (el
// render lo dibuja apenas el logo está; en pruebas no hay navegador).
export function letreroMarca(v: VestidoMarca, logo: LogoKit | null, x: number, y: number, ancho: number, alto: number): string {
  const marco = v.colores.toldo;
  const placa = logo?.placa ?? marco;
  const s = [
    `<rect x="${x - 8}" y="${y + 10}" width="${ancho + 16}" height="${alto}" rx="16" fill="rgba(20,16,30,0.16)"/>`,
    `<rect x="${x}" y="${y}" width="${ancho}" height="${alto}" rx="14" fill="${marco}"/>`,
    `<rect x="${x + 10}" y="${y + 10}" width="${ancho - 20}" height="${alto - 20}" rx="9" fill="${placa}"/>`,
    `<rect x="${x + 10}" y="${y + 10}" width="${ancho - 20}" height="${alto - 20}" rx="9" fill="none" stroke="${v.colores.acento}" stroke-width="4" opacity="0.8"/>`,
  ];
  if (logo && v.logoEn.letrero) s.push(imagenLogo(logo, x + 26, y + 18, ancho - 52, alto - 36));
  return s.join("");
}
