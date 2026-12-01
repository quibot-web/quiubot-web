// La noche del kit, en coordenadas de PANTALLA (staging 1 dic 2026, pieza
// 14242121, panadería de noche): la capa de antes era una imagen fija por
// lugar (3600 x 4300 del mundo, ~4700 px en pantalla) y el render del
// navegador la recortó en una línea fija: media pantalla oscura y media de
// día ("cortina incompleta"). Además sus pozos de luz eran tan marcados
// que el borde del pozo se leía como el borde de una cortina.
//
// Ahora la noche es un lienzo del tamaño de la pantalla que se calcula en
// cada cuadro con esta función pura (la misma que usan las pruebas):
// cubre SIEMPRE el cuadro completo, con el mismo nivel en toda la
// pantalla, y las lámparas aclaran en degradé suave (sin borde).
import { ALTO_PANTALLA, ANCHO_PANTALLA, type Encuadre, type Rect } from "../motor/geometria";
import type { Recorrido } from "../motor/recorrido";
import type { Fondo } from "./catalogoKit";
import { lucesDeNoche } from "./dibujoTanda3";

// Oscuro azulado de la noche (mismo color y fuerza que la capa aprobada).
export const COLOR_NOCHE = { r: 20, g: 26, b: 60 } as const;
export const ALFA_NOCHE = 0.66;
// Luz cálida de las lámparas.
const COLOR_CALIDO = { r: 255, g: 213, b: 138 } as const;
const ALFA_CALIDO = 0.42;
// Cuánto aclara una lámpara en su centro (nunca del todo: sin "hueco").
const ACLARA_LAMPARA = 0.7;
// Alivio suave en el centro del lugar (donde pasa la acción).
const ACLARA_CENTRO = 0.25;
// El lienzo se calcula a 1/8 de la pantalla (todo es degradé; el navegador
// lo agranda suavizado): 135 x 240 puntos, ~1 ms por cuadro.
export const REDUCCION_NOCHE = 8;

// Una luz en el mundo: aclara la noche en su radio (y, si es lámpara, la entibia).
export type LuzNoche = { x: number; y: number; r: number; aclara: number; calida: boolean };
export type NocheDelCuadro = { nivel: number; luces: LuzNoche[] };

// Luces de una isla de noche, en coordenadas locales de la isla.
export function lucesDeIsla(fondo: Fondo): LuzNoche[] {
  return [...lucesDeNoche(fondo).map((l) => ({ ...l, aclara: ACLARA_LAMPARA, calida: true })), { x: 1100, y: 1170, r: 1500, aclara: ACLARA_CENTRO, calida: false }];
}

// Nivel de noche según dónde está la cámara: 1 sobre un lugar de noche, 0
// sobre uno de día (y sobre el celular y el cartel, que se cuidan solos);
// entre dos islas, en degradé a lo largo del viaje (anochece o amanece
// mientras la cámara viaja). Igual en toda la pantalla: nunca un borde.
export function nivelDeNoche(recorrido: Recorrido, esNocheIsla: (id: string) => boolean, camX: number): number {
  const islas = Object.entries(recorrido).sort((a, b) => a[1].x - b[1].x);
  if (islas.length === 0) return 0;
  const valor = (id: string) => (esNocheIsla(id) ? 1 : 0);
  for (let i = 0; i < islas.length; i++) {
    const [id, r] = islas[i];
    if (camX <= r.x + r.ancho) {
      if (camX >= r.x || i === 0) return valor(id);
      const [idA, a] = islas[i - 1];
      const t = (camX - (a.x + a.ancho)) / Math.max(1, r.x - (a.x + a.ancho));
      const s = t * t * (3 - 2 * t);
      return valor(idA) + (valor(id) - valor(idA)) * s;
    }
  }
  return valor(islas[islas.length - 1][0]);
}

// Luces del mundo de todas las islas de noche.
export function lucesDelMundo(recorrido: Recorrido, fondoDeNoche: (id: string) => Fondo | null): LuzNoche[] {
  return Object.entries(recorrido).flatMap(([id, r]) => {
    const f = fondoDeNoche(id);
    return f ? lucesDeIsla(f).map((l) => ({ ...l, x: r.x + l.x, y: r.y + l.y })) : [];
  });
}

// Cuánto aclara una luz a una distancia d (degradé suave, sin escalón).
function aclaradoDe(l: LuzNoche, d: number, radio: number): number {
  if (d >= radio) return 0;
  const s = 1 - d / radio;
  return l.aclara * s * s * (3 - 2 * s);
}

