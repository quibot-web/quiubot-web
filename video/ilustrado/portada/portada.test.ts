// Portada automática (2 dic 2026): zona segura de la cuadrícula del
// perfil, contraste, coherencia entre partes de una serie, objeto clave y
// personaje del episodio. El dibujo real (fuentes, medidas) se revisa en
// el navegador (_debug_/portadas); acá, todo lo que es puro.
import { describe, expect, it } from "vitest";
import { CAJA_PERSONAJE, COLORES_SERIE, colorDeEleccion, colorDeSerie, colorDeSerieDePlan, contraste, ELECCION_MARCA, eleccionColor, NOMBRES_COLOR_SERIE, seConfundeConRopa, CONTRASTE_MINIMO, datosPortada, disenoPortada, distanciaTono, DISTANCIA_MINIMA_TONO, emocionPrincipal, objetoClave, OBJETOS_PORTADA, personajesDelPlan, tituloCorto, ZONA_CUADRICULA, type Caja, type DatosPortada } from "./portada";
import { PlanIlustradoSchema } from "../motor/validarPlan";
import { proporciones } from "../kit/poses";
import { COLORES_ROPA, TIPOS_PERSONAJE } from "../kit/catalogoKit";
import { problemasComposicion } from "../kit/composicion";
import { svgDeObjeto } from "../kit/piezas";
import { ComposicionKitSchema } from "../kit/catalogoKit";
import type { PlanIlustrado } from "../motor/plan";
import type { AspectoPersonaje } from "../kit/dibujoPersonaje";

const mama: AspectoPersonaje = { tipo: "mama", piel: "triguena", pelo: "castano", peinado: "mono", ropa: "turquesa", ropa2: "amarillo", accesorio: "ninguno" };
const base = (extra: Partial<DatosPortada> = {}): DatosPortada => ({ serie: { nombre: "Los ahorros de mamá", color: "#B0303F", parte: 1 }, titulo: "", subtitulo: "El anillo de la abuela", colorMarca: "#534AB7", aspecto: mama, emocion: "angustia", objeto: "anillo", ...extra });
// Colores de marca de prueba: oscuros, medios, claros y casi blancos.
const MARCAS = ["#534AB7", "#FFFFFF", "#F2C230", "#FFC0CB", "#000000", "#2FB3B0", "#E86A9A", "#7C8494", "#FF6600", "#00FF00"];
const dentro = (c: Caja, z: Caja = ZONA_CUADRICULA, margen = 0) => c.x >= z.x + margen && c.y >= z.y + margen && c.x + c.ancho <= z.x + z.ancho - margen && c.y + c.alto <= z.y + z.alto - margen;

describe("títulos cortos", () => {
  it("sin 'Parte k de N', sin signos sueltos, a lo sumo 5 palabras y 36 letras", () => {
    expect(tituloCorto("Parte 1 de 2. Los ahorros de mamá")).toBe("Los ahorros de mamá");
    expect(tituloCorto("¿Dónde quedó la plata de la casa?")).toBe("Dónde quedó la plata de");
    expect(tituloCorto("Extraordinariamente inconvenientemente desafortunadamente")).toBe("Extraordinariamente");
    expect(tituloCorto(null)).toBe("");
  });
  it("el plan acepta la portada como opcional y la recorta (nunca invalida el plan)", () => {
    const frases = [{ escena_id: "e1", acciones: [{ escena: "feed", accion: "aparece_anuncio", palabra: 1 }] }];
    expect(PlanIlustradoSchema.safeParse({ frases }).success).toBe(true);
    const p = PlanIlustradoSchema.parse({ frases, portada: { titulo: "Los ahorros de mamá que nadie vio venir nunca", subtitulo: "¡El anillo de la abuela!", extra: 1 } });
    expect(p.portada).toEqual({ titulo: "Los ahorros de mamá que", subtitulo: "El anillo de la abuela" });
  });
});

