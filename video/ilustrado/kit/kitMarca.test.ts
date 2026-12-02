// Kit vestido con la marca y paquete joyería (fases A y B, 2 dic 2026).
import { describe, expect, it } from "vitest";
import { ComposicionKitSchema, FONDOS, TIPOS_OBJETO } from "./catalogoKit";
import { problemasComposicion, ubicarComposicion } from "./composicion";
import { piezasDeComposicion, clave } from "./piezas";
import { svgFondo } from "./dibujoLugares";
import { KitMarcaSchema, LUGARES_DE_NEGOCIO, contrasteColores, coloresAutomaticos, rubroSugerido, vestidoDeMarca, type LogoKit, type VestidoMarca } from "./vestidoMarca";
import { composicionPreviewKit } from "./escenaMiKit";
import { problemasDeDatosDeMarca, rubroDeTexto } from "../motor/validarPlan";
import type { PlanIlustrado } from "../motor/plan";

const lum = (hex: string) => (contrasteColores(hex, "#000000") * 0.05 - 0.05);
const DATOS = { nombre: "Joyas de Prueba", colorPrimario: "#007A4D", colorSecundario: "#C49A3A", logoUrl: null, fuente: "elegante" as const, textoNegocio: "Topos en oro 18 k con esmeraldas naturales. Anillos y aretes." };
const VESTIDO: VestidoMarca = vestidoDeMarca(null, DATOS);
const LOGO: LogoKit = { url: "data:image/png;base64,AAAA", ancho: 400, alto: 120, placa: "#FBF8F2" };

describe("kit vestido con la marca: colores y rubro automáticos", () => {
  it("de la paleta: pared clara (el personaje se lee), toldo/uniforme/empaque del color de la marca", () => {
    for (const [p, s] of [["#007A4D", "#C49A3A"], ["#FFFFFF", "#F2C230"], ["#F2C230", "#FFFFFF"], ["#000000", "#333333"], ["#534AB7", "#B9B2FF"]]) {
      const c = coloresAutomaticos(p, s);
      expect(lum(c.pared), `${p} pared`).toBeGreaterThanOrEqual(0.7);
      // Toldo/uniforme nunca casi blancos: se verían contra la pared.
      expect(contrasteColores(c.toldo, c.pared), `${p} toldo vs pared`).toBeGreaterThanOrEqual(2);
      expect(c.uniforme).toBe(c.toldo);
    }
  });
  it("el rubro sugerido sale de lo que la marca escribió; sin nada, general", () => {
    expect(rubroSugerido(DATOS.textoNegocio)).toBe("joyeria");
    expect(rubroSugerido("Tortas y postres por encargo")).toBe("pasteleria");
    expect(rubroSugerido("Software para negocios")).toBe("general");
    expect(VESTIDO).toMatchObject({ rubro: "joyeria", lugar: "joyeria", nombre: "Joyas de Prueba" });
  });
  it("lo guardado manda; sin nombre de marca, null (nunca uno inventado)", () => {
    const kit = KitMarcaSchema.parse({ rubro: "ropa", colores: { pared: "#eeeeee" }, logo_en: { bolsa: false } });
    const v = vestidoDeMarca(kit, { ...DATOS, nombre: null });
    expect(v).toMatchObject({ rubro: "ropa", lugar: "tienda_ropa", nombre: null, logoEn: { bolsa: false, letrero: true } });
    expect(v.colores.pared).toBe("#EEEEEE");
    expect(KitMarcaSchema.safeParse({ colores: { pared: "verde" } }).success).toBe(false);
  });
});

