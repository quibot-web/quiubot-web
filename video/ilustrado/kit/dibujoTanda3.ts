// Tanda 3 del kit (30 nov 2026): pastelería, tienda de belleza, influencer,
// dinero, caneca y la luz de noche. SVG puro, mismo estilo que la tanda 2
// (colores planos, un lado más oscuro, sin texto ni cifras: los billetes
// son solo formas). Mismo tamaño de lugar que el salón: casillas, puertas y
// cámara valen igual.
import { PAREDES, type Fondo, type Pared } from "./catalogoKit";
import { aclarar, oscurecer, type ParteSvg } from "./dibujoPersonaje";
import { SALON } from "./dibujoObjetos";

const svg = (ancho: number, alto: number, cuerpo: string, defs = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">${defs ? `<defs>${defs}</defs>` : ""}${cuerpo}</svg>`;
const parte = (ancho: number, alto: number, cuerpo: string, ancla = { x: 0, y: 0 }, defs = ""): ParteSvg => ({ svg: svg(ancho, alto, cuerpo, defs), ancho, alto, ancla });
const { ancho: W, alto: H } = SALON;
const Y_PARED = SALON.pared.y1;
export const PUERTA_TANDA3 = 330;

// ---------- Piezas chicas reutilizables ----------
// Torta chica de repisa (x = centro, y = base).
function tortaMini(x: number, y: number, k: number, crema: string, bizcocho = "#C77B4A"): string {
  const w = 120 * k;
  const h = 70 * k;
  return (
    `<ellipse cx="${x}" cy="${y - 4 * k}" rx="${w / 2 + 10 * k}" ry="${8 * k}" fill="#FFFFFF"/>` +
    `<rect x="${x - w / 2}" y="${y - h}" width="${w}" height="${h - 6 * k}" rx="${8 * k}" fill="${bizcocho}"/>` +
    `<rect x="${x - w / 2}" y="${y - h * 0.55}" width="${w}" height="${8 * k}" fill="${aclarar(crema, 0.3)}"/>` +
    `<path d="M${x - w / 2} ${y - h + 4 * k} q${w / 8} ${16 * k} ${w / 4} 0 t${w / 4} 0 t${w / 4} 0 t${w / 4} 0 v${-12 * k} h${-w} z" fill="${crema}"/>` +
    `<circle cx="${x}" cy="${y - h - 10 * k}" r="${9 * k}" fill="#D9473F"/>`
  );
}
function cupcake(x: number, y: number, k: number, crema: string): string {
  return (
    `<path d="M${x - 26 * k} ${y - 44 * k} h${52 * k} l${-8 * k} ${44 * k} h${-36 * k} z" fill="#E8B04A"/>` +
    `<path d="M${x - 10 * k} ${y - 44 * k} v${44 * k} M${x + 6 * k} ${y - 44 * k} v${44 * k}" stroke="#C48A3E" stroke-width="${3 * k}"/>` +
    `<path d="M${x - 32 * k} ${y - 42 * k} q0 ${-30 * k} ${32 * k} ${-34 * k} q${32 * k} ${4 * k} ${32 * k} ${34 * k} z" fill="${crema}"/>` +
    `<circle cx="${x + 4 * k}" cy="${y - 80 * k}" r="${7 * k}" fill="#D9473F"/>`
  );
}
function dona(x: number, y: number, k: number, glaseado: string): string {
  return `<ellipse cx="${x}" cy="${y - 20 * k}" rx="${36 * k}" ry="${22 * k}" fill="#D9A15E"/><ellipse cx="${x}" cy="${y - 24 * k}" rx="${32 * k}" ry="${17 * k}" fill="${glaseado}"/><ellipse cx="${x}" cy="${y - 24 * k}" rx="${10 * k}" ry="${5 * k}" fill="#B57A3E"/>`;
}
const CREMAS = ["#F7D7E3", "#FBE7B0", "#D7EEDC", "#F2C9E0", "#FFFFFF", "#E8D3F2"];

// Frascos de belleza (sin letras): tarros con tapa, botellas con dispensador,
// tubos y goteros, en tonos pastel.
const TONOS_BELLEZA = ["#F2B8C6", "#F7E1D7", "#CDE7E0", "#E3D5F2", "#FBE3B5", "#F4C7A9", "#FFFFFF", "#D8E9F7"];
function frascosBelleza(s: string[], x0: number, x1: number, yBase: number, semilla: number) {
  let x = x0 + 12;
  let i = semilla;
  while (x < x1 - 60) {
    const col = TONOS_BELLEZA[(i * 3) % TONOS_BELLEZA.length];
    const tapa = ["#C9A646", "#2F2A3A", "#FFFFFF", "#E86A9A"][i % 4];
    const tipo = i % 4;
    if (tipo === 0) {
      // Tarro bajo con tapa.
      s.push(`<rect x="${x}" y="${yBase - 50}" width="70" height="50" rx="10" fill="${col}"/><rect x="${x - 4}" y="${yBase - 66}" width="78" height="20" rx="6" fill="${tapa}"/><rect x="${x + 10}" y="${yBase - 36}" width="50" height="16" rx="5" fill="${aclarar(col, 0.5)}"/>`);
      x += 86;
    } else if (tipo === 1) {
      // Botella con dispensador.
      s.push(`<rect x="${x}" y="${yBase - 96}" width="46" height="96" rx="12" fill="${col}"/><rect x="${x + 16}" y="${yBase - 122}" width="14" height="28" fill="${tapa}"/><rect x="${x + 16}" y="${yBase - 126}" width="30" height="10" rx="4" fill="${tapa}"/><rect x="${x + 8}" y="${yBase - 70}" width="30" height="34" rx="5" fill="${aclarar(col, 0.5)}"/>`);
      x += 64;
    } else if (tipo === 2) {
      // Tubo parado (tapa abajo).
      s.push(`<path d="M${x} ${yBase - 110} h40 l-6 86 h-28 z" fill="${col}"/><rect x="${x + 4}" y="${yBase - 26}" width="32" height="26" rx="5" fill="${tapa}"/>`);
      x += 56;
    } else {
      // Gotero (vidrio ámbar).
      s.push(`<rect x="${x}" y="${yBase - 64}" width="40" height="64" rx="10" fill="#C98A4A" opacity="0.9"/><rect x="${x + 10}" y="${yBase - 80}" width="20" height="18" fill="#2F2A3A"/><ellipse cx="${x + 20}" cy="${yBase - 90}" rx="12" ry="14" fill="#2F2A3A"/>`);
      x += 56;
    }
    i++;
  }
}

function puertaVidrio(s: string[], x: number, ancho: number, colorMarco: string) {
  const y = 300;
  s.push(`<rect x="${x - 18}" y="${y - 18}" width="${ancho + 36}" height="${Y_PARED - y + 18}" rx="8" fill="${colorMarco}"/>`);
  s.push(`<rect x="${x}" y="${y}" width="${ancho}" height="${Y_PARED - y}" fill="#BFE3F2"/>`);
  s.push(`<path d="M${x + 30} ${y + 40} l60 -40 M${x + 30} ${y + 120} l120 -100" stroke="#FFFFFF" stroke-width="16" opacity="0.6"/>`);
  s.push(`<rect x="${x + ancho / 2 - 7}" y="${y}" width="14" height="${Y_PARED - y}" fill="${colorMarco}"/><rect x="${x + ancho / 2 + 22}" y="${y + 360}" width="14" height="70" rx="6" fill="#E8C34A"/>`);
  s.push(`<path d="M${x + ancho / 2 - 26} ${y - 26} q26 -40 52 0 z" fill="#E8C34A"/>`);
}

function pisoAjedrez(s: string[], a: string, b: string) {
  s.push(`<rect x="0" y="${Y_PARED}" width="${W}" height="${H - Y_PARED}" fill="${a}"/>`);
  const filas = [Y_PARED, 1100, 1180, 1280, 1400, H];
  // Ajedrez parejo (las filas crecen hacia adelante: perspectiva suave).
  const paso = 200;
  for (let f = 0; f < filas.length - 1; f++) for (let x = 0, k = 0; x < W; x += paso, k++) if ((k + f) % 2 === 0) s.push(`<rect x="${x}" y="${filas[f]}" width="${paso}" height="${filas[f + 1] - filas[f]}" fill="${b}"/>`);
}

// Lámpara colgante (la pantalla; la luz de noche la pone la capa de noche).
function lamparaColgante(x: number, largo: number, color: string): string {
  return `<rect x="${x - 3}" y="0" width="6" height="${largo}" fill="#5E5A66"/><path d="M${x - 70} ${largo + 70} q0 -70 70 -70 q70 0 70 70 z" fill="${color}"/><rect x="${x - 70}" y="${largo + 64}" width="140" height="10" rx="5" fill="${oscurecer(color, 0.2)}"/><ellipse cx="${x}" cy="${largo + 76}" rx="26" ry="12" fill="#FFF4D6"/>`;
}
// Dónde están las lámparas de cada lugar (la capa de noche las enciende).
export const LAMPARAS: Partial<Record<Fondo, { x: number; y: number }[]>> = {
  pasteleria: [{ x: 760, y: 216 }, { x: 1160, y: 216 }, { x: 1560, y: 216 }],
  tienda_belleza: [{ x: 900, y: 186 }, { x: 1500, y: 186 }],
};

// ---------- Pastelería (por dentro) ----------
export function svgPasteleria(pared: Pared): ParteSvg {
  const c = PAREDES[pared];
  const s: string[] = [];
  s.push(`<rect x="0" y="0" width="${W}" height="${Y_PARED}" fill="${c}"/>`);
  // Enchape de baldosas abajo (blanco y rosado) y su remate.
  s.push(`<rect x="0" y="${Y_PARED - 300}" width="${W}" height="300" fill="#FBF4EF"/>`);
  for (let x = 0; x < W; x += 60) for (let y = Y_PARED - 300; y < Y_PARED; y += 60) if (((x + y) / 60) % 2 === 0) s.push(`<rect x="${x}" y="${y}" width="60" height="60" fill="#F7DDE4"/>`);
  s.push(`<rect x="0" y="${Y_PARED - 312}" width="${W}" height="16" fill="${oscurecer(c, 0.18)}"/>`);
  pisoAjedrez(s, "#F3E6DC", "#E2CBBE");
  // Toldo festoneado arriba.
  s.push(`<rect x="0" y="0" width="${W}" height="34" fill="#E86A9A"/>`);
  for (let x = 0; x < W; x += 110) s.push(`<path d="M${x} 34 q55 60 110 0 z" fill="${x % 220 === 0 ? "#E86A9A" : "#FFFFFF"}"/>`);
  puertaVidrio(s, PUERTA_TANDA3 - 130, 260, "#8A4A5A");
  // Dos repisas con tortas, cupcakes y donas.
  for (const [k, y] of [[0, 420], [1, 640]] as const) {
    s.push(`<rect x="600" y="${y}" width="980" height="18" rx="6" fill="#B07A52"/><rect x="620" y="${y + 18}" width="20" height="40" fill="#8A5A36"/><rect x="1540" y="${y + 18}" width="20" height="40" fill="#8A5A36"/>`);
    let x = 670;
    for (let i = 0; i < 7; i++) {
      const t = (i + k) % 3;
      if (t === 0) s.push(tortaMini(x + 40, y, 0.95, CREMAS[(i + k * 2) % CREMAS.length]));
      else if (t === 1) s.push(cupcake(x + 10, y, 1, CREMAS[(i * 3 + k) % CREMAS.length]) + cupcake(x + 70, y, 1, CREMAS[(i * 3 + k + 2) % CREMAS.length]));
      else s.push(dona(x + 30, y, 1, CREMAS[(i + 1) % CREMAS.length]) + dona(x + 100, y, 0.9, "#8A5A36"));
      x += 130;
    }
  }
  // Horno empotrado (acero, dos puertas con vidrio) a la derecha.
  s.push(`<rect x="1680" y="360" width="420" height="${Y_PARED - 360}" rx="14" fill="#AEB4BC"/><rect x="1680" y="360" width="420" height="40" rx="10" fill="#8E949C"/>`);
  for (const y of [430, 690]) s.push(`<rect x="1712" y="${y}" width="356" height="220" rx="12" fill="#7E848C"/><rect x="1740" y="${y + 30}" width="300" height="130" rx="10" fill="#3B3F48"/><rect x="1740" y="${y + 176}" width="300" height="16" rx="8" fill="#D9DDE2"/>`);
  for (let i = 0; i < 4; i++) s.push(`<circle cx="${1740 + i * 100}" cy="380" r="12" fill="#3B3F48"/>`);
  // Lámparas colgantes.
  for (const l of LAMPARAS.pasteleria!) s.push(lamparaColgante(l.x, l.y - 76, "#E86A9A"));
  s.push(`<rect x="0" y="${Y_PARED}" width="${W}" height="22" fill="rgba(60,40,20,0.15)"/>`);
  return parte(W, H, s.join(""));
}

// ---------- Tienda de belleza (por dentro) ----------
export function svgTiendaBelleza(pared: Pared): ParteSvg {
  const c = PAREDES[pared];
  const s: string[] = [];
  s.push(`<rect x="0" y="0" width="${W}" height="${Y_PARED}" fill="${c}"/>`);
  s.push(`<rect x="0" y="${Y_PARED - 110}" width="${W}" height="110" fill="${oscurecer(c, 0.08)}"/>`);
  // Piso de madera clara en tablas.
  s.push(`<rect x="0" y="${Y_PARED}" width="${W}" height="${H - Y_PARED}" fill="#E9D3BA"/>`);
  for (const y of [1100, 1190, 1300, 1420]) s.push(`<rect x="0" y="${y}" width="${W}" height="4" fill="#D2B596"/>`);
  for (let x = 0; x < W; x += 260) s.push(`<rect x="${x}" y="${Y_PARED}" width="4" height="${H - Y_PARED}" fill="#D2B596" opacity="0.6"/>`);
  puertaVidrio(s, PUERTA_TANDA3 - 130, 260, "#C9A646");
  // Estantería blanca de cremas y frascos (con arco arriba).
  const e = { x: 600, y: 150, w: 980, h: 880 };
  s.push(`<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="40" fill="#FFFFFF"/><rect x="${e.x + 20}" y="${e.y + 20}" width="${e.w - 40}" height="${e.h - 40}" rx="30" fill="${aclarar(c, 0.45)}"/>`);
  for (let r = 1; r <= 4; r++) {
    const yr = e.y + 20 + ((e.h - 40) * r) / 4;
    frascosBelleza(s, e.x + 30, e.x + e.w - 30, yr - 8, r * 3);
    s.push(`<rect x="${e.x + 20}" y="${yr - 10}" width="${e.w - 40}" height="14" rx="6" fill="#E9E2DA"/>`);
  }
  // Espejo redondo con bombillos y una planta.
  s.push(`<circle cx="1860" cy="420" r="190" fill="#C9A646"/><circle cx="1860" cy="420" r="168" fill="#DCEFF6"/><path d="M1780 330 l70 -60 M1770 420 l130 -120" stroke="#FFFFFF" stroke-width="16" opacity="0.7"/>`);
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * 2 * i) / 10;
    s.push(`<circle cx="${1860 + Math.cos(a) * 190}" cy="${420 + Math.sin(a) * 190}" r="16" fill="#FFF4D6"/>`);
  }
  s.push(`<rect x="1800" y="${Y_PARED - 170}" width="120" height="150" rx="16" fill="#F2B8C6"/>`);
  for (const [dx, a] of [[-50, -30], [0, 0], [50, 30], [-20, -12], [24, 14]] as const) s.push(`<ellipse cx="${1860 + dx}" cy="${Y_PARED - 250}" rx="26" ry="90" fill="#3FA66B" transform="rotate(${a} ${1860 + dx} ${Y_PARED - 180})"/>`);
  for (const l of LAMPARAS.tienda_belleza!) s.push(lamparaColgante(l.x, l.y - 76, "#F7E1D7"));
  s.push(`<rect x="0" y="${Y_PARED}" width="${W}" height="22" fill="rgba(60,40,20,0.15)"/>`);
  return parte(W, H, s.join(""));
}

