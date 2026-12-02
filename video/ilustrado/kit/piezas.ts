// Qué imágenes necesita cada composición del kit (puro) y cómo se
// convierten a PNG una sola vez al precargar (en el navegador). El render
// solo dibuja <img> con transformaciones: barato y sin serializar SVG por
// cuadro (meta <= 5 s de render por segundo de video).
import { svgAnillo, svgCollar, svgPiedraPreciosa, svgPulsera } from "./dibujoJoyas";
import { svgBusto, svgCertificado, svgEstuche, svgVitrinaJoyas } from "./dibujoJoyeria";
import type { LogoKit, VestidoMarca } from "./vestidoMarca";
import { EXPRESIONES, MOTIVOS_DIBUJO, type MotivoDibujo, type TipoObjeto } from "./catalogoKit";
import { svgBolsa, svgCaja, svgCarro, svgCelular, svgFondo, svgHelado, svgHojaPuerta, svgMesa, svgMesaRopa, svgPerchero, svgMostrador, svgMoto, svgTorta, svgVitrina } from "./dibujoLugares";
import { svgAntebrazo, svgBrazo, svgCabeza, svgCuerpo, svgPeloAtras, svgPierna, svgRasgos, type AspectoPersonaje, type Cara, type Ojos, type ParteSvg } from "./dibujoPersonaje";
import { svgCartelera, svgDibujo, svgDulces, svgPupitre, svgSalon, svgSilla } from "./dibujoObjetos";
import type { ComposicionUbicada } from "./composicion";
import {
  aNoche,
  svgAroDeLuz,
  svgAroDeLuzEncendido,
  svgBilletera,
  svgBilletes,
  svgCajaRegistradora,
  svgCajonRegistradora,
  svgCaneca,
  svgCorazonFlotante,
  svgCrema,
  svgHorno,
  svgHornoLuz,
  svgLabial,
  svgMonedaSuelta,
  svgMonedas,
  svgPostre,
  svgSeguidorFlotante,
  svgTapaCaneca,
  svgTocador,
  svgTocadorEncendido,
  svgTripode,
  svgVitrinaPostres,
} from "./dibujoTanda3";
import type { FormaMano } from "./poses";

export const claveAspecto = (a: AspectoPersonaje) => [a.tipo, a.piel, a.pelo, a.peinado, a.ropa, a.ropa2, a.accesorio, ...(a.ropaHex ? [a.ropaHex] : [])].join("-");
export const esNoche = (cu: ComposicionUbicada) => cu.c.luz === "noche";
export const clave = {
  fondo: (cu: ComposicionUbicada) => `fondo:${cu.c.fondo}:${cu.pared}${esNoche(cu) ? ":noche" : ""}`,
  hojaPuerta: (cu: ComposicionUbicada) => `puerta:${cu.c.fondo}${esNoche(cu) ? ":noche" : ""}`,
  // Variantes y partes sueltas de los objetos de la tanda 3 (encendido,
  // cajón abierto, tapa, lo que flota).
  extra: (nombre: string) => `extra:${nombre}`,
  cuerpo: (a: AspectoPersonaje) => `cuerpo:${claveAspecto(a)}`,
  // Quien camina: el cuerpo sin piernas y cada pierna aparte (la de atrás, más oscura).
  cuerpoCamina: (a: AspectoPersonaje) => `cuerpocamina:${claveAspecto(a)}`,
  pierna: (a: AspectoPersonaje, oscura: boolean) => `pierna:${claveAspecto(a)}:${oscura ? "atras" : "adelante"}`,
  peloAtras: (a: AspectoPersonaje) => `peloatras:${claveAspecto(a)}`,
  cabeza: (a: AspectoPersonaje) => `cabeza:${claveAspecto(a)}`,
  rasgos: (a: AspectoPersonaje, e: Cara, ojos: Ojos) => `rasgos:${claveAspecto(a)}:${e}:${ojos}`,
  brazo: (a: AspectoPersonaje) => `brazo:${claveAspecto(a)}`,
  antebrazo: (a: AspectoPersonaje, m: FormaMano) => `antebrazo:${claveAspecto(a)}:${m}`,
  cartelera: () => "cartelera",
  // Cualquier objeto por su tipo (dulces y pupitre conservan su clave).
  objeto: (t: TipoObjeto) => t as string,
  dibujo: (m: MotivoDibujo) => `dibujo:${m}`,
  dulces: () => "dulces",
  pupitre: () => "pupitre",
  silla: () => "silla",
};

// escala: a cuánto se rasteriza (la capa de noche, todo degradé, va chica).
export type Pieza = { clave: string; parte: ParteSvg; escala?: number };