describe("el negocio vestido: pared, uniforme, letrero, bolsa y estuche", () => {
  it("en el negocio: la pared de la marca y quien atiende con su uniforme; en la casa, nada cambia", () => {
    const cu = ubicarComposicion(composicionPreviewKit(VESTIDO), "s", undefined, VESTIDO);
    expect(cu.pared).toBe(VESTIDO.colores.pared);
    expect(cu.personajes.find((u) => u.per.tipo === "vendedora")!.aspecto.ropaHex).toBe(VESTIDO.colores.uniforme);
    expect(cu.personajes.find((u) => u.per.tipo === "cliente")!.aspecto.ropaHex).toBeUndefined();
    const casa = ubicarComposicion(ComposicionKitSchema.parse({ id: "k_casa", fondo: "cocina", personajes: [{ id: "v", tipo: "vendedora", posicion: "centro" }], objetos: [] }), "s", undefined, VESTIDO);
    expect(casa.pared.startsWith("#")).toBe(false);
    expect(casa.personajes[0].aspecto.ropaHex).toBeUndefined();
  });
  it("el logo va en el letrero, la bolsa y el estuche (y no donde se apagó)", () => {
    const comp = ComposicionKitSchema.parse({ ...composicionPreviewKit(VESTIDO), objetos: [...composicionPreviewKit(VESTIDO).objetos, { id: "estuche", tipo: "estuche", en_mano_de: "atiende" }] });
    const cu = ubicarComposicion(comp, "s", undefined, VESTIDO);
    const piezas = Object.fromEntries(piezasDeComposicion(cu, LOGO).map((p) => [p.clave, p.parte.svg]));
    expect(piezas[clave.fondo(cu)]).toContain(LOGO.url);
    expect(piezas[clave.objeto("bolsa")]).toContain(LOGO.url);
    expect(piezas[clave.objeto("bolsa")]).toContain(VESTIDO.colores.empaque);
    expect(piezas[clave.objeto("estuche")]).toContain(LOGO.url);
    const sinBolsa = { ...VESTIDO, logoEn: { ...VESTIDO.logoEn, bolsa: false } };
    const cu2 = ubicarComposicion(comp, "s", undefined, sinBolsa);
    expect(Object.fromEntries(piezasDeComposicion(cu2, LOGO).map((p) => [p.clave, p.parte.svg]))[clave.objeto("bolsa")]).not.toContain(LOGO.url);
  });
  it("todos los negocios llevan el letrero; sin marca, ningún lugar tiene texto ni logo", () => {
    for (const f of LUGARES_DE_NEGOCIO) {
      expect(svgFondo(f, VESTIDO.colores.pared as `#${string}`, false, VESTIDO, LOGO)!.svg, f).toContain(LOGO.url);
      expect(svgFondo(f, VESTIDO.colores.pared as `#${string}`, true, VESTIDO, LOGO)!.svg, `${f} de noche`).toContain(LOGO.url);
    }
    for (const f of FONDOS) if (f !== "salon") expect(svgFondo(f, "crema")!.svg, f).not.toMatch(/<image|<text/);
  });
});

