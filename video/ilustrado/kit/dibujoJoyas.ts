// Tanda joyería (2 dic 2026): anillo, collar, pulsera (manilla) y una
// piedra preciosa genérica, en el mismo estilo plano del kit (formas
// simples, una sombra lateral, un brillo). Sirven para la portada (objeto
// clave del episodio) y para los reels de una marca de joyería.
import { aclarar, oscurecer, type ParteSvg } from "./dibujoPersonaje";

const svg = (ancho: number, alto: number, cuerpo: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">${cuerpo}</svg>`;
const parte = (ancho: number, alto: number, cuerpo: string, ancla = { x: ancho / 2, y: alto / 2 }): ParteSvg => ({ svg: svg(ancho, alto, cuerpo), ancho, alto, ancla });

export const ORO = "#E2B33C";
const ORO_OSCURO = oscurecer(ORO, 0.25);
const ORO_CLARO = aclarar(ORO, 0.45);
export const ESMERALDA = "#1FA46B";
const DIAMANTE = "#BFE7F5";

// Destello de cuatro puntas (el "brilla" de las joyas).
function destello(x: number, y: number, r: number): string {
  return `<path d="M${x} ${y - r} Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y} Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r} Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y} Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r} Z" fill="#FFFFFF"/>`;
}

// Gema tallada vista de frente (corona arriba, pabellón en punta abajo).
function gema(cx: number, cy: number, w: number, color: string): string {
  const h = w * 0.82;
  const yc = cy - h * 0.18; // cintura
  const top = cy - h / 2;
  const s = [
    // pabellón (abajo, en punta)
    `<path d="M${cx - w / 2} ${yc} L${cx + w / 2} ${yc} L${cx} ${cy + h / 2} Z" fill="${oscurecer(color, 0.18)}"/>`,
    `<path d="M${cx} ${yc} L${cx + w / 2} ${yc} L${cx} ${cy + h / 2} Z" fill="${oscurecer(color, 0.32)}"/>`,
    // corona (arriba, trapecio)
    `<path d="M${cx - w / 2} ${yc} L${cx - w * 0.3} ${top} L${cx + w * 0.3} ${top} L${cx + w / 2} ${yc} Z" fill="${color}"/>`,
    `<path d="M${cx - w * 0.3} ${top} L${cx - w * 0.12} ${yc} L${cx + w * 0.12} ${yc} L${cx + w * 0.3} ${top} Z" fill="${aclarar(color, 0.3)}"/>`,
    `<path d="M${cx - w * 0.12} ${yc} L${cx} ${cy + h / 2} L${cx + w * 0.12} ${yc} Z" fill="${aclarar(color, 0.15)}"/>`,
  ];
  return s.join("");
}

export const ANILLO = { ancho: 130, alto: 140 } as const;
export function svgAnillo(): ParteSvg {
  const { ancho: w, alto: h } = ANILLO;
  const cx = w / 2;
  const cy = 92;
  const s = [
    // aro de oro (elipse gruesa), la mitad de atrás más oscura
    `<ellipse cx="${cx}" cy="${cy}" rx="46" ry="38" fill="none" stroke="${ORO_OSCURO}" stroke-width="14"/>`,
    `<path d="M${cx - 46} ${cy} A46 38 0 0 0 ${cx + 46} ${cy}" fill="none" stroke="${ORO}" stroke-width="14"/>`,
    `<path d="M${cx - 34} ${cy + 22} A40 30 0 0 0 ${cx + 10} ${cy + 36}" fill="none" stroke="${ORO_CLARO}" stroke-width="4" stroke-linecap="round"/>`,
    // engaste y piedra
    `<rect x="${cx - 18}" y="${cy - 50}" width="36" height="16" rx="5" fill="${ORO}"/>`,
    gema(cx, cy - 72, 52, DIAMANTE),
    destello(cx + 30, cy - 86, 12),
  ];
  return parte(w, h, s.join(""), { x: cx, y: cy });
}

export const COLLAR = { ancho: 220, alto: 190 } as const;
export function svgCollar(): ParteSvg {
  const { ancho: w, alto: h } = COLLAR;
  const s: string[] = [];
  // Cadena en U: cuentas de oro a lo largo de una curva.
  const n = 17;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const ang = Math.PI * (1 - t);
    const x = w / 2 + Math.cos(ang) * 92;
    const y = 18 + Math.sin(t * Math.PI) * 112;
    s.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="${i % 2 ? ORO : ORO_OSCURO}"/>`);
  }
  // Dije: esmeralda colgando al centro.
  s.push(`<rect x="${w / 2 - 6}" y="126" width="12" height="12" rx="3" fill="${ORO}"/>`);
  s.push(gema(w / 2, 158, 44, ESMERALDA));
  s.push(destello(w / 2 + 26, 140, 10));
  return parte(w, h, s.join(""), { x: w / 2, y: 90 });
}

export const PULSERA = { ancho: 180, alto: 120 } as const;
export function svgPulsera(): ParteSvg {
  const { ancho: w, alto: h } = PULSERA;
  const cx = w / 2;
  const cy = 62;
  const colores = ["#D9473F", "#F2C230", "#3FA66B", "#3F6FD8", "#E86A9A"];
  const s: string[] = [];
  // Manilla de cuentas de colores en perspectiva (las de atrás, más chicas y oscuras).
  const n = 16;
  const cuentas = Array.from({ length: n }, (_, i) => {
    const ang = (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(ang) * 70, y: cy + Math.sin(ang) * 32, adelante: Math.sin(ang) > 0, c: colores[i % colores.length] };
  });
  for (const b of cuentas.filter((b) => !b.adelante)) s.push(`<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="9" fill="${oscurecer(b.c, 0.25)}"/>`);
  for (const b of cuentas.filter((b) => b.adelante)) s.push(`<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="12" fill="${b.c}"/><circle cx="${(b.x - 3).toFixed(1)}" cy="${(b.y - 4).toFixed(1)}" r="3.5" fill="#FFFFFF" opacity="0.6"/>`);
  // Dije de oro adelante.
  s.push(`<circle cx="${cx}" cy="${cy + 44}" r="13" fill="${ORO}"/><circle cx="${cx - 4}" cy="${cy + 40}" r="4" fill="${ORO_CLARO}"/>`);
  return parte(w, h, s.join(""), { x: cx, y: cy });
}

export const PIEDRA_PRECIOSA = { ancho: 150, alto: 130 } as const;
export function svgPiedraPreciosa(): ParteSvg {
  const { ancho: w, alto: h } = PIEDRA_PRECIOSA;
  const s = [gema(w / 2, 70, 120, ESMERALDA), destello(w / 2 + 44, 22, 16), destello(w / 2 - 50, 50, 9)];
  return parte(w, h, s.join(""), { x: w / 2, y: 70 });
}