const SVG_OBJETO: Partial<Record<TipoObjeto, () => ParteSvg>> = {
  dulces: svgDulces,
  torta: svgTorta,
  helado: svgHelado,
  caja: () => svgCaja(),
  bolsa: () => svgBolsa(),
  celular: svgCelular,
  moto: svgMoto,
  carro: svgCarro,
  mostrador: svgMostrador,
  vitrina: svgVitrina,
  perchero: svgPerchero,
  mesa_ropa: svgMesaRopa,
  vitrina_postres: svgVitrinaPostres,
  horno: svgHorno,
  postre: svgPostre,
  crema: svgCrema,
  labial: svgLabial,
  tocador: svgTocador,
  aro_de_luz: svgAroDeLuz,
  tripode: svgTripode,
  billetes: svgBilletes,
  monedas: svgMonedas,
  billetera: svgBilletera,
  caja_registradora: svgCajaRegistradora,
  caneca: svgCaneca,
  anillo: svgAnillo,
  collar: svgCollar,
  pulsera: svgPulsera,
  piedra_preciosa: svgPiedraPreciosa,
  vitrina_joyas: svgVitrinaJoyas,
  busto: svgBusto,
  estuche: () => svgEstuche(),
  estuche_vacio: () => svgEstuche(null, null, true),
  certificado: svgCertificado,
};
// Los que se visten con la marca (su color de empaque y su logo).
const SVG_OBJETO_MARCA: Partial<Record<TipoObjeto, (v: VestidoMarca, logo: LogoKit | null) => ParteSvg>> = {
  bolsa: (v, l) => svgBolsa(v, l),
  caja: (v, l) => svgCaja(v, l),
  estuche: (v, l) => svgEstuche(v, l),
  estuche_vacio: (v, l) => svgEstuche(v, l, true),
};
// El dibujo de un objeto suelto (la portada lo usa como objeto clave).
export function svgDeObjeto(tipo: TipoObjeto): ParteSvg | null {
  return SVG_OBJETO[tipo]?.() ?? null;
}
// Lo que cada objeto necesita además de su dibujo.
const EXTRAS_OBJETO: Partial<Record<TipoObjeto, Record<string, () => ParteSvg>>> = {
  horno: { horno_luz: svgHornoLuz },
  tocador: { tocador_encendido: svgTocadorEncendido },
  aro_de_luz: { aro_encendido: svgAroDeLuzEncendido },
  tripode: { corazon: svgCorazonFlotante, seguidor: svgSeguidorFlotante },
  monedas: { moneda: svgMonedaSuelta },
  caja_registradora: { cajon: svgCajonRegistradora },
  caneca: { tapa_caneca: svgTapaCaneca },
};

// Motivos de la cartelera: los 11 primeros que NO usa un dibujo suelto de
// la composición (el dibujo elegido no aparece repetido en la cartelera).
export function motivosCartelera(cu: ComposicionUbicada): MotivoDibujo[] {
  const usados = new Set(cu.objetos.filter((o) => o.obj.tipo === "dibujo").map((o) => motivoDe(cu, o.obj.id)));
  return MOTIVOS_DIBUJO.filter((m) => !usados.has(m)).slice(0, 11);
}
export function motivoDe(cu: ComposicionUbicada, id: string): MotivoDibujo {
  const o = cu.objetos.find((x) => x.obj.id === id);
  if (o?.obj.motivo) return o.obj.motivo;
  // Sin motivo: uno fijo por id (variado pero estable).
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return MOTIVOS_DIBUJO[h % MOTIVOS_DIBUJO.length];
}