// ---------- Objetos de la tanda 3 ----------
export const VITRINA_POSTRES = { ancho: 640, alto: 560 } as const;
export function svgVitrinaPostres(): ParteSvg {
  const { ancho: w, alto: h } = VITRINA_POSTRES;
  const mad = "#E8D3C4";
  const s: string[] = [`<ellipse cx="${w / 2}" cy="${h - 6}" rx="${w / 2 - 10}" ry="10" fill="rgba(20,16,30,0.22)"/>`];
  // Base, vidrio curvo y dos repisas con postres.
  s.push(`<rect x="10" y="${h * 0.62}" width="${w - 20}" height="${h * 0.38 - 10}" rx="10" fill="${mad}"/><rect x="30" y="${h * 0.67}" width="${w - 60}" height="${h * 0.26}" rx="10" fill="${aclarar(mad, 0.4)}"/>`);
  s.push(`<rect x="10" y="${h * 0.62 - 8}" width="${w - 20}" height="16" rx="6" fill="#E86A9A"/>`);
  s.push(`<path d="M20 ${h * 0.62} V90 Q20 20 110 20 H${w - 20} V${h * 0.62} Z" fill="#DFF2FA" opacity="0.5"/>`);
  for (const y of [190, h * 0.62 - 8]) s.push(`<rect x="26" y="${y}" width="${w - 52}" height="8" fill="#FFFFFF" opacity="0.9"/>`);
  s.push(tortaMini(130, 190, 1, "#F7D7E3") + cupcake(260, 190, 1, "#FBE7B0") + cupcake(330, 190, 1, "#D7EEDC") + tortaMini(480, 190, 1, "#E8D3F2", "#8A5A36"));
  s.push(dona(110, h * 0.62 - 8, 1, "#F2C9E0") + dona(190, h * 0.62 - 8, 1, "#8A5A36") + tortaMini(330, h * 0.62 - 8, 1.1, "#FFFFFF") + cupcake(470, h * 0.62 - 8, 1, "#F7D7E3") + cupcake(540, h * 0.62 - 8, 1, "#E8D3F2"));
  s.push(`<path d="M60 60 l70 -30 M60 130 l150 -80" stroke="#FFFFFF" stroke-width="12" opacity="0.6"/>`);
  return parte(w, h, s.join(""));
}

