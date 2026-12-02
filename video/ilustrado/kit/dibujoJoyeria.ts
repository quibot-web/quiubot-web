// Paquete joyería (fase B, 2 dic 2026): la joyería por dentro y sus
// objetos (vitrina mostrador, busto, estuche, certificado). SVG puro, mismo
// estilo que el resto del kit: colores planos, un lado más oscuro, un brillo.
// Sin texto: el único texto es el de la marca (su logo o su nombre), en el
// letrero y en el estuche, y solo cuando la marca lo tiene.
import { hexPared, type ColorPared } from "./catalogoKit";
import { aclarar, oscurecer, type ParteSvg } from "./dibujoPersonaje";
import { SALON } from "./dibujoObjetos";
import { ESMERALDA, ORO } from "./dibujoJoyas";
import { LAMPARAS, PUERTA_TANDA3, lamparaColgante, puertaVidrio } from "./dibujoTanda3";
import { imagenLogo, letreroMarca, type LogoKit, type VestidoMarca } from "./vestidoMarca";

const svg = (ancho: number, alto: number, cuerpo: string, defs = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">${defs ? `<defs>${defs}</defs>` : ""}${cuerpo}</svg>`;
const parte = (ancho: number, alto: number, cuerpo: string, ancla = { x: 0, y: 0 }, defs = ""): ParteSvg => ({ svg: svg(ancho, alto, cuerpo, defs), ancho, alto, ancla });
const { ancho: W, alto: H } = SALON;
const Y_PARED = SALON.pared.y1;
const ORO_OSCURO = oscurecer(ORO, 0.25);
const ORO_CLARO = aclarar(ORO, 0.45);
const DIAMANTE = "#BFE7F5";
const RUBI = "#C8324A";
// Terciopelo de las vitrinas (sin marca: un verde profundo neutro).
const TERCIOPELO = "#24433C";

function destello(x: number, y: number, r: number): string {
  return `<path d="M${x} ${y - r} Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y} Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r} Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y} Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r} Z" fill="#FFFFFF"/>`;
}
// Anillo chico de exhibición (de frente: aro y piedra arriba).
function anilloMini(x: number, y: number, k: number, piedra: string): string {
  return (
    `<ellipse cx="${x}" cy="${y}" rx="${16 * k}" ry="${13 * k}" fill="none" stroke="${ORO_OSCURO}" stroke-width="${5 * k}"/>` +
    `<path d="M${x - 16 * k} ${y} A${16 * k} ${13 * k} 0 0 0 ${x + 16 * k} ${y}" fill="none" stroke="${ORO}" stroke-width="${5 * k}"/>` +
    `<path d="M${x - 9 * k} ${y - 14 * k} L${x} ${y - 26 * k} L${x + 9 * k} ${y - 14 * k} L${x} ${y - 8 * k} Z" fill="${piedra}"/>` +
    `<path d="M${x - 9 * k} ${y - 14 * k} L${x} ${y - 26 * k} L${x} ${y - 8 * k} Z" fill="${aclarar(piedra, 0.3)}"/>`
  );
}
// Cono de terciopelo con un anillo encima.
function conoConAnillo(x: number, yBase: number, k: number, piedra: string, tela: string): string {
  return `<path d="M${x - 22 * k} ${yBase} L${x - 8 * k} ${yBase - 70 * k} Q${x} ${yBase - 78 * k} ${x + 8 * k} ${yBase - 70 * k} L${x + 22 * k} ${yBase} Z" fill="${tela}"/><path d="M${x} ${yBase - 74 * k} L${x + 8 * k} ${yBase - 70 * k} L${x + 22 * k} ${yBase} L${x + 4 * k} ${yBase} Z" fill="${oscurecer(tela, 0.25)}"/>${anilloMini(x, yBase - 70 * k, k, piedra)}`;
}
// Par de topos (aretes) en su tarjeta de terciopelo.
function toposEnTarjeta(x: number, yBase: number, k: number, piedra: string, tela: string): string {
  const w = 62 * k;
  const h = 76 * k;
  const topo = (cx: number) => `<circle cx="${cx}" cy="${yBase - h * 0.6}" r="${8 * k}" fill="${ORO}"/><circle cx="${cx}" cy="${yBase - h * 0.6}" r="${5.5 * k}" fill="${piedra}"/>`;
  return `<rect x="${x - w / 2}" y="${yBase - h}" width="${w}" height="${h}" rx="${6 * k}" fill="${tela}"/><rect x="${x + w / 2 - 10 * k}" y="${yBase - h}" width="${10 * k}" height="${h}" rx="${4 * k}" fill="${oscurecer(tela, 0.25)}"/>${topo(x - 14 * k)}${topo(x + 12 * k)}`;
}
// Collar sobre un busto chico.
function bustoMini(x: number, yBase: number, k: number, tela: string, dije: string): string {
  const s = [
    `<path d="M${x - 36 * k} ${yBase} L${x - 30 * k} ${yBase - 40 * k} Q${x - 30 * k} ${yBase - 74 * k} ${x - 12 * k} ${yBase - 84 * k} L${x - 12 * k} ${yBase - 120 * k} Q${x} ${yBase - 128 * k} ${x + 12 * k} ${yBase - 120 * k} L${x + 12 * k} ${yBase - 84 * k} Q${x + 30 * k} ${yBase - 74 * k} ${x + 30 * k} ${yBase - 40 * k} L${x + 36 * k} ${yBase} Z" fill="${tela}"/>`,
    `<path d="M${x + 4 * k} ${yBase - 124 * k} L${x + 12 * k} ${yBase - 120 * k} L${x + 12 * k} ${yBase - 84 * k} Q${x + 30 * k} ${yBase - 74 * k} ${x + 30 * k} ${yBase - 40 * k} L${x + 36 * k} ${yBase} L${x + 10 * k} ${yBase} Z" fill="${oscurecer(tela, 0.25)}"/>`,
    `<path d="M${x - 14 * k} ${yBase - 92 * k} Q${x} ${yBase - 58 * k} ${x + 14 * k} ${yBase - 92 * k}" fill="none" stroke="${ORO}" stroke-width="${3.5 * k}"/>`,
    `<path d="M${x - 7 * k} ${yBase - 70 * k} L${x} ${yBase - 80 * k} L${x + 7 * k} ${yBase - 70 * k} L${x} ${yBase - 58 * k} Z" fill="${dije}"/>`,
  ];
  return s.join("");
}

// ---------- La joyería por dentro ----------
// Puerta a la izquierda (como la pastelería), letrero de la marca sobre la
// puerta y otro grande en la pared del fondo, tres nichos iluminados con
// joyas, espejo ovalado dorado a la derecha y piso de mármol.
export const NICHOS_JOYERIA = [{ x: 640, w: 280 }, { x: 960, w: 280 }, { x: 1280, w: 280 }] as const;
export function svgJoyeria(pared: ColorPared, vestido?: VestidoMarca | null, logo?: LogoKit | null): ParteSvg {
  const c = hexPared(pared);
  const tela = vestido ? oscurecer(vestido.colores.toldo, 0.35) : TERCIOPELO;
  const s: string[] = [];
  s.push(`<rect x="0" y="0" width="${W}" height="${Y_PARED}" fill="${c}"/>`);
  // Molduras de pared (paneles) y zócalo alto con filo dorado.
  for (const x of [560, 1600]) s.push(`<rect x="${x}" y="300" width="40" height="${Y_PARED - 480}" rx="6" fill="${oscurecer(c, 0.06)}"/>`);
  s.push(`<rect x="0" y="${Y_PARED - 170}" width="${W}" height="170" fill="${oscurecer(c, 0.1)}"/><rect x="0" y="${Y_PARED - 176}" width="${W}" height="8" fill="${ORO}"/>`);
  // Piso de mármol claro con vetas.
  s.push(`<rect x="0" y="${Y_PARED}" width="${W}" height="${H - Y_PARED}" fill="#EFE9E1"/>`);
  for (const y of [1110, 1210, 1340]) s.push(`<rect x="0" y="${y}" width="${W}" height="4" fill="#DCD3C7"/>`);
  for (let x = 0; x < W; x += 300) s.push(`<rect x="${x}" y="${Y_PARED}" width="4" height="${H - Y_PARED}" fill="#DCD3C7" opacity="0.7"/>`);
  for (const [x, y] of [[180, 1150], [760, 1260], [1320, 1120], [1840, 1300]]) s.push(`<path d="M${x} ${y} q60 -20 110 10 t120 -6" stroke="#D6CCBF" stroke-width="4" fill="none"/>`);
  puertaVidrio(s, PUERTA_TANDA3 - 130, 260, "#2F2A26");
  // Tres nichos de pared iluminados (arco arriba, luz cálida, joyas sobre terciopelo).
  const yN = 300;
  const hN = 470;
  for (const [i, n] of NICHOS_JOYERIA.entries()) {
    s.push(`<rect x="${n.x - 14}" y="${yN - 14}" width="${n.w + 28}" height="${hN + 28}" rx="${(n.w + 28) / 2}" fill="${ORO}"/>`);
    s.push(`<rect x="${n.x}" y="${yN}" width="${n.w}" height="${hN}" rx="${n.w / 2}" fill="#FFF6E3"/>`);
    s.push(`<ellipse cx="${n.x + n.w / 2}" cy="${yN + 90}" rx="${n.w * 0.42}" ry="70" fill="#FFFFFF" opacity="0.7"/>`);
    // Dos repisas de vidrio.
    for (const yr of [yN + 250, yN + hN - 40]) s.push(`<rect x="${n.x + 16}" y="${yr}" width="${n.w - 32}" height="10" rx="4" fill="#FFFFFF" opacity="0.95"/><rect x="${n.x + 16}" y="${yr + 10}" width="${n.w - 32}" height="4" fill="${oscurecer(c, 0.12)}"/>`);
    const cx = n.x + n.w / 2;
    const piedras = [ESMERALDA, DIAMANTE, RUBI];
    if (i === 1) s.push(bustoMini(cx, yN + 250, 1.35, tela, ESMERALDA));
    else s.push(conoConAnillo(cx - 60, yN + 250, 1.1, piedras[i], tela) + conoConAnillo(cx + 60, yN + 250, 1.1, piedras[(i + 1) % 3], tela) + destello(cx + 74, yN + 150, 12));
    s.push(toposEnTarjeta(cx - 70, yN + hN - 40, 1, piedras[(i + 2) % 3], tela) + toposEnTarjeta(cx + 4, yN + hN - 40, 1, ESMERALDA, tela) + toposEnTarjeta(cx + 78, yN + hN - 40, 1, DIAMANTE, tela));
  }
  // Espejo ovalado con marco dorado y una planta.
  s.push(`<ellipse cx="1880" cy="560" rx="170" ry="290" fill="${ORO}"/><ellipse cx="1880" cy="560" rx="150" ry="270" fill="#DCEFF6"/><path d="M1800 420 l70 -70 M1790 520 l130 -130" stroke="#FFFFFF" stroke-width="16" opacity="0.7"/>`);
  s.push(`<rect x="1700" y="${Y_PARED - 160}" width="110" height="140" rx="14" fill="${oscurecer(c, 0.3)}"/>`);
  for (const [dx, a] of [[-40, -26], [0, 0], [40, 26]] as const) s.push(`<ellipse cx="${1755 + dx}" cy="${Y_PARED - 230}" rx="24" ry="80" fill="#3FA66B" transform="rotate(${a} ${1755 + dx} ${Y_PARED - 170})"/>`);
  // Letreros de la marca (sobre la puerta y grande en la pared del fondo).
  if (vestido) {
    s.push(letreroMarca(vestido, logo ?? null, PUERTA_TANDA3 - 170, 110, 340, 140));
    s.push(letreroMarca(vestido, logo ?? null, 820, 70, 560, 190));
  } else {
    // Sin marca: una placa dorada lisa (nunca un nombre inventado).
    s.push(`<rect x="840" y="96" width="520" height="130" rx="14" fill="${ORO}"/><rect x="856" y="112" width="488" height="98" rx="10" fill="${oscurecer(c, 0.35)}"/>${anilloMini(1100, 176, 1.6, ESMERALDA)}`);
  }
  for (const l of LAMPARAS.joyeria!) s.push(lamparaColgante(l.x, l.y - 76, ORO_CLARO));
  s.push(`<rect x="0" y="${Y_PARED}" width="${W}" height="22" fill="rgba(60,40,20,0.15)"/>`);
  return parte(W, H, s.join(""));
}

// ---------- Objetos ----------
// Vitrina mostrador de vidrio (se atiende detrás): base de madera oscura con
// filo dorado, caja de vidrio con una bandeja de terciopelo y joyas, luz cálida.
export const VITRINA_JOYAS = { ancho: 720, alto: 420, tapa: 26 } as const;
export function svgVitrinaJoyas(): ParteSvg {
  const { ancho: w, alto: h, tapa } = VITRINA_JOYAS;
  const mad = "#4A3226";
  const yVidrio = tapa;
  const yBase = h * 0.55;
  const s: string[] = [`<ellipse cx="${w / 2}" cy="${h - 6}" rx="${w / 2 - 10}" ry="10" fill="rgba(20,16,30,0.22)"/>`];
  // Base.
  s.push(`<rect x="16" y="${yBase}" width="${w - 32}" height="${h - yBase - 10}" fill="${mad}"/><rect x="${w - 120}" y="${yBase}" width="104" height="${h - yBase - 10}" fill="${oscurecer(mad, 0.25)}"/>`);
  s.push(`<rect x="16" y="${yBase}" width="${w - 32}" height="10" fill="${ORO}"/><rect x="16" y="${h - 26}" width="${w - 32}" height="8" fill="${ORO_OSCURO}"/>`);
  for (let i = 0; i < 3; i++) s.push(`<rect x="${46 + i * 200}" y="${yBase + 40}" width="160" height="${h - yBase - 90}" rx="8" fill="${aclarar(mad, 0.1)}"/>`);
  // Caja de vidrio con luz cálida adentro.
  s.push(`<rect x="16" y="${yVidrio}" width="${w - 32}" height="${yBase - yVidrio}" fill="#FFF6E3"/>`);
  // Bandeja de terciopelo con joyas.
  const yB = yBase - 18;
  s.push(`<rect x="44" y="${yB - 26}" width="${w - 88}" height="30" rx="6" fill="${TERCIOPELO}"/><rect x="44" y="${yB - 2}" width="${w - 88}" height="8" fill="${oscurecer(TERCIOPELO, 0.3)}"/>`);
  const piedras = [ESMERALDA, DIAMANTE, RUBI, ESMERALDA, DIAMANTE];
  for (let i = 0; i < 5; i++) {
    const x = 110 + i * 125;
    if (i === 2) s.push(`<path d="M${x - 40} ${yB - 60} Q${x} ${yB - 10} ${x + 40} ${yB - 60}" fill="none" stroke="${ORO}" stroke-width="6"/><path d="M${x - 10} ${yB - 40} L${x} ${yB - 54} L${x + 10} ${yB - 40} L${x} ${yB - 24} Z" fill="${ESMERALDA}"/>`);
    else s.push(anilloMini(x, yB - 34, 1.2, piedras[i]));
  }
  s.push(destello(170, yB - 92, 12) + destello(560, yB - 86, 10));
  // Tapa de vidrio (encima se apoyan cosas) y reflejos.
  s.push(`<rect x="8" y="0" width="${w - 16}" height="${tapa}" rx="8" fill="#DFF2FA" opacity="0.9"/><rect x="8" y="${tapa - 6}" width="${w - 16}" height="6" fill="${ORO}"/>`);
  s.push(`<path d="M60 ${yVidrio + 30} l60 -24 M60 ${yVidrio + 90} l130 -60" stroke="#FFFFFF" stroke-width="10" opacity="0.6"/>`);
  return parte(w, h, s.join(""));
}

// Busto de terciopelo con un collar de oro y dije de esmeralda.
export const BUSTO = { ancho: 170, alto: 230 } as const;
export function svgBusto(): ParteSvg {
  const { ancho: w, alto: h } = BUSTO;
  const x = w / 2;
  const s = [`<ellipse cx="${x}" cy="${h - 6}" rx="${w / 2 - 8}" ry="8" fill="rgba(20,16,30,0.25)"/>`, bustoMini(x, h - 8, 1.75, TERCIOPELO, ESMERALDA), destello(x + 30, h - 150, 11)];
  return parte(w, h, s.join(""), { x, y: h * 0.55 });
}

// Estuche abierto con un anillo: el empaque de la marca (su color y, si la
// marca tiene logo o nombre listo, adentro de la tapa).
export const ESTUCHE = { ancho: 150, alto: 140 } as const;
// vacio: la almohadilla con la ranura sola (la joya no está).
export function svgEstuche(vestido?: VestidoMarca | null, logo?: LogoKit | null, vacio = false): ParteSvg {
  const { ancho: w, alto: h } = ESTUCHE;
  const caja = vestido ? vestido.colores.empaque : "#2F3E5C";
  const s: string[] = [];
  // Tapa abierta (atrás): exterior y su interior de satín.
  s.push(`<rect x="14" y="8" width="${w - 28}" height="66" rx="12" fill="${oscurecer(caja, 0.15)}"/><rect x="22" y="14" width="${w - 44}" height="54" rx="8" fill="#F4F0E8"/>`);
  if (logo && vestido?.logoEn.empaque) s.push(`<rect x="22" y="14" width="${w - 44}" height="54" rx="8" fill="${logo.placa}"/>${imagenLogo(logo, 30, 20, w - 60, 42)}`);
  // Base con la almohadilla y el anillo.
  s.push(`<rect x="8" y="72" width="${w - 16}" height="${h - 80}" rx="12" fill="${caja}"/><rect x="${w - 40}" y="72" width="32" height="${h - 80}" rx="10" fill="${oscurecer(caja, 0.2)}"/>`);
  s.push(`<rect x="20" y="78" width="${w - 40}" height="22" rx="10" fill="${oscurecer(caja, 0.45)}"/>`);
  s.push(vacio ? `<rect x="${w / 2 - 4}" y="80" width="8" height="16" rx="4" fill="${oscurecer(caja, 0.7)}"/>` : anilloMini(w / 2, 82, 1.5, ESMERALDA) + destello(w / 2 + 24, 44 + 10, 9));
  return parte(w, h, s.join(""), { x: w / 2, y: h * 0.6 });
}

// Certificado de garantía: papel crema con borde, renglones (sin texto) y
// un sello dorado con cinta.
export const CERTIFICADO = { ancho: 170, alto: 210 } as const;
export function svgCertificado(): ParteSvg {
  const { ancho: w, alto: h } = CERTIFICADO;
  const s = [
    `<rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="6" fill="#FBF6E8"/>`,
    `<rect x="16" y="16" width="${w - 32}" height="${h - 32}" rx="4" fill="none" stroke="${ORO}" stroke-width="4"/>`,
    `<rect x="40" y="36" width="${w - 80}" height="12" rx="6" fill="${ORO_OSCURO}" opacity="0.7"/>`,
    ...[64, 82, 100].map((y) => `<rect x="34" y="${y}" width="${w - 68}" height="7" rx="3.5" fill="#CFC6B2"/>`),
    `<path d="M${w / 2 - 6} ${h - 74} l-18 52 l16 -10 l10 16 z M${w / 2 + 6} ${h - 74} l18 52 l-16 -10 l-10 16 z" fill="${RUBI}"/>`,
    `<circle cx="${w / 2}" cy="${h - 74}" r="26" fill="${ORO}"/><circle cx="${w / 2}" cy="${h - 74}" r="18" fill="${ORO_CLARO}"/><path d="M${w / 2} ${h - 88} l4 9 l10 1 l-8 6 l3 10 l-9 -5 l-9 5 l3 -10 l-8 -6 l10 -1 z" fill="${ORO_OSCURO}"/>`,
  ];
  return parte(w, h, s.join(""), { x: w / 2, y: h / 2 });
}
