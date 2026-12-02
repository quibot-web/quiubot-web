import { describe, expect, it } from "vitest";
import { camposDePortada, esJpeg, nombreDeSerie, serieDePortada } from "./portadaReel";

describe("portada del reel: lo del servidor", () => {
  it("nombre de la serie: el editado en la parte 1; si no, el de la IA; si no, la idea", () => {
    const guion = { ilustrado: { frases: [], portada: { titulo: "Los ahorros de mamá" } } };
    expect(nombreDeSerie({ id: "a", tema: "Parte 1 de 2. Mamá guardaba plata", guion, portada_titulo: "Lo que mamá guardaba" })).toBe("Lo que mamá guardaba");
    expect(nombreDeSerie({ id: "a", tema: "Parte 1 de 2. Mamá guardaba plata", guion, portada_titulo: null })).toBe("Los ahorros de mamá");
    expect(nombreDeSerie({ id: "a", tema: "Parte 1 de 2. Mamá guardaba plata", guion: null })).toBe("Mamá guardaba plata");
  });
  it("el color de la serie sale de la parte 1: el mismo para todas las partes", () => {
    const primera = { id: "a", tema: "x", guion: { ilustrado: { frases: [], portada: { titulo: "Los ahorros de mamá" } }, palabrasPorEscena: [] } };
    expect(serieDePortada(primera, "#534AB7")).toEqual(serieDePortada(primera, "#534AB7"));
    expect(serieDePortada(primera, "#534AB7").nombre).toBe("Los ahorros de mamá");
    // El color elegido en la parte 1 lo heredan todas las partes.
    expect(serieDePortada({ ...primera, portada_color: "#2A3F96" }, "#534AB7").color).toBe("#2A3F96");
    expect(serieDePortada({ ...primera, portada_color: "marca" }, "#E86A9A").color).toBe("#E86A9A");
  });
  it("campos del formulario: textos cortos, vacío = volver a la propuesta, personaje válido o null", () => {
    expect(camposDePortada({ titulo: "  ¡Los ahorros de mamá!  ", subtitulo: "", personaje: "mama" })).toEqual({ portada_titulo: "Los ahorros de mamá", portada_subtitulo: null, portada_personaje: "mama" });
    expect(camposDePortada({ personaje: "<script>" })).toEqual({ portada_personaje: null });
    expect(camposDePortada({ color: "#2c6e49" })).toEqual({ portada_color: "#2C6E49" });
    expect(camposDePortada({ color: "marca" })).toEqual({ portada_color: "marca" });
    expect(camposDePortada({ color: "" })).toEqual({ portada_color: null });
    expect(camposDePortada({ color: "red; drop" })).toEqual({ portada_color: null });
    expect(camposDePortada({})).toEqual({});
  });
  it("solo JPEG (lo único que Instagram acepta en cover_url)", () => {
    expect(esJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(esJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
  });
});