export const HORNO = { ancho: 460, alto: 640, ventana: { x: 70, y: 150, ancho: 320, alto: 170 } } as const;
export function svgHorno(): ParteSvg {
  const { ancho: w, alto: h, ventana: v } = HORNO;
  const s = [
    `<ellipse cx="${w / 2}" cy="${h - 6}" rx="${w / 2 - 10}" ry="10" fill="rgba(20,16,30,0.22)"/>`,
    `<rect x="20" y="20" width="${w - 40}" height="${h - 50}" rx="18" fill="#B5BAC1"/>`,
    `<rect x="${w - 110}" y="20" width="90" height="${h - 50}" rx="16" fill="#9EA4AC"/>`,
    `<rect x="20" y="20" width="${w - 40}" height="80" rx="16" fill="#8E949C"/>`,
    ...[0, 1, 2].map((i) => `<circle cx="${90 + i * 90}" cy="60" r="18" fill="#3B3F48"/><rect x="${88 + i * 90}" y="44" width="4" height="16" fill="#D9DDE2"/>`),
    `<rect x="${v.x - 20}" y="${v.y - 20}" width="${v.ancho + 40}" height="${v.alto + 60}" rx="14" fill="#7E848C"/>`,
    `<rect x="${v.x}" y="${v.y}" width="${v.ancho}" height="${v.alto}" rx="10" fill="#3B3F48"/>`,
    `<rect x="${v.x + 30}" y="${v.y + v.alto - 50}" width="${v.ancho - 60}" height="8" fill="#5A5F68"/>`,
    tortaMini(v.x + v.ancho / 2, v.y + v.alto - 50, 0.9, "#FBE7B0"),
    `<rect x="${v.x}" y="${v.y + v.alto + 14}" width="${v.ancho}" height="18" rx="9" fill="#D9DDE2"/>`,
    `<rect x="${v.x - 20}" y="${v.y + v.alto + 80}" width="${v.ancho + 40}" height="${h - v.y - v.alto - 140}" rx="14" fill="#9EA4AC"/>`,
    `<rect x="40" y="${h - 40}" width="40" height="30" fill="#5A5F68"/><rect x="${w - 80}" y="${h - 40}" width="40" height="30" fill="#5A5F68"/>`,
  ];
  return parte(w, h, s.join(""));
}
// La luz cálida del horno encendido (encima de la ventana).
export function svgHornoLuz(): ParteSvg {
  const { ventana: v } = HORNO;
  const defs = `<radialGradient id="g" cx="50%" cy="60%" r="65%"><stop offset="0" stop-color="#FFE29A" stop-opacity="0.95"/><stop offset="1" stop-color="#F08A3C" stop-opacity="0.75"/></radialGradient>`;
  return parte(v.ancho, v.alto, `<rect width="${v.ancho}" height="${v.alto}" rx="10" fill="url(#g)"/>${tortaMini(v.ancho / 2, v.alto - 50, 0.9, "#FBE7B0")}`, { x: 0, y: 0 }, defs);
}

