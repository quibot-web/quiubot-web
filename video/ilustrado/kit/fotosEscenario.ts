// "Fotos" ilustradas para las pantallas del celular cuando la marca no
// tiene una foto apta y el rubro se conoce por la narración (revisión del
// episodio 1, 24 nov 2026: sin foto se veía la tarjeta con la inicial).
// Puro: SVG armado con las mismas piezas del kit; ReelIlustrado las pasa a
// PNG una vez al precargar (como el resto del kit).
//   - prendas: ropa colgada en un perchero (la publicación propia de la marca).
//   - modelo: una persona del kit luciendo la ropa (la foto del anuncio).
import { COLORES_ROPA } from "./catalogoKit";
import { prenda, svgBolsa, svgCaja, svgTorta, TORTA, BOLSA, CAJA } from "./dibujoLugares";
import { svgCrema, svgLabial, CREMA, LABIAL } from "./dibujoTanda3";
import { svgAntebrazo, svgBrazo, svgCabeza, svgCuerpo, svgPeloAtras, svgRasgos, type AspectoPersonaje, type ParteSvg } from "./dibujoPersonaje";
import { proporciones } from "./poses";
import type { Pieza } from "./piezas";
import { BUSTO, ESTUCHE, svgBusto, svgEstuche } from "./dibujoJoyeria";

