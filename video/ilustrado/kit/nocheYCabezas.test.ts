// Staging 1 dic 2026, pieza 14242121 (panadería de noche):
// 1) la noche era una imagen fija por lugar que el render del navegador
//    recortó: media pantalla oscura y media de día ("cortina incompleta");
// 2) en el cuadro del corte a la panadería de noche se vio la cara de la
//    clienta sin cuerpo: la isla se montaba recién al verse y el cuadro se
//    capturó antes de que cargaran sus imágenes.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import panaderia from "../fixtures/panaderiaNoche.json";
import planTienda from "../fixtures/planIATienda.json";
import tiemposTienda from "../fixtures/tiemposTienda.json";
import { camaraDelCuadro, nocheDelCuadro, prepararReel, type ReelPreparado } from "../motor/preparar";
import { ALTO_PANTALLA, ANCHO_PANTALLA, seTocan, vistaDelMundo, type Rect } from "../motor/geometria";
import { islasMontadasPorCuadro, MundoIlustrado, PREMONTAJE } from "../motor/MundoIlustrado";
import { ENTORNO, caraEnIsla } from "./EscenaKit";
import { rectPersonaje } from "./composicion";
import { ALFA_NOCHE, lucesDeIsla, nocheEnPunto, pintarNoche } from "./nocheEnPantalla";
import type { TiemposIlustrado } from "../tiempoIlustrado";
import type { PlanIlustrado } from "../motor/plan";
import { paletaNoche } from "../../estilos/estilos";
import { MARCA_PROTOTIPO } from "../planPrototipo";

const semillaDe = (t: TiemposIlustrado) => JSON.stringify(t.palabrasPorEscena.map((p) => p.palabras.length));
const reelDe = (t: unknown, plan: unknown) => prepararReel(t as TiemposIlustrado, plan as PlanIlustrado, 30, semillaDe(t as TiemposIlustrado));
const PANADERIA = reelDe(panaderia.tiempos, panaderia.plan);
const REELES: [string, ReelPreparado][] = [
  ["panadería de noche (staging 14242121)", PANADERIA],
  ["tienda (IA)", reelDe(tiemposTienda, planTienda)],
];

const conEntorno = (r: Rect): Rect => ({ x: r.x - ENTORNO.izquierda, y: r.y - ENTORNO.arriba, ancho: r.ancho + ENTORNO.izquierda + ENTORNO.derecha, alto: r.alto + ENTORNO.arriba + ENTORNO.abajo });
function cuadrosNocturnos(reel: ReelPreparado): number[] {
  const out: number[] = [];
  for (let f = 0; f < reel.linea.duracionCuadros; f++) {
    const v = vistaDelMundo(camaraDelCuadro(reel, f));
    const ve = Object.entries(reel.recorrido).some(([id, r]) => reel.registro.composicion(id)?.c.luz === "noche" && seTocan(conEntorno(r), v));
    if (ve) out.push(f);
  }
  return out;
}