export const POSTRE = { ancho: 120, alto: 150 } as const;
export function svgPostre(): ParteSvg {
  return parte(POSTRE.ancho, POSTRE.alto, cupcake(60, 146, 1.6, "#F7D7E3"), { x: 60, y: 90 });
}
export const CREMA = { ancho: 140, alto: 130 } as const;
export function svgCrema(): ParteSvg {
  const s = `<rect x="14" y="44" width="112" height="82" rx="18" fill="#F2B8C6"/><rect x="74" y="44" width="52" height="82" rx="16" fill="${oscurecer("#F2B8C6", 0.08)}"/><rect x="6" y="14" width="128" height="38" rx="10" fill="#C9A646"/><rect x="34" y="66" width="72" height="34" rx="8" fill="#FFFFFF" opacity="0.85"/><circle cx="70" cy="83" r="9" fill="#E86A9A"/>`;
  return parte(CREMA.ancho, CREMA.alto, s, { x: 70, y: 70 });
}
export const LABIAL = { ancho: 70, alto: 170 } as const;
export function svgLabial(): ParteSvg {
  const s = `<rect x="12" y="90" width="46" height="76" rx="8" fill="#2F2A3A"/><rect x="12" y="82" width="46" height="16" rx="4" fill="#C9A646"/><rect x="18" y="40" width="34" height="46" fill="#C9A646"/><path d="M20 42 V14 L50 2 V42 Z" fill="#C2185B"/><path d="M38 6 L50 2 V42 H38 Z" fill="#9C1450"/>`;
  return parte(LABIAL.ancho, LABIAL.alto, s, { x: 35, y: 110 });
}

