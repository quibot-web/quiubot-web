import { beforeEach, describe, expect, it, vi } from "vitest";
import { frasesIlustrables, leerRespuestaEscenas, promptEscena, promptFicha, construirPromptEscenas } from "./escenasIA";
import { ESTILOS, IDS_ESTILO } from "./estilos";
import { costoImagenUsd, estimarCostoReel } from "./costos";
import { costoUsdDeUso } from "./openaiImagenes";
import { conIlustracionesVigentes, type PlanIlustrado } from "@/video/ilustrado/motor/plan";
import { PlanIlustradoSchema } from "@/video/ilustrado/motor/validarPlan";

const plan: PlanIlustrado = {
  frases: [
    { escena_id: "e1", acciones: [{ escena: "k_tienda", accion: "duena.acomoda", palabra: 0 }] },
    { escena_id: "e2", acciones: [{ escena: "billetera", accion: "sale_moneda", palabra: 1 }] },
    { escena_id: "e3", acciones: [{ escena: "publicacion", accion: "aparece", palabra: 0 }] },
    { escena_id: "e4", acciones: [{ escena: "k_tienda", accion: "micro", palabra: 0 }, { escena: "chat", accion: "llega_mensaje", palabra: 3 }] },
    { escena_id: "e5", acciones: [{ escena: "opciones", accion: "aparece", palabra: 0 }] },
  ],
};

describe("qué se ilustra con IA", () => {
  it("las frases del kit y de objetos; nunca las del celular ni el cartel A/B", () => {
    expect(frasesIlustrables(plan)).toEqual(["e1", "e2"]);
  });
});

describe("respuesta de la IA de escenas", () => {
  const escena = (id: string, extra = {}) => ({ escena_id: id, descripcion: "A small clothing boutique, the owner arranges a shirt on a hanger, calm.", personajes: ["duena"], camara: "acercar", ...extra });
  const ficha = { clave: "duena", nombre: "Lucía", rol: "dueña de la tienda", descripcion: "Colombian woman around 35, wavy dark brown hair, mustard blouse, jeans." };
  it("válida: una escena por frase [ILUSTRAR] y la ficha del protagonista nuevo", () => {
    const r = leerRespuestaEscenas({ personajes_nuevos: [ficha], escenas: [escena("e1"), escena("e2")] }, ["e1", "e2"], []);
    expect(r.ok).toBe(true);
  });
  it("rechaza: falta una escena, ilustra una frase del celular o usa un personaje que no existe", () => {
    const r = leerRespuestaEscenas({ personajes_nuevos: [], escenas: [escena("e1"), escena("e3", { personajes: ["fantasma"] })] }, ["e1", "e2"], []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.join(" | ")).toMatch(/falta la escena de e2.*e3 no se ilustra.*"fantasma" no existe/);
  });
  it("episodio 2: no vuelve a crear a un personaje que la serie ya tiene", () => {
    const r = leerRespuestaEscenas({ personajes_nuevos: [ficha], escenas: [escena("e1")] }, ["e1"], [{ ...ficha, imagen_url: "https://x/ficha.png" }]);
    expect(r.ok).toBe(false);
  });
  it("el prompt marca qué frases ilustrar y lista los personajes de la serie", () => {
    const p = construirPromptEscenas({ narraciones: [{ id: "e1", narracion: "Hola" }, { id: "e3", narracion: "El celular" }], ilustrables: ["e1"], personajesSerie: [{ ...ficha, imagen_url: "u" }], negocio: "ropa" });
    expect(p).toContain("e1 [ILUSTRAR]: Hola");
    expect(p).toContain("e3 [no ilustrar");
    expect(p).toContain("duena: Lucía");
  });
});

describe("estilos y prompts de imagen", () => {
  it("5 estilos genéricos; todos piden imagen sin texto", () => {
    expect(IDS_ESTILO).toEqual(["plano", "acuarela", "3d_suave", "comic", "foto_calida"]);
    for (const id of IDS_ESTILO) expect(ESTILOS[id].prompt).toMatch(/No text, no letters/);
  });
  it("la escena con recurrentes pide que sean EXACTAMENTE los de la referencia y deja libre la zona del subtítulo", () => {
    const p = promptEscena(ESTILOS.acuarela, { descripcion: "Bakery at sunset" }, [{ clave: "d", nombre: "Ana", rol: "pastelera", descripcion: "curly hair", imagen_url: "" }], "se ve un letrero");
    expect(p).toMatch(/watercolor/);
    expect(p).toMatch(/EXACTLY as in the reference/);
    expect(p).toMatch(/top 30% of the image will be covered by subtitles/);
    expect(p).toMatch(/Fix from the previous attempt: se ve un letrero/);
    expect(promptFicha(ESTILOS.plano, { nombre: "Ana", rol: "pastelera", descripcion: "curly hair" })).toMatch(/transparent background/);
  });
});