describe("paquete joyería", () => {
  it("la joyería con su vitrina, el busto encima y el estuche en la mano es una composición válida", () => {
    const c = ComposicionKitSchema.parse(composicionPreviewKit(VESTIDO));
    expect(c.fondo).toBe("joyeria");
    expect(problemasComposicion(c)).toEqual([]);
    const conEstuche = ComposicionKitSchema.parse({ ...c, objetos: [...c.objetos, { id: "estuche", tipo: "estuche", en_mano_de: "atiende" }] });
    expect(problemasComposicion(conEstuche)).toEqual([]);
  });
  it("la vitrina de joyas solo en la joyería, el busto siempre encima de un mueble", () => {
    const tienda = ComposicionKitSchema.parse({ id: "k_t", fondo: "tienda", personajes: [], objetos: [{ id: "v", tipo: "vitrina_joyas", lugar: "piso_centro" }] });
    expect(problemasComposicion(tienda).join(" ")).toMatch(/no va en tienda/);
    const suelto = ComposicionKitSchema.parse({ id: "k_j", fondo: "joyeria", personajes: [], objetos: [{ id: "b", tipo: "busto", lugar: "piso_centro" }] });
    expect(problemasComposicion(suelto).join(" ")).toMatch(/va "sobre" un mueble/);
  });
  it("cada objeto nuevo tiene su dibujo (con y sin marca)", () => {
    for (const t of ["vitrina_joyas", "busto", "estuche", "estuche_vacio", "certificado"] as const) {
      expect(TIPOS_OBJETO).toContain(t);
      const c = ComposicionKitSchema.parse({ id: "k_j", fondo: "joyeria", personajes: [{ id: "a", tipo: "vendedora", posicion: "centro" }], objetos: [{ id: "m", tipo: "vitrina_joyas", lugar: "piso_derecha" }, ...(t === "vitrina_joyas" ? [] : t === "busto" ? [{ id: "x", tipo: t, sobre: "m" }] : [{ id: "x", tipo: t, en_mano_de: "a" }])] });
      for (const v of [null, VESTIDO]) {
        const piezas = piezasDeComposicion(ubicarComposicion(c, "s", undefined, v), LOGO);
        expect(piezas.find((p) => p.clave === clave.objeto(t))?.parte.svg, `${t} ${v ? "con" : "sin"} marca`).toMatch(/^<svg/);
      }
    }
  });
  it("el estuche vacío no trae joya (el dibujo no contradice la voz)", () => {
    const c = ComposicionKitSchema.parse({ id: "k_j", fondo: "joyeria", personajes: [{ id: "a", tipo: "cliente", posicion: "centro" }], objetos: [{ id: "e", tipo: "estuche_vacio", en_mano_de: "a" }] });
    const piezas = Object.fromEntries(piezasDeComposicion(ubicarComposicion(c, "s")).map((p) => [p.clave, p.parte.svg]));
    const lleno = Object.fromEntries(piezasDeComposicion(ubicarComposicion({ ...c, objetos: [{ ...c.objetos[0], tipo: "estuche" }] }, "s")).map((p) => [p.clave, p.parte.svg]));
    expect(lleno[clave.objeto("estuche")]).toMatch(/<ellipse/);
    expect(piezas[clave.objeto("estuche_vacio")]).not.toMatch(/<ellipse/);
  });
  it("la voz que habla de joyería pide la joyería; un anillo de la abuela en la cocina, no", () => {
    expect(rubroDeTexto("En mi joyería nadie entraba")).toBe("joyeria");
    expect(rubroDeTexto("Vendo aretes por Instagram")).toBe("joyeria");
    expect(rubroDeTexto("Mamá sacó el anillo de la abuela")).toBeUndefined();
  });
});

describe("datos reales en el plan: certificado y lugar principal", () => {
  const plan = (fondo: "joyeria" | "tienda_ropa", conCertificado: boolean): PlanIlustrado => ({
    frases: [{ escena_id: "e1", acciones: [{ escena: "k_j", accion: "a.saluda", palabra: 0 }] }],
    composiciones: [ComposicionKitSchema.parse({ id: "k_j", fondo, personajes: [{ id: "a", tipo: "vendedora", posicion: "centro" }], objetos: conCertificado ? [{ id: "cert", tipo: "certificado", en_mano_de: "a" }] : [] })],
  });
  const escenas = [{ narracion: "Ese día entró una clienta nueva" }];
  it("el certificado solo si la marca escribió que lo entrega", () => {
    expect(problemasDeDatosDeMarca(plan("joyeria", true), { fuentesReales: DATOS.textoNegocio }, escenas).join(" ")).toMatch(/certificado/);
    expect(problemasDeDatosDeMarca(plan("joyeria", true), { fuentesReales: `${DATOS.textoNegocio} Cada joya con certificado.` }, escenas)).toEqual([]);
  });
  it("el negocio de la historia es el lugar principal de la marca, salvo que la voz nombre otro", () => {
    expect(problemasDeDatosDeMarca(plan("tienda_ropa", false), { marca: VESTIDO }, escenas).join(" ")).toMatch(/"fondo": "joyeria"/);
    expect(problemasDeDatosDeMarca(plan("joyeria", false), { marca: VESTIDO }, escenas)).toEqual([]);
    expect(problemasDeDatosDeMarca(plan("tienda_ropa", false), { marca: VESTIDO }, [{ narracion: "Imagina una tienda de ropa" }])).toEqual([]);
  });
});

describe("la fuente de la marca (el nombre escrito en el letrero)", () => {
  it("una tipografía \"clásica\" con tilde es elegante (antes caía en moderna)", async () => {
    const { construirTemaDesdeAdn } = await import("../../tema");
    expect(construirTemaDesdeAdn({ tipografia: { estilo: "Combinación de serif clásica de alto contraste" } }).fuente).toBe("elegante");
    expect(construirTemaDesdeAdn({ tipografia: { estilo: "moderna y limpia" } }).fuente).toBe("moderna");
  });
});