describe("noche en coordenadas de pantalla (sin cortina)", () => {
  const nocturnos = cuadrosNocturnos(PANADERIA);
  it("el reel de la panadería tiene cuadros de noche", () => {
    expect(nocturnos.length).toBeGreaterThan(200);
  });

  it("en todos los cuadros nocturnos con la cámara en un lugar de noche, la noche cubre el cuadro completo, sin borde ni hueco", () => {
    let revisados = 0;
    let minimo = 1;
    let salto = 0;
    for (const f of nocturnos.filter((_, i) => i % 3 === 0)) {
      const cam = camaraDelCuadro(PANADERIA, f);
      const n = nocheDelCuadro(PANADERIA, cam);
      if (n.nivel < 1) continue; // de viaje entre un lugar de día y uno de noche: anochece en degradé
      revisados++;
      // Muestras cada 20 px en toda la pantalla: nunca sin noche y nunca un salto (borde).
      const paso = 20;
      const cols = Math.floor(ANCHO_PANTALLA / paso) + 1;
      let previo: Float64Array | null = null;
      for (let y = 0; y <= ALTO_PANTALLA; y += paso) {
        const fila = new Float64Array(cols);
        for (let i = 0; i < cols; i++) {
          const a = nocheEnPunto(n.nivel, n.luces, i * paso, y).a;
          fila[i] = a;
          minimo = Math.min(minimo, a);
          if (i > 0) salto = Math.max(salto, Math.abs(a - fila[i - 1]));
          if (previo) salto = Math.max(salto, Math.abs(a - previo[i]));
        }
        previo = fila;
      }
    }
    expect(minimo, "algún punto sin noche").toBeGreaterThan(0.12);
    expect(salto, "un borde visible (salto de oscuridad entre puntos vecinos)").toBeLessThan(0.03);
    expect(revisados).toBeGreaterThan(40);
  });

  it("la noche del mundo es un lienzo del tamaño de la pantalla, encima del mundo (ninguna capa de noche del tamaño del lugar)", () => {
    const tema = { color_primario: "#534AB7", color_secundario: "#B9B2FF", fuente: "moderna" as const, logo_url: null, nombre_marca: "Q" };
    for (const f of nocturnos.filter((_, i) => i % 40 === 0)) {
      const html = renderToStaticMarkup(createElement(MundoIlustrado, { frame: f, fps: 30, reel: PANADERIA, paleta: paletaNoche(tema), tema, marca: MARCA_PROTOTIPO, fotoUrl: "" }));
      if (nocheDelCuadro(PANADERIA, camaraDelCuadro(PANADERIA, f)).nivel <= 0) continue;
      expect(html).toMatch(/<canvas[^>]*style="position:absolute;left:0;top:0;width:1080px;height:1920px"/);
      expect(html.lastIndexOf("<canvas")).toBeGreaterThan(html.lastIndexOf("<img"));
      expect(html).not.toMatch(/<img[^>]*width:3600px/);
    }
  });

  it("el lienzo pinta exactamente la función de referencia (nocheEnPunto)", () => {
    const luces = lucesDeIsla("pasteleria").map((l) => ({ ...l, x: l.x * 0.6, y: l.y * 0.6 + 200, r: l.r * 1.3 }));
    const w = 135, h = 240;
    const d = new Uint8ClampedArray(w * h * 4);
    pintarNoche(d, w, h, 8, 0.8, luces);
    for (const [i, j] of [[0, 0], [40, 30], [70, 120], [134, 239], [100, 60]]) {
      const p = nocheEnPunto(0.8, luces, (i + 0.5) * 8, (j + 0.5) * 8);
      const o = (j * w + i) * 4;
      expect(d[o + 3]).toBe(Math.round(p.a * 255));
      expect(Math.abs(d[o] - p.r)).toBeLessThanOrEqual(1);
      expect(Math.abs(d[o + 2] - p.b)).toBeLessThanOrEqual(1);
    }
  });

  it("nivel de noche: 1 en el lugar de noche, 0 en el de día, y el máximo es la fuerza aprobada", () => {
    const nivelEn = (id: string) => {
      const r = PANADERIA.recorrido[id]!;
      return nocheDelCuadro(PANADERIA, { x: r.x + r.ancho / 2, y: r.y + r.alto / 2, zoom: 1 }).nivel;
    };
    expect(nivelEn("k_pasteleria_noche")).toBe(1);
    expect(nivelEn("k_pasteleria_dia")).toBe(0);
    expect(nocheEnPunto(1, [], 10, 10).a).toBeCloseTo(ALFA_NOCHE, 5);
  });
});

describe("ninguna cabeza sin torso", () => {
  for (const [nombre, reel] of REELES) {
    it(`${nombre}: toda cabeza que se ve tiene su torso a la vista, y su lugar se montó ${PREMONTAJE} cuadros antes (sus imágenes ya cargaron)`, () => {
      const montadas = islasMontadasPorCuadro(reel);
      let caras = 0;
      for (let f = 0; f < reel.linea.duracionCuadros; f++) {
        const v = vistaDelMundo(camaraDelCuadro(reel, f));
        for (const [id, r] of Object.entries(reel.recorrido)) {
          const cu = reel.registro.composicion(id);
          if (!cu) continue;
          for (const u of cu.personajes) {
            const c = caraEnIsla(u);
            const cara = { x: r.x + c.x - c.r, y: r.y + c.y - c.r, ancho: 2 * c.r, alto: 2 * c.r };
            if (!seTocan(cara, v)) continue;
            caras++;
            for (let g = Math.max(0, f - PREMONTAJE); g <= f; g++) expect(montadas[g], `cuadro ${f}: ${id} (${u.per.id}) no estaba montado en el cuadro ${g}`).toContain(id);
            const cuerpo = rectPersonaje(u);
            const torso = { x: r.x + cuerpo.x, y: r.y + c.y + c.r, ancho: cuerpo.ancho, alto: Math.max(1, cuerpo.y + cuerpo.alto - (c.y + c.r)) };
            expect(seTocan(torso, v), `cuadro ${f}: cabeza de ${u.per.id} sin torso a la vista`).toBe(true);
          }
        }
      }
      expect(caras).toBeGreaterThan(100);
    });
  }
});