export const TOCADOR = { ancho: 600, alto: 760, mesa: 0.6 } as const;
function tocador(encendido: boolean): ParteSvg {
  const { ancho: w, alto: h } = TOCADOR;
  const ym = h * TOCADOR.mesa;
  const mad = "#F4EFE4";
  const s: string[] = [`<ellipse cx="${w / 2}" cy="${h - 6}" rx="${w / 2 - 20}" ry="10" fill="rgba(20,16,30,0.22)"/>`];
  // Espejo con marco y bombillos.
  s.push(`<rect x="80" y="10" width="${w - 160}" height="${ym - 30}" rx="24" fill="#C9A646"/><rect x="104" y="34" width="${w - 208}" height="${ym - 78}" rx="16" fill="#DCEFF6"/>`);
  s.push(`<path d="M140 120 l80 -60 M140 220 l160 -130" stroke="#FFFFFF" stroke-width="16" opacity="0.7"/>`);
  for (let i = 0; i < 5; i++) for (const x of [80, w - 80]) {
    const y = 50 + i * ((ym - 110) / 4);
    s.push(`<circle cx="${x}" cy="${y}" r="20" fill="${encendido ? "#FFF6C8" : "#EFE6D2"}"/>`);
    if (encendido) s.push(`<circle cx="${x}" cy="${y}" r="34" fill="#FFF1A8" opacity="0.45"/>`);
  }
  // Mesa con cajón y patas.
  s.push(`<rect x="20" y="${ym}" width="${w - 40}" height="34" rx="10" fill="${oscurecer(mad, 0.08)}"/><rect x="40" y="${ym + 34}" width="${w - 80}" height="110" rx="8" fill="${mad}"/><rect x="${w / 2 - 50}" y="${ym + 80}" width="100" height="14" rx="7" fill="#C9A646"/>`);
  s.push(`<rect x="50" y="${ym + 144}" width="26" height="${h - ym - 150}" fill="${oscurecer(mad, 0.2)}"/><rect x="${w - 76}" y="${ym + 144}" width="26" height="${h - ym - 150}" fill="${oscurecer(mad, 0.2)}"/>`);
  return parte(w, h, s.join(""));
}
export const svgTocador = () => tocador(false);
export const svgTocadorEncendido = () => tocador(true);

export const ARO_DE_LUZ = { ancho: 440, alto: 1000, aro: { cx: 220, cy: 220, r: 170 } } as const;
function aro(encendido: boolean): ParteSvg {
  const { ancho: w, alto: h, aro: a } = ARO_DE_LUZ;
  const s: string[] = [`<ellipse cx="${w / 2}" cy="${h - 8}" rx="150" ry="12" fill="rgba(20,16,30,0.22)"/>`];
  // Trípode y poste.
  s.push(`<path d="M${w / 2} ${h - 250} L${w / 2 - 130} ${h - 10} M${w / 2} ${h - 250} L${w / 2 + 130} ${h - 10} M${w / 2} ${h - 250} L${w / 2} ${h - 10}" stroke="#2F2A3A" stroke-width="14" stroke-linecap="round"/>`);
  s.push(`<rect x="${w / 2 - 9}" y="${a.cy + a.r}" width="18" height="${h - 250 - a.cy - a.r}" fill="#3B3F48"/>`);
  if (encendido) s.push(`<circle cx="${a.cx}" cy="${a.cy}" r="${a.r + 50}" fill="#FFF6D8" opacity="0.35"/>`);
  s.push(`<circle cx="${a.cx}" cy="${a.cy}" r="${a.r}" fill="none" stroke="#3B3F48" stroke-width="54"/>`);
  s.push(`<circle cx="${a.cx}" cy="${a.cy}" r="${a.r}" fill="none" stroke="${encendido ? "#FFFDF0" : "#D9D4C8"}" stroke-width="34"/>`);
  // Celular en el centro del aro.
  s.push(`<rect x="${a.cx - 34}" y="${a.cy - 60}" width="68" height="120" rx="12" fill="#22252B"/><rect x="${a.cx - 28}" y="${a.cy - 50}" width="56" height="98" rx="6" fill="#7FC4F0"/>`);
  return parte(w, h, s.join(""));
}
export const svgAroDeLuz = () => aro(false);
export const svgAroDeLuzEncendido = () => aro(true);

// Celular en trípode, grabando. pantalla: dónde va el punto rojo y de
// dónde salen los corazones (coordenadas del dibujo).
export const TRIPODE = { ancho: 300, alto: 900, pantalla: { x: 150, y: 150 } } as const;
export function svgTripode(): ParteSvg {
  const { ancho: w, alto: h } = TRIPODE;
  const s = [
    `<ellipse cx="${w / 2}" cy="${h - 8}" rx="120" ry="10" fill="rgba(20,16,30,0.22)"/>`,
    `<path d="M${w / 2} ${h - 300} L${w / 2 - 110} ${h - 10} M${w / 2} ${h - 300} L${w / 2 + 110} ${h - 10} M${w / 2} ${h - 300} L${w / 2 + 10} ${h - 10}" stroke="#2F2A3A" stroke-width="12" stroke-linecap="round"/>`,
    `<rect x="${w / 2 - 8}" y="250" width="16" height="${h - 550}" fill="#3B3F48"/>`,
    `<rect x="${w / 2 - 40}" y="236" width="80" height="22" rx="8" fill="#2F2A3A"/>`,
    // Celular apaisado: la cámara mira hacia el frente.
    `<rect x="${w / 2 - 70}" y="40" width="140" height="210" rx="18" fill="#22252B"/><rect x="${w / 2 - 60}" y="52" width="120" height="186" rx="10" fill="#7FC4F0"/>`,
    `<circle cx="${w / 2}" cy="${TRIPODE.pantalla.y - 30}" r="26" fill="#FFFFFF" opacity="0.85"/><rect x="${w / 2 - 40}" y="${TRIPODE.pantalla.y + 4}" width="80" height="50" rx="20" fill="#FFFFFF" opacity="0.85"/>`,
  ];
  return parte(w, h, s.join(""));
}
// Corazón y seguidor que flotan (lo que sube del celular que graba).
export const FLOTANTE = { ancho: 90, alto: 90 } as const;
export function svgCorazonFlotante(): ParteSvg {
  return parte(90, 90, `<path d="M45 82 C-6 48 6 6 45 26 C84 6 96 48 45 82 Z" fill="#E8475F"/><ellipse cx="30" cy="34" rx="10" ry="7" fill="#FFFFFF" opacity="0.5"/>`, { x: 45, y: 45 });
}
export function svgSeguidorFlotante(): ParteSvg {
  return parte(90, 90, `<circle cx="45" cy="45" r="43" fill="#534AB7"/><circle cx="38" cy="34" r="14" fill="#FFFFFF"/><path d="M14 70 q24 -30 48 0 z" fill="#FFFFFF"/><rect x="62" y="38" width="20" height="6" rx="3" fill="#FFFFFF"/><rect x="69" y="31" width="6" height="20" rx="3" fill="#FFFFFF"/>`, { x: 45, y: 45 });
}

