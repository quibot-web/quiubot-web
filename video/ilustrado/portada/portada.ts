// Portada automática del reel ilustrado (2 dic 2026). Puro: decide
// colores, textos, cajas y el dibujo del personaje; el lienzo
// (dibujarPortada.ts) solo pinta lo que dice este diseño.
//
// 1080 x 1920 (9:16, la portada de la pestaña Reels). La cuadrícula del
// perfil muestra el centro en 3:4 (1080 x 1440: y 240..1680): nombre,
// número, subtítulo, cara del personaje y objeto van siempre dentro.
//
// Serie: todas las partes comparten fondo (el color se fija en la parte 1),
// tipografía y posiciones; solo cambian el número, el subtítulo de
// intriga, la cara (emoción del episodio) y el objeto clave.
import { svgRetrato, aclarar, oscurecer, type AspectoPersonaje } from "../kit/dibujoPersonaje";
import { COLORES_ROPA, DE_MANO, type Expresion, type TipoObjeto } from "../kit/catalogoKit";
import { TIPO_PARA_USUARIO, ID_PROTA } from "../kit/elenco";
import { svgDeObjeto } from "../kit/piezas";
import { caminantesDePlan, crearRegistro } from "../motor/registro";
import type { PlanIlustrado } from "../motor/plan";
import { normalizarEmocion, type Emocion } from "../efectos/emociones";
import { tituloCorto } from "./titulo";

export const ANCHO_PORTADA = 1080;
export const ALTO_PORTADA = 1920;
// Zona que se ve en la cuadrícula del perfil (centro 3:4) y margen interno.
export const ZONA_CUADRICULA = { x: 0, y: 240, ancho: 1080, alto: 1440 } as const;
export const MARGEN = 70;
export const CONTRASTE_MINIMO = 4.5;

