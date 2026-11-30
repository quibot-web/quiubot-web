import { describe, expect, it } from "vitest";
import { camaraEnCuadro, construirLineaDeTiempo, silencioMasLargo } from "./tiempoIlustrado";
import { NARRACION_PROTOTIPO, tiemposSinteticos } from "./guionPrototipo";
import { colorTextoSobre, contrasteHex, mezclarColoresHex } from "../tema";
import { paletaNoche } from "../estilos/estilos";

describe("línea de tiempo del reel ilustrado", () => {
  it("escenas una después de la otra y cada palabra en su cuadro global", () => {
    const l = construirLineaDeTiempo(tiemposSinteticos(), 30);
    expect(l.escenas).toHaveLength(NARRACION_PROTOTIPO.length);
    for (let i = 1; i < l.escenas.length; i++) expect(l.escenas[i].desde).toBe(l.escenas[i - 1].desde + l.escenas[i - 1].duracion);
    expect(l.cuadroDePalabra("e1", 0)).toBe(0);
    expect(l.cuadroDePalabra("e1", 1)).toBe(9); // 0,3 s
    const palabras = l.palabras.map((p) => p.desde);
    expect([...palabras].sort((a, b) => a - b)).toEqual(palabras);
  });

  it("silencio más largo entre palabras: se mide sobre la línea ya compactada", () => {
    expect(silencioMasLargo(construirLineaDeTiempo(tiemposSinteticos(), 30))).toBeCloseTo(0.27, 1);
  });
});

describe("cámara continua", () => {
  const puntos = [
    { cuadro: 0, x: 0, y: 0, zoom: 1 },
    { cuadro: 30, x: 100, y: 200, zoom: 2 },
    { cuadro: 60, x: 100, y: 200, zoom: 2 },
  ];
  it("pasa por los puntos clave y se queda en los extremos", () => {
    expect(camaraEnCuadro(puntos, 0)).toMatchObject({ x: 0, y: 0, zoom: 1 });
    expect(camaraEnCuadro(puntos, 30)).toMatchObject({ x: 100, y: 200, zoom: 2 });
    expect(camaraEnCuadro(puntos, 999)).toMatchObject({ x: 100, zoom: 2 });
  });

  it("nunca corta: de un cuadro al siguiente se mueve poco (sin saltos)", () => {
    for (let f = 1; f <= 60; f++) {
      const a = camaraEnCuadro(puntos, f - 1);
      const b = camaraEnCuadro(puntos, f);
      expect(Math.abs(b.x - a.x)).toBeLessThan(10);
      expect(Math.abs(b.zoom - a.zoom)).toBeLessThan(0.12);
    }
  });
});

describe("subtítulo karaoke: contraste", () => {
  it("texto blanco y palabra activa sobre la píldora llegan a 4,5:1, aun con la pantalla blanca del celular detrás", () => {
    const pildora = mezclarColoresHex("#FFFFFF", "#0A0A12", 0.82); // peor caso: fondo blanco
    expect(contrasteHex("#FFFFFF", pildora)).toBeGreaterThanOrEqual(4.5);
    const luz = paletaNoche({ color_primario: "#534AB7", color_secundario: "#B9B2FF" }).luz;
    expect(contrasteHex(colorTextoSobre(luz), luz)).toBeGreaterThanOrEqual(4.5);
  });
});


describe("frase sin audio propio (la voz por trozos no la alineó)", () => {
  it("sus palabras estimadas quedan dentro de la frase anterior, donde suenan, nunca después del final", () => {
    const linea = construirLineaDeTiempo(
      {
        tiemposRender: [
          { escena_id: "e5", inicio_s: 23.7, fin_s: 30.16 },
          { escena_id: "e6", inicio_s: 0, fin_s: 0 },
          { escena_id: "e7", inicio_s: 30.16, fin_s: 32.47 },
        ],
        palabrasPorEscena: [
          { escena_id: "e5", palabras: [{ texto: "Opción", inicio_s: 23.9, fin_s: 24.3 }] },
          { escena_id: "e6", palabras: [{ texto: "¿Qué", inicio_s: 29.97, fin_s: 29.97 }, { texto: "harías", inicio_s: 30.09, fin_s: 30.09 }, { texto: "tú?", inicio_s: 30.2, fin_s: 30.2 }] },
          { escena_id: "e7", palabras: [{ texto: "Comenta", inicio_s: 30.32, fin_s: 30.92 }] },
        ],
        segmentosAudio: [],
      } as never,
      30
    );
    const q = linea.cuadroDePalabra("e6", 0);
    expect(q).toBeGreaterThan(linea.cuadroDePalabra("e5", 0));
    expect(q).toBeLessThanOrEqual(linea.escenas[1].desde);
    expect(Math.abs(q - Math.round((29.97 - 23.7) * 30))).toBeLessThanOrEqual(1);
    expect(linea.cuadroDePalabra("e6", 2)).toBeLessThan(linea.duracionCuadros);
  });
});