describe("costos (medidos el 30 nov 2026 con gpt-image-2.6-flare)", () => {
  it("el costo real sale del usage de la API", () => {
    // usage real de una escena con 1 ficha de referencia, calidad media.
    const uso = { input_tokens: 1753, input_tokens_details: { image_tokens: 1536, text_tokens: 217 }, output_tokens: 1132 };
    expect(costoUsdDeUso(uso)).toBeCloseTo(0.0473, 4);
  });
  it("estimado de un reel: 5 escenas con la ficha + 1 ficha nueva + control, calidad media", () => {
    expect(costoImagenUsd("medium", 1)).toBeCloseTo(0.0473, 4); // = lo medido en la API real
    const e = estimarCostoReel({ escenas: 5, personajesNuevos: 1, calidad: "medium" });
    // 5 x $0,0473 x 1,2 + ficha $0,0347 + control 6 x $0,0112 ≈ $0,39
    expect(e.costoUsd).toBeGreaterThan(0.36);
    expect(e.costoUsd).toBeLessThan(0.41);
    expect(e.porCalidad.low).toBeLessThan(e.porCalidad.medium);
    expect(e.porCalidad.high).toBeGreaterThan(e.porCalidad.medium);
  });
});

describe("vigencia de las ilustraciones", () => {
  it("si cambia el texto de una frase, su ilustración se descarta (esa frase vuelve al kit)", () => {
    const conIA: PlanIlustrado = { ...plan, ilustracionesIA: [{ escena_id: "e1", url: "https://x/e1.jpg", camara: "acercar", frase: "Hola" }, { escena_id: "e2", url: "https://x/e2.jpg", camara: "quieta", frase: "Chao" }] };
    const r = conIlustracionesVigentes(conIA, [{ id: "e1", narracion: "Hola" }, { id: "e2", narracion: "Chao, cambió" }]);
    expect(r.ilustracionesIA?.map((i) => i.escena_id)).toEqual(["e1"]);
  });
  it("el esquema del plan acepta las ilustraciones (y rechaza una cámara inventada)", () => {
    expect(PlanIlustradoSchema.safeParse({ ...plan, ilustracionesIA: [{ escena_id: "e1", url: "https://x/e1.jpg", camara: "acercar" }] }).success).toBe(true);
    expect(PlanIlustradoSchema.safeParse({ ...plan, ilustracionesIA: [{ escena_id: "e1", url: "https://x/e1.jpg", camara: "volar" }] }).success).toBe(false);
  });
});

// ---- Orquestador con la API simulada ----
const generarImagen = vi.fn();
const editarImagen = vi.fn();
const revisarIlustraciones = vi.fn();
vi.mock("./openaiImagenes", async (o) => ({ ...(await o<typeof import("./openaiImagenes")>()), generarImagen: (...a: unknown[]) => generarImagen(...a), editarImagen: (...a: unknown[]) => editarImagen(...a) }));
vi.mock("./qc", () => ({ revisarIlustraciones: (...a: unknown[]) => revisarIlustraciones(...a) }));
const { generarIlustraciones } = await import("./generarIlustraciones");