// Dinero sin cifras ni símbolos: solo formas y colores.
export const BILLETES = { ancho: 200, alto: 120 } as const;
export function svgBilletes(): ParteSvg {
  const { ancho: w, alto: h } = BILLETES;
  const s: string[] = [];
  for (let i = 0; i < 4; i++) s.push(`<rect x="${10 + i * 3}" y="${50 - i * 10}" width="${w - 30}" height="${h - 60}" rx="8" fill="${i % 2 ? "#6FBF73" : "#5DAF62"}" transform="rotate(${-6 + i * 3} ${w / 2} ${h / 2})"/>`);
  s.push(`<rect x="22" y="22" width="${w - 50}" height="${h - 60}" rx="8" fill="#7DCB82"/><circle cx="${w / 2 - 4}" cy="${h / 2 - 8}" r="20" fill="#A8E0AB"/><rect x="36" y="34" width="22" height="34" rx="4" fill="#A8E0AB"/><rect x="${w - 70}" y="34" width="22" height="34" rx="4" fill="#A8E0AB"/>`);
  // Banda de papel.
  s.push(`<rect x="${w / 2 - 22}" y="14" width="44" height="${h - 40}" rx="4" fill="#F2E6B8"/>`);
  return parte(w, h, s.join(""), { x: w / 2, y: h / 2 });
}
export const MONEDAS = { ancho: 180, alto: 110 } as const;
function moneda(x: number, y: number, r: number): string {
  return `<ellipse cx="${x}" cy="${y + 6}" rx="${r}" ry="${r * 0.4}" fill="#B8860B"/><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.4}" fill="#F2C230"/><ellipse cx="${x}" cy="${y}" rx="${r * 0.6}" ry="${r * 0.22}" fill="none" stroke="#D9A520" stroke-width="4"/>`;
}
export function svgMonedas(): ParteSvg {
  const s = [moneda(50, 90, 40), moneda(130, 92, 40), moneda(90, 82, 40), moneda(70, 66, 38), moneda(112, 58, 38), moneda(92, 40, 36)];
  return parte(MONEDAS.ancho, MONEDAS.alto, s.join(""), { x: 90, y: 70 });
}
export const MONEDA_SUELTA = { ancho: 80, alto: 50 } as const;
export function svgMonedaSuelta(): ParteSvg {
  return parte(80, 50, moneda(40, 22, 36), { x: 40, y: 25 });
}
export const BILLETERA = { ancho: 240, alto: 150 } as const;
export function svgBilletera(): ParteSvg {
  const { ancho: w, alto: h } = BILLETERA;
  const cuero = "#8A5A36";
  const s: string[] = [
    // Abierta (las dos mitades) y vacía: el bolsillo de los billetes, oscuro.
    `<rect x="4" y="6" width="${w - 8}" height="${h - 12}" rx="16" fill="${cuero}"/>`,
    `<rect x="${w / 2}" y="6" width="${w / 2 - 4}" height="${h - 12}" rx="16" fill="${oscurecer(cuero, 0.1)}"/>`,
    `<rect x="16" y="18" width="${w - 32}" height="26" rx="8" fill="${oscurecer(cuero, 0.45)}"/>`,
    `<rect x="${w / 2 - 3}" y="6" width="6" height="${h - 12}" fill="${oscurecer(cuero, 0.3)}"/>`,
  ];
  // Ranuras de tarjetas (vacías) en cada mitad.
  for (const x0 of [18, w / 2 + 12]) for (let i = 0; i < 3; i++) s.push(`<path d="M${x0} ${64 + i * 24} q${(w / 2 - 30) / 2} 12 ${w / 2 - 30} 0" stroke="${aclarar(cuero, 0.25)}" stroke-width="6" fill="none"/>`);
  s.push(`<rect x="10" y="12" width="${w - 20}" height="${h - 24}" rx="12" fill="none" stroke="${aclarar(cuero, 0.3)}" stroke-width="3" stroke-dasharray="9 7"/>`);
  return parte(w, h, s.join(""), { x: w / 2, y: h / 2 });
}
export const CAJA_REGISTRADORA = { ancho: 320, alto: 280, cajon: { x: 30, y: 210, ancho: 260, alto: 60 } } as const;
export function svgCajaRegistradora(): ParteSvg {
  const { ancho: w, alto: h, cajon } = CAJA_REGISTRADORA;
  const col = "#4A7FC1";
  const s = [
    // Pantallita (sin cifras), teclado y cuerpo.
    `<rect x="${w / 2 - 40}" y="0" width="80" height="60" rx="8" fill="#2F2A3A"/><rect x="${w / 2 - 30}" y="10" width="60" height="30" rx="4" fill="#9FE3B0"/>`,
    `<path d="M20 80 Q20 60 40 60 H${w - 40} Q${w - 20} 60 ${w - 20} 80 L${w - 4} ${cajon.y} H4 Z" fill="${col}"/>`,
    `<path d="M${w / 2 + 40} 60 H${w - 40} Q${w - 20} 60 ${w - 20} 80 L${w - 4} ${cajon.y} H${w / 2 + 60} Z" fill="${oscurecer(col, 0.12)}"/>`,
    ...Array.from({ length: 12 }, (_, i) => `<rect x="${60 + (i % 4) * 52}" y="${90 + Math.floor(i / 4) * 36}" width="38" height="24" rx="6" fill="${i % 4 === 3 ? "#F2C230" : "#F4EFE4"}"/>`),
    `<rect x="${cajon.x - 10}" y="${cajon.y}" width="${cajon.ancho + 20}" height="${cajon.alto + 6}" rx="8" fill="${oscurecer(col, 0.25)}"/>`,
    `<rect x="${w / 2 - 24}" y="${cajon.y + 24}" width="48" height="10" rx="5" fill="#D9DDE2"/>`,
  ];
  return parte(w, h, s.join(""));
}
// El cajón abierto (con billetes adentro, sin cifras): sale hacia adelante.
export function svgCajonRegistradora(): ParteSvg {
  const { cajon } = CAJA_REGISTRADORA;
  const w = cajon.ancho + 20;
  const hh = cajon.alto + 30;
  const s = `<rect x="0" y="0" width="${w}" height="${hh}" rx="8" fill="#2F4A6E"/>${[0, 1, 2, 3].map((i) => `<rect x="${16 + i * 60}" y="8" width="50" height="34" rx="4" fill="${i % 2 ? "#6FBF73" : "#7DCB82"}"/>`).join("")}<rect x="0" y="${hh - 30}" width="${w}" height="30" rx="8" fill="#3A5F8E"/><rect x="${w / 2 - 24}" y="${hh - 22}" width="48" height="10" rx="5" fill="#D9DDE2"/>`;
  return parte(w, hh, s);
}
export const CANECA = { ancho: 220, alto: 300, boca: { x: 110, y: 40 } } as const;
export function svgCaneca(): ParteSvg {
  const { ancho: w, alto: h } = CANECA;
  const col = "#5E8C6A";
  const s = [
    `<ellipse cx="${w / 2}" cy="${h - 6}" rx="${w / 2 - 20}" ry="10" fill="rgba(20,16,30,0.22)"/>`,
    `<path d="M30 56 H${w - 30} L${w - 46} ${h - 10} H46 Z" fill="${col}"/>`,
    `<path d="M${w / 2 + 20} 56 H${w - 30} L${w - 46} ${h - 10} H${w / 2 + 10} Z" fill="${oscurecer(col, 0.14)}"/>`,
    ...[0, 1, 2].map((i) => `<rect x="${70 + i * 34}" y="90" width="12" height="${h - 130}" rx="6" fill="${oscurecer(col, 0.22)}"/>`),
  ];
  return parte(w, h, s.join(""));
}
// La tapa aparte (se levanta cuando algo cae adentro).
export function svgTapaCaneca(): ParteSvg {
  const w = CANECA.ancho;
  return parte(w, 60, `<rect x="14" y="20" width="${w - 28}" height="30" rx="12" fill="#4C7558"/><rect x="${w / 2 - 30}" y="4" width="60" height="22" rx="10" fill="#3E604A"/>`, { x: 14, y: 50 });
}