const svg = (ancho: number, alto: number, cuerpo: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">${cuerpo}</svg>`;
// Una parte (su propio <svg>) puesta en (x, y) de otra. conAncla: como los
// brazos en EscenaKit (se resta el ancla); el cuerpo, la cabeza, el pelo y
// los rasgos van en el origen del lienzo del personaje (el ancla es solo
// el centro del giro).
const poner = (p: ParteSvg, x: number, y: number, conAncla = false) => `<g transform="translate(${x} ${y})">${p.svg.replace("<svg ", `<svg x="${conAncla ? -p.ancla.x : 0}" y="${conAncla ? -p.ancla.y : 0}" `)}</g>`;

// ropa: prendas y modelo; pasteleria: tortas; producto: cualquier otro
// negocio (caja de regalo y bolsa en los colores de la marca). Siempre hay
// una foto del producto: nunca la foto de prueba ni una cuenta ajena.
export type Rubro = "ropa" | "pasteleria" | "belleza" | "joyeria" | "producto";
export const ANCHO_FOTO = 900;
export const ALTO_FOTO = 800; // misma proporción que la foto de un anuncio en el feed

function fondoEstudio(c1: string, c2: string): string {
  return (
    `<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>` +
    `<rect width="${ANCHO_FOTO}" height="${ALTO_FOTO}" fill="url(#f)"/>` +
    `<circle cx="160" cy="160" r="110" fill="#FFFFFF" opacity="0.25"/><circle cx="780" cy="680" r="150" fill="#FFFFFF" opacity="0.18"/>`
  );
}

// Ropa en un perchero, con una pila de ropa doblada al lado.
export function svgFotoPrendas(): ParteSvg {
  const s: string[] = [fondoEstudio("#FCE9EF", "#F3D2DD")];
  s.push(`<rect x="110" y="140" width="16" height="560" fill="#8A8F98"/><rect x="760" y="140" width="16" height="560" fill="#8A8F98"/><rect x="96" y="136" width="694" height="18" rx="9" fill="#8A8F98"/>`);
  s.push(`<rect x="80" y="694" width="730" height="20" rx="8" fill="#5E5A66"/>`);
  const colores = [COLORES_ROPA.rosado, COLORES_ROPA.azul, COLORES_ROPA.amarillo, COLORES_ROPA.verde, COLORES_ROPA.morado, COLORES_ROPA.naranja];
  // Las prendas grandes: llenan la foto.
  for (let i = 0; i < 5; i++) s.push(`<g transform="translate(${190 + i * 128} 154) scale(1.8) translate(${-(190 + i * 128)} -154)">${prenda(190 + i * 128, 154, i, colores[i])}</g>`);
  return { svg: svg(ANCHO_FOTO, ALTO_FOTO, s.join("")), ancho: ANCHO_FOTO, alto: ALTO_FOTO, ancla: { x: 0, y: 0 } };
}

// Una persona del kit luciendo la ropa (de cuerpo entero, sonriendo, una
// mano en la cintura), como la foto de un anuncio de ropa.
export const MODELO: AspectoPersonaje = { tipo: "mama", piel: "triguena", pelo: "castano", peinado: "largo", ropa: "rosado", ropa2: "azul", accesorio: "ninguno" };
export function svgFotoModelo(a: AspectoPersonaje = MODELO): ParteSvg {
  const p = proporciones(a.tipo);
  const s: string[] = [fondoEstudio("#E8F1FB", "#CFE0F3")];
  // El personaje entra entero en la foto (lienzo del personaje: p.ancho x p.alto).
  const k = (ALTO_FOTO - 70) / p.alto;
  const x0 = ANCHO_FOTO / 2 - p.cx * k;
  const partes: string[] = [];
  const pelo = svgPeloAtras(a);
  if (pelo) partes.push(poner(pelo, 0, 0));
  partes.push(poner(svgCuerpo(a), 0, 0));
  // Brazos: el de la izquierda en la cintura, el otro suelto (ángulos "hacia afuera").
  const brazo = (lado: 1 | -1, hombro: number, codo: number) => {
    const br = svgBrazo(a);
    const ab = svgAntebrazo(a, "abierta");
    return `<g transform="translate(${p.cx - lado * p.hombroDx} ${p.hombroY}) rotate(${lado * hombro})">${poner(br, 0, 0, true)}<g transform="translate(0 ${p.brazo.largo}) rotate(${lado * codo})">${poner(ab, 0, 0, true)}</g></g>`;
  };
  partes.push(brazo(1, 10, -4));
  partes.push(brazo(-1, 32, -78));
  partes.push(poner(svgCabeza(a), 0, 0));
  partes.push(poner(svgRasgos(a, "feliz", "abiertos"), 0, 0));
  s.push(`<ellipse cx="${ANCHO_FOTO / 2}" cy="${ALTO_FOTO - 34}" rx="230" ry="20" fill="rgba(20,16,40,0.16)"/>`);
  s.push(`<g transform="translate(${x0} 20) scale(${k})">${partes.join("")}</g>`);
  return { svg: svg(ANCHO_FOTO, ALTO_FOTO, s.join("")), ancho: ANCHO_FOTO, alto: ALTO_FOTO, ancla: { x: 0, y: 0 } };
}

// Una parte puesta en (x, y) con escala k (el ancla no se usa).
const ponerEscalada = (p: ParteSvg, x: number, y: number, k: number) => `<g transform="translate(${x} ${y}) scale(${k})">${p.svg}</g>`;

// Tortas del kit en una repisa (la publicación de una pastelería).
export function svgFotoTortas(): ParteSvg {
  const s: string[] = [fondoEstudio("#FFF1E4", "#F6D9C2")];
  s.push(`<rect x="60" y="560" width="780" height="26" rx="10" fill="#C98E62"/><rect x="60" y="586" width="780" height="14" fill="#9A6440" opacity="0.5"/>`);
  const t = svgTorta();
  s.push(ponerEscalada(t, 70, 560 - TORTA.alto * 1.25, 1.25), ponerEscalada(t, 330, 560 - TORTA.alto * 1.25, 1.25), ponerEscalada(t, 590, 560 - TORTA.alto * 1.25, 1.25));
  s.push(ponerEscalada(t, 260, 720 - TORTA.alto * 0.7, 0.7), ponerEscalada(t, 470, 720 - TORTA.alto * 0.7, 0.7));
  return { svg: svg(ANCHO_FOTO, ALTO_FOTO, s.join("")), ancho: ANCHO_FOTO, alto: ALTO_FOTO, ancla: { x: 0, y: 0 } };
}

// Producto genérico de la marca: una caja de regalo con cinta del color de
// la marca y una bolsa de compras al lado.
export function svgFotoProducto(colorMarca = "#534AB7"): ParteSvg {
  const s: string[] = [fondoEstudio("#F4F1FF", "#E3DDF7")];
  s.push(`<ellipse cx="450" cy="700" rx="330" ry="40" fill="#000000" opacity="0.08"/>`);
  s.push(ponerEscalada(svgCaja(), 150, 700 - CAJA.alto * 2.2, 2.2));
  s.push(`<rect x="${150 + CAJA.ancho * 1.1 - 22}" y="${700 - CAJA.alto * 2.2}" width="44" height="${CAJA.alto * 2.2}" fill="${colorMarca}"/>`);
  s.push(ponerEscalada(svgBolsa(), 560, 700 - BOLSA.alto * 1.6, 1.6));
  return { svg: svg(ANCHO_FOTO, ALTO_FOTO, s.join("")), ancho: ANCHO_FOTO, alto: ALTO_FOTO, ancla: { x: 0, y: 0 } };
}

// Cremas y frascos (la publicación de una marca de belleza o cosméticos).
export function svgFotoCremas(colorMarca = "#E86A9A"): ParteSvg {
  const s: string[] = [fondoEstudio("#FDF0F3", "#F4D6DF")];
  s.push(`<ellipse cx="450" cy="690" rx="360" ry="40" fill="#000000" opacity="0.08"/>`);
  // Podio redondo con la crema grande, dos tarros y un labial.
  s.push(`<ellipse cx="450" cy="640" rx="300" ry="60" fill="#FFFFFF"/><rect x="150" y="560" width="600" height="80" fill="#FFFFFF"/><ellipse cx="450" cy="560" rx="300" ry="60" fill="#F7E9EC"/>`);
  s.push(ponerEscalada(svgCrema(), 300, 560 - CREMA.alto * 2.2, 2.2));
  s.push(`<rect x="${300 + CREMA.ancho * 0.8}" y="${560 - CREMA.alto * 2.2 + 150}" width="${CREMA.ancho * 0.6}" height="16" rx="8" fill="${colorMarca}"/>`);
  s.push(ponerEscalada(svgCrema(), 150, 600 - CREMA.alto * 1.1, 1.1), ponerEscalada(svgLabial(), 640, 600 - LABIAL.alto * 1.5, 1.5));
  // Botella con dispensador.
  s.push(`<rect x="560" y="290" width="90" height="230" rx="24" fill="#CDE7E0"/><rect x="592" y="240" width="26" height="54" fill="#2F2A3A"/><rect x="592" y="232" width="62" height="18" rx="6" fill="#2F2A3A"/><rect x="576" y="360" width="58" height="80" rx="10" fill="#FFFFFF" opacity="0.8"/>`);
  return { svg: svg(ANCHO_FOTO, ALTO_FOTO, s.join("")), ancho: ANCHO_FOTO, alto: ALTO_FOTO, ancla: { x: 0, y: 0 } };
}

// Joyas (paquete joyería): el estuche abierto y un collar en su busto,
// sobre terciopelo (la publicación de una joyería sin foto apta).
export function svgFotoJoyas(): ParteSvg {
  const s: string[] = [fondoEstudio("#F4F0E8", "#E6DDCC")];
  s.push(`<ellipse cx="450" cy="700" rx="340" ry="40" fill="#000000" opacity="0.08"/>`);
  s.push(`<rect x="90" y="600" width="720" height="110" rx="18" fill="#24433C"/><rect x="90" y="600" width="720" height="18" rx="9" fill="#36594F"/>`);
  s.push(ponerEscalada(svgBusto(), 470, 610 - BUSTO.alto * 2.2, 2.2));
  s.push(ponerEscalada(svgEstuche(), 130, 640 - ESTUCHE.alto * 2.1, 2.1));
  return { svg: svg(ANCHO_FOTO, ALTO_FOTO, s.join("")), ancho: ANCHO_FOTO, alto: ALTO_FOTO, ancla: { x: 0, y: 0 } };
}

export const CLAVE_FOTO = { prendas: "foto:prendas", modelo: "foto:modelo", tortas: "foto:tortas", cremas: "foto:cremas", joyas: "foto:joyas", producto: "foto:producto" } as const;
// La foto principal del producto (la del anuncio y la publicación).
export function claveFotoPrincipal(rubro: Rubro | undefined): string {
  return rubro === "ropa" ? CLAVE_FOTO.modelo : rubro === "pasteleria" ? CLAVE_FOTO.tortas : rubro === "belleza" ? CLAVE_FOTO.cremas : rubro === "joyeria" ? CLAVE_FOTO.joyas : CLAVE_FOTO.producto;
}
export function piezasDeEscenario(rubro: Rubro | undefined, colorMarca?: string): Pieza[] {
  if (rubro === "ropa") return [{ clave: CLAVE_FOTO.prendas, parte: svgFotoPrendas() }, { clave: CLAVE_FOTO.modelo, parte: svgFotoModelo() }];
  if (rubro === "pasteleria") return [{ clave: CLAVE_FOTO.tortas, parte: svgFotoTortas() }];
  if (rubro === "belleza") return [{ clave: CLAVE_FOTO.cremas, parte: svgFotoCremas(colorMarca) }];
  if (rubro === "joyeria") return [{ clave: CLAVE_FOTO.joyas, parte: svgFotoJoyas() }];
  return [{ clave: CLAVE_FOTO.producto, parte: svgFotoProducto(colorMarca) }];
}
