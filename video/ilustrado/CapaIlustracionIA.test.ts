import { describe, expect, it } from "vitest";
import { FUNDIDO_IA, opacidadIA, tramosIA, transformDeCamara } from "./CapaIlustracionIA";

const linea = { duracionCuadros: 400, escenas: [{ id: "e1", desde: 0 }, { id: "e2", desde: 100 }, { id: "e3", desde: 200 }, { id: "e4", desde: 300 }] } as never;
const il = (id: string) => ({ escena_id: id, url: `https://x/${id}.jpg`, camara: "acercar" as const });

describe("capa de ilustraciones IA", () => {
  it("cada ilustración cubre su frase; dos seguidas no se funden contra el kit entre ellas", () => {
    const t = tramosIA([il("e1"), il("e2"), il("e4")], linea, { e1: "blob:1", e2: "blob:2", e4: "blob:4" });
    expect(t.map((x) => [x.escena_id, x.desde, x.hasta, x.entra, x.sale])).toEqual([["e1", 0, 100, true, false], ["e2", 100, 200, false, true], ["e4", 300, 400, true, true]]);
  });
  it("una ilustración que no cargó (sin url local) no tapa nada: esa frase se ve con el kit", () => {
    expect(tramosIA([il("e3")], linea, {})).toEqual([]);
  });
  it("opacidad: tapa todo dentro de la frase, funde al entrar y salir contra el kit", () => {
    const t = tramosIA([il("e3")], linea, { e3: "blob:3" });
    expect(opacidadIA(t, 250)).toBe(1);
    expect(opacidadIA(t, 200 - FUNDIDO_IA / 2)).toBeCloseTo(0.5, 1);
    expect(opacidadIA(t, 150)).toBe(0);
    expect(opacidadIA(t, 300 + FUNDIDO_IA)).toBe(0);
  });
  it("la cámara se mueve de verdad (nada quieto: 'quieta' respira)", () => {
    expect(transformDeCamara("acercar", 1, 0, 30).escala).toBeGreaterThan(transformDeCamara("acercar", 0, 0, 30).escala);
    expect(transformDeCamara("paneo_izquierda", 1, 0, 30).x).toBeLessThan(transformDeCamara("paneo_izquierda", 0, 0, 30).x);
    expect(transformDeCamara("quieta", 0, 10, 30).escala).not.toBe(transformDeCamara("quieta", 0, 20, 30).escala);
  });
});
