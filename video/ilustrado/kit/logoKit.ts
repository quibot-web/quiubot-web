// El logo de la marca listo para el kit (en el navegador, una vez por reel):
// un PNG en data URI que se incrusta en el SVG del letrero, la bolsa, la
// caja y el estuche (un SVG cargado como imagen no puede pedir recursos de
// afuera; un data URI sí).
//   - Con logo: el de la marca (bajado con CORS), sobre una placa clara;
//     si el logo es claro (blanco sobre transparente), sobre el color del toldo.
//   - Sin logo: el nombre de la marca escrito con su fuente, en un color
//     que se lea sobre el toldo. Sin nombre: null (placa lisa; nunca uno inventado).
import { familiaDeFuente } from "../../fuentes";
import { aUrlLocal } from "../recursosLocales";
import { contrasteColores, tintaSobre, type LogoKit, type VestidoMarca } from "./vestidoMarca";

const MAX_LADO = 640;
export const PLACA_CLARA = "#FBF8F2";

const cache = new Map<string, Promise<LogoKit | null>>();
export function prepararLogoKit(v: VestidoMarca | null | undefined): Promise<LogoKit | null> {
  if (!v || typeof document === "undefined") return Promise.resolve(null);
  const k = JSON.stringify([v.logoUrl, v.nombre, v.fuente, v.colores.toldo, v.colores.acento]);
  let p = cache.get(k);
  if (!p) {
    p = (v.logoUrl ? logoDeImagen(v.logoUrl, v.colores.toldo) : Promise.resolve(null)).then((l) => l ?? nombreEscrito(v)).catch(() => null);
    cache.set(k, p);
  }
  return p;
}

async function logoDeImagen(url: string, toldo: string): Promise<LogoKit | null> {
  const local = await aUrlLocal(url);
  if (!local) return null;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = local;
  await img.decode();
  const k = Math.min(1, MAX_LADO / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  // ¿El logo es claro? (promedio de los píxeles visibles): va sobre el toldo.
  const datos = ctx.getImageData(0, 0, c.width, c.height).data;
  let suma = 0;
  let n = 0;
  for (let i = 0; i < datos.length; i += 16) {
    if (datos[i + 3] < 128) continue;
    suma += (0.2126 * datos[i] + 0.7152 * datos[i + 1] + 0.0722 * datos[i + 2]) / 255;
    n++;
  }
  const claro = n > 0 && suma / n > 0.82;
  return { url: c.toDataURL("image/png"), ancho: c.width, alto: c.height, placa: claro ? toldo : PLACA_CLARA };
}

// El nombre escrito (una o dos líneas, centrado) sobre el color del toldo.
async function nombreEscrito(v: VestidoMarca): Promise<LogoKit | null> {
  const nombre = v.nombre?.trim();
  if (!nombre) return null;
  const familia = familiaDeFuente(v.fuente);
  const peso = v.fuente === "elegante" ? 700 : 800;
  const tam = 120;
  await document.fonts.load(`${peso} ${tam}px "${familia}"`).catch(() => []);
  // El acento de la marca si se lee sobre el toldo (texto grande: >= 3); si no, blanco o tinta.
  const tinta = contrasteColores(v.colores.acento, v.colores.toldo) >= 3 ? v.colores.acento : tintaSobre(v.colores.toldo);
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = `${peso} ${tam}px "${familia}"`;
  const palabras = nombre.split(/\s+/);
  // Dos líneas si el nombre es largo (más de ~12 letras y al menos dos palabras).
  const lineas = nombre.length > 12 && palabras.length > 1 ? [palabras.slice(0, Math.ceil(palabras.length / 2)).join(" "), palabras.slice(Math.ceil(palabras.length / 2)).join(" ")] : [nombre];
  const ancho = Math.ceil(Math.max(...lineas.map((l) => ctx.measureText(l).width))) + 40;
  const altoLinea = tam * 1.12;
  c.width = ancho;
  c.height = Math.ceil(altoLinea * lineas.length + 20);
  ctx.font = `${peso} ${tam}px "${familia}"`;
  ctx.fillStyle = tinta;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lineas.forEach((l, i) => ctx.fillText(l, c.width / 2, 10 + altoLinea * (i + 0.5)));
  return { url: c.toDataURL("image/png"), ancho: c.width, alto: c.height, placa: v.colores.toldo };
}