describe("zona segura: todo lo importante dentro del recorte 3:4 del perfil", () => {
  it("serie y reel suelto: textos, franja del subtítulo y objeto dentro de la zona (con margen)", () => {
    for (const d of [disenoPortada(base()), disenoPortada(base({ serie: null, titulo: "Vendí todo en una hora", objeto: "bolsa" }))]) {
      for (const t of d.textos) expect(dentro(t.caja, ZONA_CUADRICULA, 40), t.rol).toBe(true);
      if (d.franja) expect(dentro(d.franja, ZONA_CUADRICULA, 40)).toBe(true);
      expect(d.objeto && dentro(d.objeto.caja, ZONA_CUADRICULA, 40)).toBe(true);
    }
  });
  it("la cara de cualquier tipo de personaje queda dentro de la zona (el pecho puede salir por abajo)", () => {
    for (const tipo of TIPOS_PERSONAJE) {
      const p = proporciones(tipo);
      // Mismo encuadre que svgRetrato.
      const tope = p.cabeza.cy - p.cabeza.ry - 70;
      const lado = p.torso.y0 + 190 - tope;
      const k = CAJA_PERSONAJE.alto / lado;
      const cara = { x: CAJA_PERSONAJE.x + (p.cx - p.cabeza.rx - (p.cx - lado / 2)) * k, y: CAJA_PERSONAJE.y + (p.cabeza.cy - p.cabeza.ry - tope) * k, ancho: 2 * p.cabeza.rx * k, alto: 2 * p.cabeza.ry * k };
      expect(dentro(cara, ZONA_CUADRICULA, 20), tipo).toBe(true);
    }
  });
  it("el subtítulo no tapa la cabeza y el número no se mete en la franja", () => {
    const d = disenoPortada(base());
    const num = d.textos.find((t) => t.rol === "numero")!.caja;
    expect(num.y + num.alto).toBeLessThanOrEqual(d.franja!.y);
    expect(d.franja!.y + d.franja!.alto).toBeLessThanOrEqual(CAJA_PERSONAJE.y + 20);
  });
});

describe("contraste >= 4,5:1 con cualquier color de serie o de marca", () => {
  it("cada texto contra lo que tiene detrás (fondo, franja); ninguno sobre el halo", () => {
    const casos: DatosPortada[] = [...COLORES_SERIE.map((color) => base({ serie: { nombre: "X", color, parte: 2 } })), ...MARCAS.map((colorMarca) => base({ serie: null, titulo: "Vendí todo en una hora", colorMarca }))];
    for (const datos of casos) {
      const d = disenoPortada(datos);
      for (const t of d.textos) expect(contraste(t.color, t.sobre), `${t.rol} ${t.color}/${t.sobre}`).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
      // Ningún texto se apoya en el halo (el subtítulo va sobre su franja).
      for (const t of d.textos) if (t.rol !== "subtitulo") expect(t.caja.y + t.caja.alto, t.rol).toBeLessThanOrEqual(d.halo.cy - d.halo.r);
    }
  });
  it("los 10 colores que se pueden elegir (automático, los 8 de serie y la marca), en serie y en reel suelto, con cualquier marca", () => {
    const opciones = [null, ...COLORES_SERIE, ELECCION_MARCA] as const;
    expect(opciones).toHaveLength(10);
    for (const colorMarca of MARCAS)
      for (const eleccion of opciones) {
        const serie = { nombre: "Los ahorros de mamá", color: colorDeSerieDePlan("Los ahorros de mamá", colorMarca, null, "s", eleccion), parte: 2 };
        for (const datos of [base({ serie, colorMarca }), base({ serie: null, titulo: "Vendí todo en una hora", colorMarca, color: colorDeEleccion(eleccion, colorMarca) })]) {
          const d = disenoPortada(datos);
          const caso = `${eleccion ?? "auto"} / marca ${colorMarca} / ${datos.serie ? "serie" : "suelto"}`;
          expect(d.textos.length, caso).toBeGreaterThan(0);
          for (const t of d.textos) expect(contraste(t.color, t.sobre), `${caso}: ${t.rol} ${t.color}/${t.sobre}`).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
          if (d.franja) expect(contraste(d.franja.color, d.fondo), `${caso}: la franja se distingue`).toBeGreaterThan(1.1);
          // El color elegido se respeta (solo se toca si ni blanco ni tinta alcanzan).
          if (eleccion && eleccion !== ELECCION_MARCA) expect(d.fondo, caso).toBe(eleccion);
        }
      }
  });
  it("fondos claros: el texto pasa a tinta oscura en vez de oscurecer el color elegido", () => {
    const d = disenoPortada(base({ serie: { nombre: "X", color: "#F2C230", parte: 1 } }));
    expect(d.fondo).toBe("#F2C230");
    expect(d.textos.find((t) => t.rol === "numero")!.color).not.toBe("#FFFFFF");
    expect(d.textos.find((t) => t.rol === "numero")!.sombra).toBe(false);
  });
});

