// Pinta la portada (disenoPortada) en un lienzo del navegador y la
// devuelve en JPEG (lo que pide Instagram para cover_url). Las fuentes son
// las mismas del reel (archivos locales en /fonts, nunca por red externa).
import { ALTO_PORTADA, ANCHO_PORTADA, type DisenoPortada, type TextoPortada } from "./portada";

const FUENTES = [
  { familia: "Poppins", url: "fonts/Poppins-800.woff2", peso: "800" },
  { familia: "Poppins", url: "fonts/Poppins-900.woff2", peso: "900" },
  { familia: "Bebas Neue", url: "fonts/BebasNeue-400.woff2", peso: "400" },
] as const;

let cargando: Promise<void> | null = null;
export function cargarFuentesPortada(base = "/"): Promise<void> {
  cargando ??= cargarFuentes(base).catch((e) => {
    cargando = null;
    throw e;
  });
  return cargando;
}
async function cargarFuentes(base: string): Promise<void> {
  await Promise.all(
    FUENTES.map(async (f) => {
      const ff = new FontFace(f.familia, `url(${base}${f.url})`, { weight: f.peso });
      await ff.load();
      document.fonts.add(ff);
    }),
  );
}

function cargarImagen(svg: string): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error("no se pudo dibujar una pieza de la portada"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

// Parte el texto en líneas que entren en el ancho, bajando el tamaño hasta que entre en la caja.
export function acomodarTexto(ctx: CanvasRenderingContext2D, t: TextoPortada): { tamano: number; lineas: string[] } {
  const palabras = t.texto.split(/\s+/).filter(Boolean);
  for (let tamano = t.tamanoMax; tamano >= t.tamanoMin; tamano -= 2) {
    ctx.font = `${t.peso} ${tamano}px "${t.familia}"`;
    ctx.letterSpacing = `${(t.espaciado ?? 0) * tamano}px`;
    const lineas: string[] = [];
    let actual = "";
    let cabe = true;
    for (const p of palabras) {
      const prueba = actual ? `${actual} ${p}` : p;
      if (ctx.measureText(prueba).width <= t.caja.ancho) actual = prueba;
      else {
        if (!actual) cabe = false;
        lineas.push(actual || p);
        actual = actual ? p : "";
      }
    }
    if (actual) lineas.push(actual);
    const altoLinea = tamano * (t.familia === "Bebas Neue" ? 0.9 : 1.08);
    if (cabe && lineas.length <= t.lineasMax && lineas.length * altoLinea <= t.caja.alto && lineas.every((l) => ctx.measureText(l).width <= t.caja.ancho)) return { tamano, lineas: equilibrar(ctx, palabras, lineas.length, t.caja.ancho) ?? lineas };
  }
  // No entra ni con la letra mínima (no debería pasar: el texto viene recortado a 5 palabras).
  return { tamano: t.tamanoMin, lineas: equilibrar(ctx, palabras, t.lineasMax, Number.POSITIVE_INFINITY) ?? [t.texto] };
}

// Mismas n líneas, pero parejas (nunca una palabra sola arriba): prueba
// todos los cortes y se queda con el de la línea más larga más corta.
function equilibrar(ctx: CanvasRenderingContext2D, palabras: string[], n: number, ancho: number): string[] | null {
  if (n <= 1 || palabras.length > 12) return null;
  let mejor: { lineas: string[]; max: number } | null = null;
  const cortar = (desde: number, quedan: number, acc: string[]) => {
    if (quedan === 1) {
      const lineas = [...acc, palabras.slice(desde).join(" ")];
      const max = Math.max(...lineas.map((l) => ctx.measureText(l).width));
      if (max <= ancho && (!mejor || max < mejor.max)) mejor = { lineas, max };
      return;
    }
    for (let i = desde + 1; i <= palabras.length - quedan + 1; i++) cortar(i, quedan - 1, [...acc, palabras.slice(desde, i).join(" ")]);
  };
  cortar(0, n, []);
  return (mejor as { lineas: string[] } | null)?.lineas ?? null;
}

export async function dibujarPortada(d: DisenoPortada, lienzo?: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const c = lienzo ?? document.createElement("canvas");
  c.width = ANCHO_PORTADA;
  c.height = ALTO_PORTADA;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = d.fondo;
  ctx.fillRect(0, 0, ANCHO_PORTADA, ALTO_PORTADA);
  ctx.fillStyle = d.halo.color;
  ctx.beginPath();
  ctx.arc(d.halo.cx, d.halo.cy, d.halo.r, 0, Math.PI * 2);
  ctx.fill();
  if (d.franja) {
    ctx.fillStyle = d.franja.color;
    ctx.beginPath();
    ctx.roundRect(d.franja.x, d.franja.y, d.franja.ancho, d.franja.alto, 28);
    ctx.fill();
  }

  for (const t of d.textos) {
    const { tamano, lineas } = acomodarTexto(ctx, t);
    const altoLinea = tamano * (t.familia === "Bebas Neue" ? 0.9 : 1.08);
    const y0 = t.caja.y + (t.caja.alto - lineas.length * altoLinea) / 2;
    ctx.font = `${t.peso} ${tamano}px "${t.familia}"`;
    ctx.letterSpacing = `${(t.espaciado ?? 0) * tamano}px`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lineas.forEach((l, i) => {
      const y = y0 + altoLinea * (i + 0.5) + (t.familia === "Bebas Neue" ? tamano * 0.04 : 0);
      // letterSpacing también agrega aire después de la última letra: se compensa.
      const x = t.caja.x + t.caja.ancho / 2 + (t.espaciado ?? 0) * tamano * 0.5;
      if (t.sombra) {
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.fillText(l, x + tamano * 0.03, y + tamano * 0.04);
      }
      ctx.fillStyle = t.color;
      ctx.fillText(l, x, y);
    });
  }
  ctx.letterSpacing = "0px";

  const [persona, objeto] = await Promise.all([cargarImagen(d.personaje.svg), d.objeto ? cargarImagen(d.objeto.svg) : null]);
  const p = d.personaje.caja;
  ctx.drawImage(persona, p.x, p.y, p.ancho, p.alto);
  if (objeto && d.objeto) {
    const o = d.objeto.caja;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.3)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.drawImage(objeto, o.x, o.y, o.ancho, o.alto);
    ctx.restore();
  }
  return c;
}

export function portadaJpeg(c: HTMLCanvasElement, calidad = 0.9): Promise<Blob> {
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("no se pudo exportar la portada"))), "image/jpeg", calidad));
}