// ---------- Noche ----------
// Los vidrios y el cielo de cada lugar, de noche (los fondos se dibujan
// igual y se les cambian estos colores): ventanas y puertas oscuras.
const DE_DIA_A_NOCHE: [string, string][] = [
  ["#BFE3F2", "#24335A"], // vidrio de puertas
  ["#9FD3F2", "#1C2A4E"], // ventanas
  ["#BFE3F7", "#16203F"], // cielo de la calle
];
export function aNoche(svgDia: string, fondo: Fondo): string {
  let s = svgDia;
  for (const [a, b] of DE_DIA_A_NOCHE) s = s.split(a).join(b);
  // Nubes de la calle -> estrellas y luna.
  if (fondo === "calle") {
    s = s.replace(/<ellipse cx="(\d+)" cy="(\d+)" rx="110" ry="34" fill="#FFFFFF" opacity="0.9"\/>/g, "");
    const extra = `<circle cx="1820" cy="120" r="60" fill="#FFF4D6"/><circle cx="1846" cy="104" r="54" fill="#16203F"/>${[[200, 60], [480, 110], [760, 50], [1040, 90], [1320, 40], [1560, 100], [2080, 60]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#FFF4D6"/>`).join("")}`;
    s = s.replace(/(<rect x="0" y="0" width="\d+" height="\d+" fill="#16203F"\/>)/, `$1${extra}`);
  }
  return s;
}
// Lo que alumbra cada lugar de noche (centros de luz cálida, en la isla).
export function lucesDeNoche(fondo: Fondo): { x: number; y: number; r: number }[] {
  const l = LAMPARAS[fondo];
  if (l) return l.map((p) => ({ x: p.x, y: p.y + 40, r: 520 }));
  if (fondo === "calle") return [{ x: 2001, y: 370, r: 640 }, { x: 1100, y: 760, r: 560 }];
  // Sin lámparas dibujadas en el lugar: la luz baja de las del techo (las
  // del entorno, arriba de la isla).
  return [{ x: 600, y: 40, r: 760 }, { x: 1600, y: 40, r: 760 }];
}
// Capa de noche sobre todo el lugar (y su entorno): oscuro azulado, con
// pozos de luz cálida donde hay lámparas y sombras suaves en los bordes.
// Se rasteriza chica (es todo degradé): ESCALA_NOCHE.
export const CAPA_NOCHE = { x: -700, y: -1500, ancho: 3600, alto: 4300 } as const;
export const ESCALA_NOCHE = 0.25;
export function svgCapaNoche(fondo: Fondo): ParteSvg {
  const { x: ox, y: oy, ancho: w, alto: h } = CAPA_NOCHE;
  const luces = lucesDeNoche(fondo);
  const defs =
    `<radialGradient id="hueco"><stop offset="0" stop-color="#000"/><stop offset="0.55" stop-color="#000" stop-opacity="0.75"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="calida"><stop offset="0" stop-color="#FFD58A" stop-opacity="0.5"/><stop offset="0.6" stop-color="#FFB45E" stop-opacity="0.16"/><stop offset="1" stop-color="#FFB45E" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="centro" cx="50%" cy="62%" r="40%"><stop offset="0" stop-color="#000" stop-opacity="0.3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` +
    `<mask id="m"><rect x="0" y="0" width="${w}" height="${h}" fill="#FFF"/>${luces.map((l) => `<circle cx="${l.x - ox}" cy="${l.y - oy}" r="${l.r}" fill="url(#hueco)"/>`).join("")}<rect x="0" y="0" width="${w}" height="${h}" fill="url(#centro)"/></mask>`;
  const cuerpo = `<rect x="0" y="0" width="${w}" height="${h}" fill="#141A3C" opacity="0.66" mask="url(#m)"/>${luces.map((l) => `<circle cx="${l.x - ox}" cy="${l.y - oy}" r="${l.r * 0.9}" fill="url(#calida)"/>`).join("")}`;
  return parte(w, h, cuerpo, { x: 0, y: 0 }, defs);
}