describe("color elegido", () => {
  it("solo acepta automático, la marca o uno de los 8 de serie", () => {
    expect(eleccionColor("marca")).toBe("marca");
    expect(eleccionColor("#b0303f")).toBe("#B0303F");
    expect(eleccionColor("#123456")).toBeNull();
    expect(eleccionColor("")).toBeNull();
    expect(Object.keys(NOMBRES_COLOR_SERIE).sort()).toEqual([...COLORES_SERIE].sort());
    expect(colorDeEleccion("marca", "#E86A9A")).toBe("#E86A9A");
    expect(colorDeEleccion(null, "#E86A9A")).toBeNull();
  });
  it("serie: el elegido manda sobre el automático, aunque cambie el nombre", () => {
    expect(colorDeSerieDePlan("Los ahorros de mamá", "#534AB7", null, "s", "#2C6E49")).toBe("#2C6E49");
    expect(colorDeSerieDePlan("Otro nombre", "#534AB7", null, "s", "#2C6E49")).toBe("#2C6E49");
    expect(colorDeSerieDePlan("X", "#E86A9A", null, "s", "marca")).toBe("#E86A9A");
  });
  it("aviso suave si el fondo se confunde con la ropa del personaje (sin cambiar la elección)", () => {
    const d = disenoPortada(base({ serie: { nombre: "X", color: COLORES_ROPA.turquesa, parte: 1 } }));
    expect(d.avisoRopa).toBe(true);
    expect(seConfundeConRopa("#6B2FA0", mama)).toBe(false);
    expect(disenoPortada(base()).avisoRopa).toBe(false);
  });
});

describe("serie: todas las partes iguales salvo número, subtítulo, cara y objeto", () => {
  it("mismo fondo, mismas cajas y fuentes; cambian solo el número, el subtítulo, la cara y el objeto", () => {
    const p1 = disenoPortada(base());
    const p2 = disenoPortada(base({ serie: { nombre: "Los ahorros de mamá", color: "#B0303F", parte: 2 }, subtitulo: "La billetera vacía", emocion: "alivio", objeto: "billetera" }));
    expect(p2.fondo).toBe(p1.fondo);
    expect(p2.halo).toEqual(p1.halo);
    expect(p2.franja).toEqual(p1.franja);
    const forma = (d: typeof p1) => d.textos.map(({ rol, caja, familia, peso, tamanoMax, color }) => ({ rol, caja, familia, peso, tamanoMax, color }));
    expect(forma(p2)).toEqual(forma(p1));
    expect(p2.textos.find((t) => t.rol === "numero")!.texto).toBe("2");
    expect(p2.personaje.svg).not.toBe(p1.personaje.svg); // otra cara
  });
  it("el color de la serie se aleja del color de la marca y de la ropa del protagonista", () => {
    const evitar = ["#534AB7", COLORES_ROPA.turquesa, COLORES_ROPA.amarillo];
    for (const nombre of ["Los ahorros de mamá", "La tienda vacía", "Mi primer cliente", "Serie 4"]) {
      const c = colorDeSerie(nombre, evitar);
      for (const e of evitar) expect(distanciaTono(c, e), `${nombre} vs ${e}`).toBeGreaterThanOrEqual(DISTANCIA_MINIMA_TONO);
      expect(colorDeSerie(nombre, evitar)).toBe(c); // siempre el mismo
    }
  });
});

// Plan mínimo de la historia de muestra (la hija y la mamá en la cocina).
const plan = (narracionObj: { objetos?: { id: string; tipo: string; en_mano_de?: string }[]; acciones?: { escena: string; accion: string; palabra: number }[] } = {}): PlanIlustrado => ({
  frases: [
    { escena_id: "e1", acciones: narracionObj.acciones ?? [{ escena: "k_casa", accion: "prota.triste", palabra: 0 }], emocion: "angustia" },
    { escena_id: "e2", acciones: [{ escena: "k_casa", accion: "mama.feliz", palabra: 0 }], emocion: "alivio" },
  ],
  composiciones: [ComposicionKitSchema.parse({ id: "k_casa", fondo: "cocina", personajes: [{ id: "prota", tipo: "emprendedora", posicion: "centro_izquierda" }, { id: "mama", tipo: "mama", posicion: "centro_derecha" }], objetos: narracionObj.objetos ?? [] })],
});