// Color y alfa de la noche en un punto de la pantalla (lo que pinta el
// lienzo, sin redondear). luces en coordenadas de pantalla (r ya escalado).
export function nocheEnPunto(nivel: number, luces: LuzNoche[], x: number, y: number): { r: number; g: number; b: number; a: number } {
  if (nivel <= 0) return { ...COLOR_NOCHE, a: 0 };
  let queda = 1;
  let calido = 0;
  for (const l of luces) {
    const d = Math.hypot(x - l.x, y - l.y);
    const k = aclaradoDe(l, d, l.r);
    queda *= 1 - k;
    if (l.calida) calido = Math.max(calido, aclaradoDe(l, d, l.r * 0.9) / l.aclara);
  }
  const aOsc = ALFA_NOCHE * nivel * queda;
  const aCal = ALFA_CALIDO * nivel * calido * calido;
  const a = aCal + aOsc * (1 - aCal);
  if (a <= 0) return { ...COLOR_NOCHE, a: 0 };
  const mezcla = (c: number, o: number) => (c * aCal + o * aOsc * (1 - aCal)) / a;
  return { r: mezcla(COLOR_CALIDO.r, COLOR_NOCHE.r), g: mezcla(COLOR_CALIDO.g, COLOR_NOCHE.g), b: mezcla(COLOR_CALIDO.b, COLOR_NOCHE.b), a };
}

// Luces del mundo -> pantalla, con la cámara del cuadro (solo las que tocan la pantalla).
export function lucesEnPantalla(luces: LuzNoche[], cam: Encuadre): LuzNoche[] {
  return luces
    .map((l) => ({ ...l, x: ANCHO_PANTALLA / 2 + (l.x - cam.x) * cam.zoom, y: ALTO_PANTALLA / 2 + (l.y - cam.y) * cam.zoom, r: l.r * cam.zoom }))
    .filter((l) => l.x + l.r > 0 && l.x - l.r < ANCHO_PANTALLA && l.y + l.r > 0 && l.y - l.r < ALTO_PANTALLA);
}

// Luces de una isla -> rectángulo local (vista) de un EscenaKit suelto (el
// cartel de la pregunta, la puerta del celular): la noche cubre su vista.
export function lucesEnVista(fondo: Fondo, vista: Rect, ancho: number, alto: number): LuzNoche[] {
  const kx = ancho / vista.ancho;
  const ky = alto / vista.alto;
  return lucesDeIsla(fondo).map((l) => ({ ...l, x: (l.x - vista.x) * kx, y: (l.y - vista.y) * ky, r: l.r * Math.min(kx, ky) }));
}

// Pinta la noche en un ImageData de ancho x alto (en píxeles del lienzo
// reducido; las luces vienen en coordenadas de tamaño completo). Es
// nocheEnPunto sin crear objetos por punto (cuesta en cada cuadro del render).
export function pintarNoche(datos: Uint8ClampedArray, ancho: number, alto: number, reduccion: number, nivel: number, luces: LuzNoche[]): void {
  if (nivel <= 0) {
    datos.fill(0);
    return;
  }
  const n = luces.length;
  const lx = new Float64Array(n), ly = new Float64Array(n), lr = new Float64Array(n), lk = new Float64Array(n), lc = new Uint8Array(n);
  luces.forEach((l, k) => {
    lx[k] = l.x;
    ly[k] = l.y;
    lr[k] = l.r;
    lk[k] = l.aclara;
    lc[k] = l.calida ? 1 : 0;
  });
  for (let j = 0; j < alto; j++) {
    const y = (j + 0.5) * reduccion;
    for (let i = 0; i < ancho; i++) {
      const x = (i + 0.5) * reduccion;
      let queda = 1;
      let calido = 0;
      for (let k = 0; k < n; k++) {
        const dx = x - lx[k];
        const dy = y - ly[k];
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= lr[k]) continue;
        const s = 1 - d / lr[k];
        queda *= 1 - lk[k] * s * s * (3 - 2 * s);
        if (lc[k]) {
          const r9 = lr[k] * 0.9;
          if (d < r9) {
            const s2 = 1 - d / r9;
            const c = s2 * s2 * (3 - 2 * s2);
            if (c > calido) calido = c;
          }
        }
      }
      const aOsc = ALFA_NOCHE * nivel * queda;
      const aCal = ALFA_CALIDO * nivel * calido * calido;
      const a = aCal + aOsc * (1 - aCal);
      const o = (j * ancho + i) * 4;
      if (a <= 0) {
        datos[o + 3] = 0;
        continue;
      }
      const wc = aCal / a;
      const wo = (aOsc * (1 - aCal)) / a;
      datos[o] = COLOR_CALIDO.r * wc + COLOR_NOCHE.r * wo;
      datos[o + 1] = COLOR_CALIDO.g * wc + COLOR_NOCHE.g * wo;
      datos[o + 2] = COLOR_CALIDO.b * wc + COLOR_NOCHE.b * wo;
      datos[o + 3] = Math.round(a * 255);
    }
  }
}