// ---------- Estudio de grabación (tanda 4, 30 nov 2026) ----------
// Pared lisa con una luz suave detrás, fondo de papel que baja y se curva
// al piso, un softbox y una cámara en trípode a la izquierda, un aro de luz
// y una planta a la derecha. Sin puerta: se entra y se sale por el costado.
export const PUERTA_ESTUDIO = 2120;
export function svgEstudio(pared: Pared): ParteSvg {
  const c = PAREDES[pared];
  const s: string[] = [];
  const defs = `<radialGradient id="luzEstudio" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.75"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>`;
  s.push(`<rect x="0" y="0" width="${W}" height="${Y_PARED}" fill="${c}"/>`);
  // Piso de cemento pulido.
  s.push(`<rect x="0" y="${Y_PARED}" width="${W}" height="${H - Y_PARED}" fill="#D9D4DC"/>`);
  for (const y of [1120, 1230, 1370]) s.push(`<rect x="0" y="${y}" width="${W}" height="3" fill="#C6C0CA"/>`);
  // Fondo de papel: barra con el rollo, papel que cae y se curva al piso.
  const papel = aclarar(c, 0.55);
  s.push(`<rect x="560" y="70" width="1080" height="16" rx="8" fill="#3B3F48"/><rect x="580" y="58" width="1040" height="40" rx="20" fill="${oscurecer(papel, 0.06)}"/>`);
  s.push(`<path d="M600 96 H1600 V${Y_PARED} Q1600 ${Y_PARED + 150} 1640 ${Y_PARED + 230} H560 Q600 ${Y_PARED + 150} 600 ${Y_PARED} Z" fill="${papel}"/>`);
  s.push(`<ellipse cx="1100" cy="560" rx="620" ry="520" fill="url(#luzEstudio)"/>`);
  // Izquierda: cámara en trípode y softbox.
  s.push(`<path d="M200 ${Y_PARED + 10} L130 ${Y_PARED + 200} M200 ${Y_PARED + 10} L270 ${Y_PARED + 200} M200 ${Y_PARED + 10} L205 ${Y_PARED + 210}" stroke="#2F2A3A" stroke-width="10" stroke-linecap="round"/><rect x="192" y="640" width="16" height="${Y_PARED - 630}" fill="#3B3F48"/>`);
  s.push(`<rect x="140" y="560" width="130" height="86" rx="12" fill="#2F2A3A"/><circle cx="205" cy="603" r="30" fill="#5A5F68"/><circle cx="205" cy="603" r="16" fill="#9FB8D6"/><rect x="150" y="548" width="34" height="16" rx="4" fill="#2F2A3A"/><circle cx="252" cy="574" r="6" fill="#E53935"/>`);
  s.push(`<path d="M420 ${Y_PARED + 20} L370 ${Y_PARED + 200} M420 ${Y_PARED + 20} L470 ${Y_PARED + 200}" stroke="#2F2A3A" stroke-width="9" stroke-linecap="round"/><rect x="413" y="420" width="14" height="${Y_PARED - 400}" fill="#3B3F48"/>`);
  s.push(`<path d="M330 250 L510 250 L540 430 L300 430 Z" fill="#4A4F57"/><path d="M345 262 L495 262 L522 418 L318 418 Z" fill="#FFFDF4"/>`);
  // Derecha: aro de luz (encendido) y una planta.
  const ax = 1880, ay = 420, ar = 150;
  s.push(`<path d="M${ax} ${Y_PARED - 20} L${ax - 110} ${Y_PARED + 190} M${ax} ${Y_PARED - 20} L${ax + 110} ${Y_PARED + 190} M${ax} ${Y_PARED - 20} L${ax} ${Y_PARED + 200}" stroke="#2F2A3A" stroke-width="10" stroke-linecap="round"/><rect x="${ax - 8}" y="${ay + ar}" width="16" height="${Y_PARED - ay - ar}" fill="#3B3F48"/>`);
  s.push(`<circle cx="${ax}" cy="${ay}" r="${ar + 40}" fill="#FFF6D8" opacity="0.35"/><circle cx="${ax}" cy="${ay}" r="${ar}" fill="none" stroke="#3B3F48" stroke-width="46"/><circle cx="${ax}" cy="${ay}" r="${ar}" fill="none" stroke="#FFFDF0" stroke-width="28"/>`);
  s.push(`<rect x="2050" y="${Y_PARED - 150}" width="110" height="140" rx="14" fill="#C98E62"/>`);
  for (const [dx, a] of [[-40, -28], [0, 0], [40, 28], [-18, -12], [20, 12]] as const) s.push(`<ellipse cx="${2105 + dx}" cy="${Y_PARED - 230}" rx="24" ry="88" fill="#3FA66B" transform="rotate(${a} ${2105 + dx} ${Y_PARED - 160})"/>`);
  s.push(`<rect x="0" y="${Y_PARED}" width="${W}" height="18" fill="rgba(60,40,60,0.12)"/>`);
  return parte(W, H, s.join(""), { x: 0, y: 0 }, defs);
}