describe("objeto clave y personaje del episodio", () => {
  it("el objeto más nombrado gana; a igual cantidad, el de la acción principal; sin nada, ninguno", () => {
    expect(objetoClave(plan(), "La abuela le dejó un anillo. El anillo valía más que los ahorros")).toBe("anillo");
    expect(objetoClave(plan({ objetos: [{ id: "cartera", tipo: "billetera", en_mano_de: "mama" }, { id: "fajo", tipo: "billetes", en_mano_de: "prota" }], acciones: [{ escena: "k_casa", accion: "cartera.se_sacude", palabra: 0 }, { escena: "k_casa", accion: "cartera.destaca", palabra: 1 }] }), "Abrió la cartera y no había plata")).toBe("billetera");
    expect(objetoClave(plan(), "Ella cocinaba en silencio")).toBeNull();
  });
  it("las joyas nuevas del kit se dibujan, se sostienen en la mano y van en la portada", () => {
    for (const t of ["anillo", "collar", "pulsera", "piedra_preciosa"] as const) {
      expect(OBJETOS_PORTADA).toContain(t);
      expect(svgDeObjeto(t)?.svg).toMatch(/^<svg/);
      const c = ComposicionKitSchema.parse({ id: "k_joyeria", fondo: "tienda", personajes: [{ id: "prota", tipo: "vendedora", posicion: "centro" }], objetos: [{ id: "joya", tipo: t, en_mano_de: "prota" }] });
      expect(problemasComposicion(c), t).toEqual([]);
    }
    for (const t of OBJETOS_PORTADA) expect(svgDeObjeto(t), t).not.toBeNull();
  });
  it("la emoción principal es la que más dura (sin contar la neutra)", () => {
    expect(emocionPrincipal([{ emocion: "neutra", duracion_s: 9 }, { emocion: "angustia", duracion_s: 2 }, { emocion: "alivio", duracion_s: 3 }])).toBe("alivio");
    expect(emocionPrincipal([{ emocion: "neutra", duracion_s: 4 }])).toBe("neutra");
  });
  it("personajes: el protagonista primero; elegir otro cambia el dibujo; uno que ya no está vuelve al protagonista", () => {
    const pl = plan();
    const ps = personajesDelPlan(pl, "s");
    expect(ps.map((p) => p.id)).toEqual(["prota", "mama"]);
    expect(ps[1].etiqueta).toBe("Mamá");
    const entrada = { plan: pl, semilla: "s", frases: [{ id: "e1", narracion: "No alcanzaba", duracion_s: 2 }, { id: "e2", narracion: "Mamá sonrió", duracion_s: 3 }], colorMarca: "#534AB7", serie: { nombre: "Los ahorros de mamá", color: "#B0303F", parte: 2 }, titulo: null, subtitulo: null };
    expect(datosPortada({ ...entrada, personajeId: "mama" })!.aspecto.tipo).toBe("mama");
    expect(datosPortada({ ...entrada, personajeId: "fantasma" })!.aspecto.tipo).toBe("emprendedora");
    expect(datosPortada({ ...entrada, personajeId: null })!.emocion).toBe("alivio");
  });
  it("título y subtítulo: lo editado manda; si no, lo que propuso la IA", () => {
    const pl = { ...plan(), portada: { titulo: "Los ahorros de mamá", subtitulo: "La billetera vacía" } };
    const entrada = { plan: pl, semilla: "s", frases: [{ id: "e1", narracion: "x", duracion_s: 1 }], colorMarca: "#534AB7", serie: { nombre: "Los ahorros de mamá", color: "#B0303F", parte: 1 }, titulo: null, personajeId: null };
    expect(datosPortada({ ...entrada, subtitulo: null })!.subtitulo).toBe("La billetera vacía");
    expect(datosPortada({ ...entrada, subtitulo: "¿Quién la tomó?" })!.subtitulo).toBe("Quién la tomó");
    expect(datosPortada({ ...entrada, serie: null, subtitulo: null })).toMatchObject({ titulo: "Los ahorros de mamá", subtitulo: null });
  });
});