describe("orquestador de ilustraciones", () => {
  const img = (costo = 0.04) => ({ bytes: new Uint8Array([1, 2, 3]), formato: "jpeg", uso: undefined, costoUsd: costo, ms: 10 });
  const respuestaIA = (nuevos: unknown[]) =>
    JSON.stringify({
      personajes_nuevos: nuevos,
      escenas: [
        { escena_id: "e1", descripcion: "A small clothing boutique, the owner arranges a shirt on a hanger, calm.", personajes: ["duena"], camara: "acercar" },
        { escena_id: "e2", descripcion: "Close-up of a worn leather wallet on the counter, a few coins falling out.", personajes: [], camara: "quieta" },
      ],
    });
  const fichaNueva = { clave: "duena", nombre: "Lucía", rol: "dueña de la tienda", descripcion: "Colombian woman around 35, wavy dark brown hair, mustard blouse, jeans." };
  const subir = vi.fn(async (_b: Uint8Array, p: { carpeta: string; nombre: string }) => ({ url: `https://res.cloudinary.test/${p.carpeta}/${p.nombre}`, public_id: `${p.carpeta}/${p.nombre}` }));
  const entrada = (personajesSerie: { clave: string; nombre: string; rol: string; descripcion: string; imagen_url: string }[] = []) => ({
    narraciones: plan.frases.map((f) => ({ id: f.escena_id, narracion: `frase ${f.escena_id}` })),
    plan,
    estilo: "plano" as const,
    calidad: "medium" as const,
    personajesSerie,
    negocio: "ropa",
    carpetaEpisodio: "quiubot/marca/series/s1/episodios/p1",
    carpetaPersonajes: "quiubot/marca/series/s1/personajes",
  });
  beforeEach(() => {
    generarImagen.mockReset().mockResolvedValue(img(0.035));
    editarImagen.mockReset().mockResolvedValue(img(0.047));
    revisarIlustraciones.mockReset();
    subir.mockClear();
  });

  it("episodio 1: crea la ficha, cada escena con el protagonista se edita SOBRE su ficha, todo aprobado y subido", async () => {
    revisarIlustraciones.mockResolvedValue({ veredictos: [{ escena_id: "e1", aprobada: true }, { escena_id: "e2", aprobada: true }], costoUsd: 0.004 });
    const r = await generarIlustraciones(entrada(), { apiKey: "k", llamarTexto: async () => respuestaIA([fichaNueva]), subir, descargar: async () => new Uint8Array() });
    expect(r.personajesNuevos.map((p) => p.clave)).toEqual(["duena"]);
    expect(editarImagen).toHaveBeenCalledTimes(1); // e1 lleva a la dueña
    expect(editarImagen.mock.calls[0][0].referencias).toHaveLength(1);
    expect(generarImagen).toHaveBeenCalledTimes(2); // ficha + e2 (sin recurrentes)
    expect(r.ilustraciones.map((i) => [i.escena_id, i.camara, i.frase])).toEqual([["e1", "acercar", "frase e1"], ["e2", "quieta", "frase e2"]]);
    expect(r.costo.totalUsd).toBeCloseTo(0.035 + 0.047 + 0.035 + 0.004, 4);
  });

  it("episodio 2: reutiliza la ficha de la serie (la descarga) y no crea otra", async () => {
    revisarIlustraciones.mockResolvedValue({ veredictos: [{ escena_id: "e1", aprobada: true }, { escena_id: "e2", aprobada: true }], costoUsd: 0 });
    const descargar = vi.fn(async () => new Uint8Array([9]));
    const r = await generarIlustraciones(entrada([{ ...fichaNueva, imagen_url: "https://res.cloudinary.test/ficha.png" }]), { apiKey: "k", llamarTexto: async () => respuestaIA([]), subir, descargar });
    expect(descargar).toHaveBeenCalledWith("https://res.cloudinary.test/ficha.png");
    expect(r.personajesNuevos).toEqual([]);
    expect(editarImagen.mock.calls[0][0].referencias[0].bytes).toEqual(new Uint8Array([9]));
  });

  it("lo que falla el control se regenera UNA vez con la corrección; si vuelve a fallar, esa frase queda con el kit", async () => {
    revisarIlustraciones
      .mockResolvedValueOnce({ veredictos: [{ escena_id: "e1", aprobada: false, aceptable: false, problema: "se ve un letrero con letras" }, { escena_id: "e2", aprobada: false, aceptable: false, problema: "no se ve la billetera" }], costoUsd: 0 })
      .mockResolvedValueOnce({ veredictos: [{ escena_id: "e1", aprobada: true, aceptable: true }, { escena_id: "e2", aprobada: false, aceptable: false, problema: "sigue sin verse" }], costoUsd: 0 });
    const r = await generarIlustraciones(entrada(), { apiKey: "k", llamarTexto: async () => respuestaIA([fichaNueva]), subir, descargar: async () => new Uint8Array() });
    expect(r.escenas.map((e) => [e.escena_id, e.estado])).toEqual([["e1", "regenerada"], ["e2", "kit"]]);
    expect(editarImagen.mock.calls[1][0].prompt).toMatch(/Fix from the previous attempt: se ve un letrero con letras/);
    expect(r.ilustraciones.map((i) => i.escena_id)).toEqual(["e1"]);
  });

  it("un problema solo de encuadre motiva un reintento, pero el segundo intento sin problemas graves se acepta", async () => {
    revisarIlustraciones
      .mockResolvedValueOnce({ veredictos: [{ escena_id: "e1", aprobada: false, aceptable: true, problema: "cara bajo el subtítulo" }, { escena_id: "e2", aprobada: true, aceptable: true }], costoUsd: 0 })
      .mockResolvedValueOnce({ veredictos: [{ escena_id: "e1", aprobada: false, aceptable: true, problema: "cara un poco alta" }], costoUsd: 0 });
    const r = await generarIlustraciones(entrada(), { apiKey: "k", llamarTexto: async () => respuestaIA([fichaNueva]), subir, descargar: async () => new Uint8Array() });
    expect(r.escenas.map((e) => [e.escena_id, e.estado])).toEqual([["e1", "regenerada"], ["e2", "aprobada"]]);
  });

  it("sin frases ilustrables no gasta nada", async () => {
    const llamarTexto = vi.fn();
    const r = await generarIlustraciones({ ...entrada(), plan: { frases: [plan.frases[2]] } }, { apiKey: "k", llamarTexto, subir, descargar: async () => new Uint8Array() });
    expect(r.ilustraciones).toEqual([]);
    expect(llamarTexto).not.toHaveBeenCalled();
  });
});