// logo: el de la marca ya listo (lo prepara el navegador); sin él, el kit
// vestido dibuja las placas sin logo.
export function piezasDeComposicion(cu: ComposicionUbicada, logo: LogoKit | null = null): Pieza[] {
  const piezas = new Map<string, ParteSvg>();
  const escalas = new Map<string, number>();
  const poner = (k: string, f: () => ParteSvg | null) => {
    if (piezas.has(k)) return;
    const parte = f();
    if (parte) piezas.set(k, parte);
  };
  const noche = esNoche(cu);
  if (cu.c.fondo === "salon") poner(clave.fondo(cu), () => {
    const f = svgSalon(cu.pared);
    return noche ? { ...f, svg: aNoche(f.svg, "salon") } : f;
  });
  else poner(clave.fondo(cu), () => svgFondo(cu.c.fondo, cu.pared, noche, cu.marca, logo));
  poner(clave.hojaPuerta(cu), () => svgHojaPuerta(cu.c.fondo, noche));
  for (const u of cu.personajes) {
    const a = u.aspecto;
    poner(clave.cuerpo(a), () => svgCuerpo(a));
    poner(clave.cuerpoCamina(a), () => svgCuerpo(a, false));
    for (const oscura of [false, true]) poner(clave.pierna(a, oscura), () => svgPierna(a, oscura));
    poner(clave.peloAtras(a), () => svgPeloAtras(a));
    poner(clave.brazo(a), () => svgBrazo(a));
    for (const m of ["abierta", "senala"] as const) poner(clave.antebrazo(a, m), () => svgAntebrazo(a, m));
    poner(clave.cabeza(a), () => svgCabeza(a));
    for (const e of EXPRESIONES) for (const ojos of ["abiertos", "cerrados"] as const) poner(clave.rasgos(a, e, ojos), () => svgRasgos(a, e, ojos));
    poner(clave.rasgos(a, "bostezo", "abiertos"), () => svgRasgos(a, "bostezo", "abiertos"));
  }
  for (const o of cu.objetos) {
    if (o.obj.tipo === "cartelera") {
      poner(clave.cartelera(), () => svgCartelera());
      for (const m of motivosCartelera(cu)) poner(clave.dibujo(m), () => svgDibujo(m));
    } else if (o.obj.tipo === "dibujo") {
      const m = motivoDe(cu, o.obj.id);
      poner(clave.dibujo(m), () => svgDibujo(m));
    } else if (o.obj.tipo === "pupitre" || o.obj.tipo === "mesa") {
      poner(clave.objeto(o.obj.tipo), () => (o.obj.tipo === "pupitre" ? svgPupitre() : svgMesa()));
      poner(clave.silla(), () => svgSilla());
    } else {
      const t = o.obj.tipo;
      const conMarca = cu.marca ? SVG_OBJETO_MARCA[t] : undefined;
      poner(clave.objeto(t), () => (conMarca && cu.marca ? conMarca(cu.marca, logo) : (SVG_OBJETO[t]?.() ?? null)));
      for (const [nombre, f] of Object.entries(EXTRAS_OBJETO[t] ?? {})) poner(clave.extra(nombre), f);
    }
  }
  return [...piezas.entries()].map(([k, parte]) => ({ clave: k, parte, ...(escalas.has(k) ? { escala: escalas.get(k) } : {}) }));
}

export const uriSvg = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

// Lo que el render necesita de cada pieza (nunca vuelve a armar el SVG).
export type ImagenPieza = { url: string; ancho: number; alto: number; ancla: { x: number; y: number } };
export type ImagenesKit = Record<string, ImagenPieza>;

// Sin navegador (pruebas, render del servidor): el SVG como data URI.
export function urlsSinRasterizar(piezas: Pieza[]): ImagenesKit {
  return Object.fromEntries(piezas.map((p) => [p.clave, { url: uriSvg(p.parte.svg), ancho: p.parte.ancho, alto: p.parte.alto, ancla: p.parte.ancla }]));
}

const cache = new Map<string, Promise<string>>();
function huella(t: string): string {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0;
  return `${t.length.toString(36)}.${h.toString(36)}`;
}
// En el navegador: SVG -> canvas -> PNG (blob:), una sola vez por pieza.
// escala 1.6: los personajes se ven hasta ~1,3x de cerca y siguen nítidos.
export async function rasterizarPiezas(piezas: Pieza[], escala = 1.6): Promise<ImagenesKit> {
  if (typeof document === "undefined") return urlsSinRasterizar(piezas);
  const una = (p: Pieza): Promise<string> => {
    const e = p.escala ?? escala;
    // La clave de la caché lleva una huella del dibujo: la misma clave con
    // otro dibujo (otra marca, otro color elegido en "Mi kit") se vuelve a dibujar.
    const k = `${p.clave}@${e}@${huella(p.parte.svg)}`;
    let promesa = cache.get(k);
    if (!promesa) {
      promesa = (async () => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = uriSvg(p.parte.svg);
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(p.parte.ancho * e);
        canvas.height = Math.ceil(p.parte.alto * e);
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob>((ok, mal) => canvas.toBlob((b) => (b ? ok(b) : mal(new Error("toBlob falló"))), "image/png"));
        return URL.createObjectURL(blob);
      })();
      cache.set(k, promesa);
    }
    return promesa;
  };
  const urls = await Promise.all(piezas.map(una));
  return Object.fromEntries(piezas.map((p, i) => [p.clave, { url: urls[i], ancho: p.parte.ancho, alto: p.parte.alto, ancla: p.parte.ancla }]));
}