// ---------- Color ----------
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export function contraste(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const esHex = (c: string | null | undefined): c is string => !!c && /^#[0-9a-fA-F]{6}$/.test(c);
// Aire sobre el mínimo (4,5): el JPEG y las pantallas lo comen un poco.
const AIRE = 0.5;
// El halo detrás del personaje (un poco más claro que el fondo).
const colorHalo = (fondo: string) => aclarar(fondo, 0.14);
export const BLANCO = "#FFFFFF";
export const TINTA = "#14161C";
// Paleta de la portada para un color de fondo cualquiera (de serie, de la
// marca o elegido): el texto se ajusta al fondo (blanco si se lee con aire,
// si no tinta oscura) y el fondo solo se toca lo mínimo si ninguno de los
// dos alcanza (tonos medios), así la elección se respeta.
export type PaletaPortada = { fondo: string; texto: string; acento: string; franja: string; halo: string };
export function paletaPortada(hex: string): PaletaPortada {
  let fondo = esHex(hex) ? hex.toUpperCase() : "#534AB7";
  const claro = contraste(fondo, BLANCO) < CONTRASTE_MINIMO + AIRE && contraste(fondo, TINTA) > contraste(fondo, BLANCO);
  const texto = claro ? TINTA : BLANCO;
  const ajustar = (c: string) => (claro ? aclarar(c, 0.05) : oscurecer(c, 0.05));
  // (El halo no lleva texto encima: no cuenta para el contraste.)
  for (let i = 0; i < 60 && contraste(fondo, texto) < CONTRASTE_MINIMO + AIRE; i++) fondo = ajustar(fondo);
  // Franja del subtítulo: se separa del fondo hacia el lado que más contrasta con el texto.
  let franja = claro ? aclarar(fondo, 0.45) : oscurecer(fondo, 0.32);
  // Fondo casi blanco o casi negro: hacia el otro lado, sin perder el contraste del texto.
  if (contraste(franja, fondo) < 1.15) franja = claro ? oscurecer(fondo, 0.12) : aclarar(fondo, 0.18);
  // Halo: más claro que el fondo; si el fondo ya es casi blanco, un poco más oscuro.
  const halo = contraste(colorHalo(fondo), fondo) < 1.06 ? oscurecer(fondo, 0.06) : colorHalo(fondo);
  return { fondo, texto, acento: acentoSobre(fondo, texto), franja, halo };
}
// Compatibilidad: el fondo ya ajustado.
export const fondoLegible = (hex: string) => paletaPortada(hex).fondo;
// Texto de acento (el "PARTE"): sobre fondo oscuro, amarillo si contrasta
// con aire (si no, blanco); sobre fondo claro, el mismo tono bien oscuro.
export function acentoSobre(fondo: string, texto: string = BLANCO): string {
  const opciones = texto === BLANCO ? ["#FFD84D", "#FFE27A", "#FFEDA8"] : [0.62, 0.7, 0.78].map((k) => oscurecer(fondo, k));
  return opciones.find((c) => contraste(fondo, c) >= CONTRASTE_MINIMO + 0.3) ?? texto;
}

// Tono (0-360) de un color; los grises no tienen tono (null).
export function tono(hex: string): number | null {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 0.12) return null;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
export function distanciaTono(a: string, b: string): number {
  const [x, y] = [tono(a), tono(b)];
  if (x === null || y === null) return x === y ? 0 : 180;
  const d = Math.abs(x - y);
  return Math.min(d, 360 - d);
}

// Colores de serie: profundos y bien distintos entre sí (en la cuadrícula,
// cada serie se reconoce por su color).
export const COLORES_SERIE = ["#6B2FA0", "#0F6E7A", "#B0303F", "#2C6E49", "#A8461B", "#2A3F96", "#8E2766", "#3D4B5C"] as const;
// Se aleja (en tono) del color de la marca (el de los reels sueltos) y de
// la ropa del protagonista: la serie no se confunde con los sueltos y el
// personaje no se pierde contra el fondo. Se calcula con la parte 1.
export const DISTANCIA_MINIMA_TONO = 40;
export function colorDeSerie(nombre: string, evitar: string[] = []): string {
  let h = 2166136261;
  for (const ch of nombre.toLowerCase().trim()) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  for (let k = 0; k < COLORES_SERIE.length; k++) {
    const c = COLORES_SERIE[(h + k) % COLORES_SERIE.length];
    if (evitar.filter(esHex).every((e) => distanciaTono(c, e) >= DISTANCIA_MINIMA_TONO)) return c;
  }
  return COLORES_SERIE[h % COLORES_SERIE.length];
}

// ---------- Color elegido en la revisión ----------
// "Automático" (null): el de hoy (serie: el calculado; suelto: la marca).
// Si no, uno de los 8 de serie o "marca" (el color de la marca del usuario,
// se lee al dibujar: si la marca cambia, la portada lo sigue).
export const ELECCION_MARCA = "marca";
export type ColorSerie = (typeof COLORES_SERIE)[number];
export type EleccionColor = ColorSerie | typeof ELECCION_MARCA;
export const NOMBRES_COLOR_SERIE: Record<ColorSerie, string> = { "#6B2FA0": "Morado", "#0F6E7A": "Petróleo", "#B0303F": "Rojo vino", "#2C6E49": "Verde", "#A8461B": "Ladrillo", "#2A3F96": "Azul", "#8E2766": "Fucsia", "#3D4B5C": "Pizarra" };
// Lo guardado o enviado -> una elección válida (null = automático).
export function eleccionColor(v: unknown): EleccionColor | null {
  if (typeof v !== "string") return null;
  if (v === ELECCION_MARCA) return ELECCION_MARCA;
  const c = v.toUpperCase();
  return (COLORES_SERIE as readonly string[]).includes(c) ? (c as ColorSerie) : null;
}
// El color de fondo de una elección; null = automático (lo resuelve quien llama).
export function colorDeEleccion(e: EleccionColor | null | undefined, colorMarca: string): string | null {
  if (!e) return null;
  return e === ELECCION_MARCA ? (esHex(colorMarca) ? colorMarca : "#534AB7") : e;
}
// Aviso suave: el fondo tiene el mismo tono que la ropa del personaje y
// poco contraste con ella (la silueta se pierde). No bloquea la elección.
export function seConfundeConRopa(fondo: string, aspecto: AspectoPersonaje): boolean {
  return [COLORES_ROPA[aspecto.ropa], COLORES_ROPA[aspecto.ropa2]].some((r) => !!r && distanciaTono(fondo, r) < DISTANCIA_MINIMA_TONO && contraste(fondo, r) < 3);
}

// ---------- Textos ----------
export { tituloCorto, MAX_PALABRAS_TITULO, MAX_CARACTERES_TITULO } from "./titulo";

// ---------- Emoción del episodio -> cara ----------
export const CARA_DE_EMOCION: Record<Emocion, Expresion> = { golpe: "sorprendido", tension: "atento", angustia: "triste", tristeza: "triste", alivio: "feliz", alegria: "feliz", neutra: "normal" };
// La emoción principal: la que más dura (sin contar "neutra"); empate -> la primera.
export function emocionPrincipal(frases: { emocion?: string; duracion_s?: number }[]): Emocion {
  const peso = new Map<Emocion, number>();
  for (const f of frases) {
    const e = normalizarEmocion(f.emocion);
    if (e !== "neutra") peso.set(e, (peso.get(e) ?? 0) + (f.duracion_s ?? 1));
  }
  let mejor: Emocion = "neutra";
  for (const [e, p] of peso) if (mejor === "neutra" || p > peso.get(mejor)!) mejor = e;
  return mejor;
}

// ---------- Personajes del episodio ----------
export type PersonajePortada = { id: string; etiqueta: string; aspecto: AspectoPersonaje };
// Los personajes que la IA puso en el reel (sin los extras de ambiente), con
// el aspecto exacto con que se dibujan (misma semilla que el reel). El
// protagonista primero.
export function personajesDelPlan(plan: PlanIlustrado, semilla: string): PersonajePortada[] {
  const registro = crearRegistro(plan.composiciones ?? [], semilla, { variedad: plan.variedad, caminantes: caminantesDePlan(plan), ambiente: false, marca: plan.marca });
  const nombres = new Map<string, string>();
  if (plan.elenco) {
    nombres.set(ID_PROTA, plan.elenco.prota.nombre);
    plan.elenco.secundarios?.forEach((f, i) => nombres.set(`sec${i + 1}`, f.nombre));
  }
  const vistos = new Map<string, PersonajePortada>();
  for (const c of plan.composiciones ?? []) {
    const cu = registro.composicion(c.id);
    for (const u of cu?.personajes ?? []) {
      if (vistos.has(u.per.id)) continue;
      const tipo = TIPO_PARA_USUARIO[u.aspecto.tipo];
      const nombre = nombres.get(u.per.id);
      vistos.set(u.per.id, { id: u.per.id, etiqueta: nombre && nombre !== "Protagonista" ? `${nombre} (${tipo})` : u.per.id === ID_PROTA ? `Protagonista (${tipo})` : tipo, aspecto: u.aspecto });
    }
  }
  const lista = [...vistos.values()];
  return [...lista.filter((p) => p.id === ID_PROTA), ...lista.filter((p) => p.id !== ID_PROTA)];
}

// ---------- Objeto clave del episodio ----------
// Lo que se puede poner en la portada: lo que cabe en la mano (sin el
// dibujo infantil, que depende de su motivo).
export const OBJETOS_PORTADA = DE_MANO.filter((t): t is Exclude<(typeof DE_MANO)[number], "dibujo"> => t !== "dibujo");
export type ObjetoPortada = (typeof OBJETOS_PORTADA)[number];
const esObjetoPortada = (t: string): t is ObjetoPortada => (OBJETOS_PORTADA as readonly string[]).includes(t);
// Cómo se nombra cada objeto en la narración.
const NOMBRES_OBJETO: Record<ObjetoPortada, RegExp> = {
  dulces: /\b(dulces|golosinas|caramelos?)\b/gi,
  torta: /\b(tortas?|pasteles?)\b/gi,
  helado: /\bhelados?\b/gi,
  caja: /\b(cajas?|pedidos?|paquetes?|encargos?)\b/gi,
  bolsa: /\b(bolsas?|compras?)\b/gi,
  celular: /\b(celular(es)?|tel[eé]fonos?|whatsapp|mensajes?)\b/gi,
  postre: /\b(postres?|cupcakes?|ponqu[eé]s?)\b/gi,
  crema: /\bcremas?\b/gi,
  labial: /\blabial(es)?\b/gi,
  billetes: /\b(billetes?|plata|dinero|ahorros?|efectivo|sueldo)\b/gi,
  monedas: /\b(monedas?|sencillo)\b/gi,
  billetera: /\b(billeteras?|carteras?)\b/gi,
  anillo: /\b(anillos?|argollas?|sortijas?)\b/gi,
  collar: /\b(collar(es)?|cadenas?)\b/gi,
  pulsera: /\b(pulseras?|manillas?|brazaletes?)\b/gi,
  piedra_preciosa: /\b(esmeraldas?|diamantes?|piedras? preciosas?|gemas?)\b/gi,
  estuche: /\b(estuches?|cajitas? de (la )?joya)\b(?! vac[ií]o)/gi,
  estuche_vacio: /\b(estuches?|cajitas?) vac[ií]os?\b/gi,
  certificado: /\b(certificados?)\b/gi,
};
// El objeto más nombrado en la narración; a igual cantidad, el que más
// acciones tiene en el plan (el de la acción principal). Sin menciones ni
// acciones de un objeto de mano: ninguno.
export function objetoClave(plan: PlanIlustrado, narracion: string): ObjetoPortada | null {
  const tipoDeId = new Map<string, TipoObjeto>();
  for (const c of plan.composiciones ?? []) for (const o of c.objetos) tipoDeId.set(o.id, o.tipo);
  const puntos = new Map<ObjetoPortada, { menciones: number; acciones: number; presente: number }>();
  const de = (t: ObjetoPortada) => {
    if (!puntos.has(t)) puntos.set(t, { menciones: 0, acciones: 0, presente: 0 });
    return puntos.get(t)!;
  };
  for (const t of tipoDeId.values()) if (esObjetoPortada(t)) de(t).presente = 1;
  for (const f of plan.frases)
    for (const a of f.acciones) {
      const t = tipoDeId.get(a.accion.split(".")[0]) ?? (a.objetivo ? tipoDeId.get(a.objetivo) : undefined);
      if (t && esObjetoPortada(t)) de(t).acciones++;
    }
  for (const t of OBJETOS_PORTADA) {
    const n = narracion.match(NOMBRES_OBJETO[t])?.length ?? 0;
    if (n > 0) de(t).menciones += n;
  }
  let mejor: ObjetoPortada | null = null;
  let mejorPuntos = [0, 0, 0];
  for (const [t, p] of puntos) {
    const v = [p.menciones, p.acciones, p.presente];
    if (v[0] + v[1] === 0) continue;
    const gana = v[0] !== mejorPuntos[0] ? v[0] > mejorPuntos[0] : v[1] !== mejorPuntos[1] ? v[1] > mejorPuntos[1] : v[2] > mejorPuntos[2];
    if (!mejor || gana) {
      mejor = t;
      mejorPuntos = v;
    }
  }
  return mejor;
}

// ---------- Datos -> diseño ----------
export type DatosPortada = {
  // Serie: nombre (fijado en la parte 1), su color y el número de esta parte.
  serie: { nombre: string; color: string; parte: number } | null;
  // Reel suelto: el gancho corto. Serie: no se usa (va el nombre de la serie).
  titulo: string;
  // Intriga de este capítulo (solo series).
  subtitulo: string | null;
  colorMarca: string;
  // Reel suelto: el fondo elegido en la revisión (null = la marca).
  color?: string | null;
  aspecto: AspectoPersonaje;
  emocion: Emocion;
  objeto: ObjetoPortada | null;
};

export type Caja = { x: number; y: number; ancho: number; alto: number };
// sobre: el color que queda detrás del texto (para el contraste).
export type TextoPortada = { rol: "nombre" | "parte" | "numero" | "subtitulo" | "titulo"; texto: string; caja: Caja; familia: "Poppins" | "Bebas Neue"; peso: number; tamanoMax: number; tamanoMin: number; lineasMax: number; color: string; sobre: string; espaciado?: number; sombra?: boolean };
export type DisenoPortada = {
  fondo: string;
  halo: { cx: number; cy: number; r: number; color: string };
  // Franja detrás del subtítulo (contraste propio, aunque toque el halo).
  franja: (Caja & { color: string }) | null;
  textos: TextoPortada[];
  personaje: { svg: string; caja: Caja };
  objeto: { svg: string; caja: Caja } | null;
  // El fondo tiene el tono de la ropa del personaje (aviso suave en la revisión).
  avisoRopa: boolean;
};

// Personaje: retrato del kit (cabeza y pecho) con la cara de la emoción,
// de borde a borde abajo: la cara queda dentro de la zona del perfil y el
// pecho sale por abajo.
const LADO_PERSONAJE = 800;
export const CAJA_PERSONAJE: Caja = { x: (ANCHO_PORTADA - LADO_PERSONAJE) / 2, y: ALTO_PORTADA - LADO_PERSONAJE + 20, ancho: LADO_PERSONAJE, alto: LADO_PERSONAJE };
const LADO_OBJETO = 270;

function objetoEn(objeto: ObjetoPortada | null): DisenoPortada["objeto"] {
  if (!objeto) return null;
  const p = svgDeObjeto(objeto);
  if (!p) return null;
  const k = LADO_OBJETO / Math.max(p.ancho, p.alto);
  // Abajo a la derecha, dentro de la zona del perfil, sin tapar la cara.
  return { svg: p.svg, caja: { x: ANCHO_PORTADA - MARGEN - p.ancho * k, y: ZONA_CUADRICULA.y + ZONA_CUADRICULA.alto - 50 - p.alto * k, ancho: p.ancho * k, alto: p.alto * k } };
}

export function disenoPortada(d: DatosPortada): DisenoPortada {
  const pal = paletaPortada(d.serie ? d.serie.color : d.color || d.colorMarca);
  const { fondo, texto } = pal;
  // La sombra solo ayuda bajo texto blanco (bajo tinta oscura ensucia).
  const sombra = texto === BLANCO;
  const personaje = { svg: svgRetrato(d.aspecto, CARA_DE_EMOCION[d.emocion]), caja: CAJA_PERSONAJE };
  const halo = { cx: ANCHO_PORTADA / 2, cy: CAJA_PERSONAJE.y + LADO_PERSONAJE * 0.45, r: 460, color: pal.halo };
  const ancho = ANCHO_PORTADA - 2 * MARGEN;
  const arriba = ZONA_CUADRICULA.y + 60;
  const base = { fondo, halo, personaje, objeto: objetoEn(d.objeto), avisoRopa: seConfundeConRopa(fondo, d.aspecto) };
  if (d.serie) {
    const subtitulo = d.subtitulo ? tituloCorto(d.subtitulo) : "";
    const franja = subtitulo ? { x: MARGEN - 10, y: arriba + 690, ancho: ancho + 20, alto: 170, color: pal.franja } : null;
    return {
      ...base,
      franja,
      textos: [
        { rol: "nombre", texto: tituloCorto(d.serie.nombre), caja: { x: MARGEN, y: arriba, ancho, alto: 200 }, familia: "Poppins", peso: 800, tamanoMax: 96, tamanoMin: 64, lineasMax: 2, color: texto, sobre: fondo },
        { rol: "parte", texto: "PARTE", caja: { x: MARGEN, y: arriba + 205, ancho, alto: 110 }, familia: "Bebas Neue", peso: 400, tamanoMax: 124, tamanoMin: 90, lineasMax: 1, color: pal.acento, sobre: fondo, espaciado: 0.12 },
        { rol: "numero", texto: String(d.serie.parte), caja: { x: MARGEN, y: arriba + 300, ancho, alto: 385 }, familia: "Bebas Neue", peso: 400, tamanoMax: 470, tamanoMin: 300, lineasMax: 1, color: texto, sobre: fondo, sombra },
        ...(franja ? [{ rol: "subtitulo" as const, texto: subtitulo, caja: { x: franja.x + 30, y: franja.y + 14, ancho: franja.ancho - 60, alto: franja.alto - 28 }, familia: "Poppins" as const, peso: 800, tamanoMax: 76, tamanoMin: 56, lineasMax: 2, color: texto, sobre: franja.color }] : []),
      ],
    };
  }
  return {
    ...base,
    franja: null,
    textos: [{ rol: "titulo", texto: tituloCorto(d.titulo), caja: { x: MARGEN, y: arriba + 20, ancho, alto: 640 }, familia: "Poppins", peso: 900, tamanoMax: 170, tamanoMin: 96, lineasMax: 4, color: texto, sobre: fondo, sombra }],
  };
}

// ---------- Del guion a los datos ----------
export type EntradaPortada = {
  plan: PlanIlustrado;
  semilla: string;
  // Narración de cada frase y cuánto dura (para la emoción principal).
  frases: { id: string; narracion: string; duracion_s: number }[];
  colorMarca: string;
  // Reel suelto: el color elegido (null = automático, la marca).
  color?: EleccionColor | null;
  // Serie (nombre y color ya resueltos desde la parte 1).
  serie: { nombre: string; color: string; parte: number } | null;
  titulo: string | null;
  subtitulo: string | null;
  personajeId: string | null;
};
export function datosPortada(e: EntradaPortada): DatosPortada | null {
  const personajes = personajesDelPlan(e.plan, e.semilla);
  const elegido = personajes.find((p) => p.id === e.personajeId) ?? personajes[0];
  if (!elegido) return null;
  const emocionDe = new Map(e.plan.frases.map((f) => [f.escena_id, f.emocion]));
  return {
    serie: e.serie,
    titulo: tituloCorto(e.titulo || e.plan.portada?.titulo || e.frases[0]?.narracion) || "Mira esto",
    subtitulo: e.serie ? tituloCorto(e.subtitulo || e.plan.portada?.subtitulo) || null : null,
    colorMarca: e.colorMarca,
    color: e.serie ? null : colorDeEleccion(e.color, e.colorMarca),
    aspecto: elegido.aspecto,
    emocion: emocionPrincipal(e.frases.map((f) => ({ emocion: emocionDe.get(f.id), duracion_s: f.duracion_s }))),
    objeto: objetoClave(e.plan, e.frases.map((f) => f.narracion).join(" ")),
  };
}

// Color de una serie (con la parte 1): el elegido en la parte 1 o, en
// automático, uno lejos de la marca y de la ropa del protagonista.
export function colorDeSerieDePlan(nombre: string, colorMarca: string, plan: PlanIlustrado | null | undefined, semilla: string, eleccion: EleccionColor | null = null): string {
  const elegido = colorDeEleccion(eleccion, colorMarca);
  if (elegido) return elegido;
  const prota = plan ? personajesDelPlan(plan, semilla)[0] : undefined;
  const ropa = prota ? [COLORES_ROPA[prota.aspecto.ropa], COLORES_ROPA[prota.aspecto.ropa2]] : [];
  return colorDeSerie(nombre, [colorMarca, ...ropa]);
}

// Semilla del reel (la misma que usa ReelIlustrado): el aspecto de los
// personajes sin elenco depende de ella.
export const semillaDePalabras = (palabrasPorEscena: { palabras: unknown[] }[]) => JSON.stringify(palabrasPorEscena.map((p) => p.palabras.length));
