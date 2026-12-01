// Tanda 3 del kit (30 nov 2026): pastelería, tienda de belleza, influencer,
// dinero, caneca, delantal, la pose "pensar", la luz de noche, la escena de
// la pregunta (la protagonista pensando bajo el cartel) y el corte al cartel.
import { lucesDeIsla } from "./nocheEnPantalla";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { ComposicionKitSchema, FONDOS, type ComposicionKitEntrada } from "./catalogoKit";
import { accionesDeComposicion, problemasComposicion, ubicarComposicion } from "./composicion";
import { svgFondo } from "./dibujoLugares";
import { svgCuerpo, svgRetrato, type AspectoPersonaje } from "./dibujoPersonaje";
import { clave, piezasDeComposicion, urlsSinRasterizar } from "./piezas";
import { EscenaKit } from "./EscenaKit";
import { FichaKitSchema } from "./elenco";
import { composicionDeLaPregunta, ID_PREGUNTA } from "./pregunta";
import { estadoPose, posicionMano, proporciones } from "./poses";
import { crearRegistro } from "../motor/registro";
import { arreglarFormaDeAcciones, problemasSoloKit, rubroDeTexto } from "../motor/validarPlan";
import { planDeCamara, type Toma } from "../motor/camara";
import type { Disparo, PlanIlustrado } from "../motor/plan";
import { construirPromptPlanIlustrado } from "../promptPlanIlustrado";

const comp = (c: Omit<ComposicionKitEntrada, "id"> & { id?: string }) => ComposicionKitSchema.parse({ id: "k_lugar", ...c });
const prota = { id: "prota", tipo: "emprendedora", posicion: "centro", plano: "frente", mira: "derecha" } as const;

describe("tanda 3: lugares nuevos y luz de noche", () => {
  it("todos los lugares se dibujan de día y de noche; de noche los vidrios y el cielo se oscurecen", () => {
    for (const f of FONDOS) {
      if (f === "salon" || f === "estudio") continue; // el estudio no tiene vidrios: su noche es la capa
      const dia = svgFondo(f, "crema")!.svg;
      const noche = svgFondo(f, "crema", true)!.svg;
      expect(dia.length).toBeGreaterThan(1000);
      expect(noche).not.toEqual(dia);
      expect(noche).not.toContain("#BFE3F2"); // el vidrio de día
    }
    expect(svgFondo("calle", "crema", true)!.svg).toContain("#FFF4D6"); // luna y estrellas
  });

  it("una composición de noche pide su fondo nocturno (la capa de noche ya no es una imagen); de día, no", () => {
    const noche = ubicarComposicion(comp({ fondo: "pasteleria", luz: "noche", personajes: [prota], objetos: [] }), "s");
    const piezas = piezasDeComposicion(noche);
    expect(piezas.some((p) => p.clave === "fondo:pasteleria:" + noche.pared + ":noche")).toBe(true);
    expect(piezas.some((p) => p.clave.startsWith("noche:"))).toBe(false);
    // Suelto (cartel de la pregunta, puerta del celular): un lienzo de noche encima de todo, del tamaño de su vista.
    const vista = { x: 100, y: 200, ancho: 1300, alto: 2000 };
    const html = renderToStaticMarkup(createElement(EscenaKit, { cu: noche, frame: 30, fps: 30, d: {}, imagenes: urlsSinRasterizar(piezas), vista }));
    expect(html.lastIndexOf("<canvas")).toBeGreaterThan(html.lastIndexOf("<img"));
    expect(html).toContain("width:1300px;height:2000px");
    // En el mundo la pinta MundoIlustrado en pantalla: el EscenaKit no.
    expect(renderToStaticMarkup(createElement(EscenaKit, { cu: noche, frame: 30, fps: 30, d: {}, imagenes: urlsSinRasterizar(piezas), vista, sinNoche: true }))).not.toContain("<canvas");
  });
});

describe("tanda 3: objetos nuevos", () => {
  it("dónde va cada uno: la caja registradora sobre un mueble, horno y aro en el piso, la vitrina de postres solo en la pastelería", () => {
    expect(problemasComposicion(comp({ fondo: "pasteleria", personajes: [prota], objetos: [{ id: "caja", tipo: "caja_registradora", lugar: "piso_centro" }] })).join(" ")).toMatch(/va "sobre" un mueble/);
    expect(problemasComposicion(comp({ fondo: "pasteleria", personajes: [prota], objetos: [{ id: "horno", tipo: "horno", en_mano_de: "prota" }] })).join(" ")).toMatch(/va en el piso/);
    expect(problemasComposicion(comp({ fondo: "tienda", personajes: [prota], objetos: [{ id: "v", tipo: "vitrina_postres", lugar: "piso_derecha" }] })).join(" ")).toMatch(/no va en tienda/);
    expect(
      problemasComposicion(
        comp({
          fondo: "pasteleria",
          personajes: [{ ...prota, posicion: "izquierda" }],
          objetos: [
            { id: "mostrador", tipo: "mostrador", lugar: "piso_centro_derecha" },
            { id: "caja", tipo: "caja_registradora", sobre: "mostrador" },
            { id: "vitrina", tipo: "vitrina_postres", lugar: "piso_derecha", plano: "fondo" },
            { id: "billetes", tipo: "billetes", en_mano_de: "prota" },
          ],
        })
      )
    ).toEqual([]);
    // Nadie de pie delante del trípode (lo taparía).
    expect(problemasComposicion(comp({ fondo: "tienda_belleza", personajes: [{ ...prota, posicion: "centro_izquierda" }], objetos: [{ id: "tripode", tipo: "tripode", lugar: "piso_centro_izquierda", plano: "fondo" }] })).join(" ")).toMatch(/lo tapa/);
    // El labial y la crema van sobre el tocador.
    expect(problemasComposicion(comp({ fondo: "tienda_belleza", personajes: [{ ...prota, posicion: "izquierda" }], objetos: [{ id: "tocador", tipo: "tocador", lugar: "piso_centro_derecha" }, { id: "crema", tipo: "crema", sobre: "tocador" }] }))).toEqual([]);
  });

  it("volar a otro objeto solo existe si el destino está: la plata a la billetera o la caja, la torta a la caneca", () => {
    const sinDestino = ubicarComposicion(comp({ fondo: "pasteleria", personajes: [prota], objetos: [{ id: "billetes", tipo: "billetes", en_mano_de: "prota" }] }), "");
    expect(accionesDeComposicion(sinDestino)["billetes.se_guardan"]).toBeUndefined();
    const conBilletera = ubicarComposicion(
      comp({ fondo: "pasteleria", personajes: [prota, { ...prota, id: "cliente", tipo: "cliente", posicion: "derecha" }], objetos: [{ id: "billetes", tipo: "billetes", en_mano_de: "cliente" }, { id: "billetera", tipo: "billetera", en_mano_de: "prota" }] }),
      ""
    );
    expect(accionesDeComposicion(conBilletera)["billetes.se_guardan"]).toBeDefined();
    const conCaneca = ubicarComposicion(comp({ fondo: "pasteleria", personajes: [prota], objetos: [{ id: "torta", tipo: "torta", en_mano_de: "prota" }, { id: "caneca", tipo: "caneca", lugar: "piso_derecha" }] }), "");
    expect(accionesDeComposicion(conCaneca)["torta.a_la_basura"]).toBeDefined();
  });

  it("todos los objetos se dibujan y se animan sin romper el cuadro (dinero que vuela, horno, aro, trípode con corazones, cajón, caneca)", () => {
    const cu = ubicarComposicion(
      comp({
        fondo: "pasteleria",
        personajes: [{ ...prota, posicion: "izquierda" }, { id: "influ", tipo: "cliente", posicion: "derecha", plano: "fondo" }],
        objetos: [
          { id: "mostrador", tipo: "mostrador", lugar: "piso_centro", plano: "fondo" },
          { id: "caja", tipo: "caja_registradora", sobre: "mostrador" },
          { id: "billetes", tipo: "billetes", en_mano_de: "prota" },
          { id: "horno", tipo: "horno", lugar: "piso_centro_derecha", plano: "fondo" },
          { id: "aro", tipo: "aro_de_luz", lugar: "piso_derecha" },
          { id: "tripode", tipo: "tripode", lugar: "piso_centro_izquierda" },
          { id: "caneca", tipo: "caneca", lugar: "piso_izquierda", plano: "fondo" },
          { id: "monedas", tipo: "monedas", sobre: "mostrador" },
        ],
      }),
      ""
    );
    const d = { "billetes.se_guardan": [10], "horno.hornea": [5], "aro.se_enciende": [5], "tripode.graba": [5], "tripode.suben_corazones": [8], "caja.se_abre": [12], "monedas.caen": [6] };
    const imagenes = urlsSinRasterizar(piezasDeComposicion(cu));
    for (const k of ["extra:horno_luz", "extra:aro_encendido", "extra:corazon", "extra:seguidor", "extra:cajon", "extra:tapa_caneca"]) expect(imagenes[k]).toBeDefined();
    const en = (frame: number) => renderToStaticMarkup(createElement(EscenaKit, { cu, frame, fps: 30, d, imagenes }));
    // A mitad del vuelo los billetes van por encima; al llegar desaparecen adentro de la caja.
    expect(en(20)).toContain(imagenes["billetes"].url);
    expect(en(60)).not.toContain(imagenes["billetes"].url);
    // Si vuelve a guardarse en otra frase, reaparece en su lugar antes de volar otra vez.
    const dos = { ...d, "billetes.se_guardan": [10, 200] };
    const conDos = (frame: number) => renderToStaticMarkup(createElement(EscenaKit, { cu, frame, fps: 30, d: dos, imagenes }));
    expect(conDos(100)).not.toContain(imagenes["billetes"].url);
    expect(conDos(195)).toContain(imagenes["billetes"].url);
    // El aro encendido, la luz del horno, los corazones y el cajón abierto.
    const html = en(30);
    for (const k of ["extra:aro_encendido", "extra:horno_luz", "extra:corazon", "extra:cajon"]) expect(html).toContain(imagenes[k].url);
  });
});

describe("tanda 3: personajes", () => {
  const a: AspectoPersonaje = { tipo: "emprendedora", piel: "triguena", pelo: "castano", peinado: "rizado", ropa: "amarillo", ropa2: "azul", accesorio: "delantal" };
  it("el delantal se dibuja (solo adultos) y la ficha lo acepta para adultos, no para niños", () => {
    expect(svgCuerpo(a).svg).toContain("#FBF7F0");
    expect(svgCuerpo({ ...a, accesorio: "ninguno" }).svg).not.toContain("#FBF7F0");
    expect(FichaKitSchema.safeParse({ ...a, nombre: "Daniela" }).success).toBe(true);
    expect(FichaKitSchema.safeParse({ ...a, nombre: "Sofi", tipo: "nina", peinado: "colitas" }).success).toBe(false);
  });

  it("el retrato de Mis personajes es el mismo dibujo del kit (cara, pelo y ropa del personaje)", () => {
    const r = svgRetrato(a);
    expect(r.startsWith("<svg")).toBe(true);
    expect(r).toContain("#E2AF86"); // piel trigueña
    expect(r).toContain("#F2C230"); // ropa amarilla
    expect(r).not.toEqual(svgRetrato({ ...a, piel: "oscura" }));
  });

  it("pensar: la mano en el mentón (a la altura de la boca, frente a la cara)", () => {
    const p = proporciones("emprendedora");
    const e = estadoPose("pensar", 10, 30, p);
    const mano = posicionMano(p, e.mira, "mira");
    expect(Math.abs(mano.x - p.cx)).toBeLessThan(p.cabeza.rx);
    expect(mano.y).toBeGreaterThan(p.cabeza.cy + p.cabeza.ry * 0.6);
    expect(mano.y).toBeLessThan(p.cabeza.cy + p.cabeza.ry * 1.6);
  });
});

describe("tanda 3: lo que pide la narración", () => {
  const escenas = [
    { id: "e1", narracion: "Imagina que tienes una pastelería." },
    { id: "e2", narracion: "Es viernes en la noche y quedan ocho tortas." },
  ];
  const plan = (fondo: string, luz?: "noche"): PlanIlustrado => ({
    composiciones: [comp({ id: "k_p", fondo: fondo as never, ...(luz ? { luz } : {}), personajes: [prota], objetos: [] })],
    frases: [
      { escena_id: "e1", acciones: [{ escena: "k_p", accion: "prota.saluda", palabra: 1 }] },
      { escena_id: "e2", acciones: [{ escena: "k_p", accion: "prota.triste", palabra: 2 }] },
    ],
  });
  const reg = (p: PlanIlustrado) => crearRegistro(p.composiciones);

  it("la pastelería va en su lugar (no en la tienda de frascos) y de noche cuando la voz lo dice", () => {
    const enTienda = plan("tienda", "noche");
    expect(problemasSoloKit(enTienda, escenas, reg(enTienda), true).join(" | ")).toMatch(/"fondo": "pasteleria"/);
    const deDia = plan("pasteleria");
    expect(problemasSoloKit(deDia, escenas, reg(deDia), true).join(" | ")).toMatch(/e2: la frase dice que es de noche/);
    const bien = plan("pasteleria", "noche");
    expect(problemasSoloKit(bien, escenas, reg(bien), true)).toEqual([]);
    expect(rubroDeTexto("una marca de cosméticos naturales")).toBe("belleza");
  });

  it("cada opción con su propia escena del kit con la protagonista (no solo el celular)", () => {
    const op = [
      { id: "e1", narracion: "Opción A: guardar la plata." },
      { id: "e2", narracion: "Opción B: un anuncio en Instagram." },
    ];
    const p: PlanIlustrado = {
      composiciones: [comp({ id: "k_a", fondo: "tienda_ropa", personajes: [prota], objetos: [] })],
      frases: [
        { escena_id: "e1", acciones: [{ escena: "k_a", accion: "prota.feliz", palabra: 1 }] },
        { escena_id: "e2", acciones: [{ escena: "feed", accion: "aparece_anuncio", palabra: 2 }] },
      ],
    };
    expect(problemasSoloKit(p, op, reg(p), true, { a: "e1", b: "e2" }).join(" | ")).toMatch(/e2: la opción B se ilustra con su propia escena del kit/);
    const prompt = construirPromptPlanIlustrado(op, undefined, { conKit: true, soloKit: true, opcionesDeHistoria: { a: "e1", b: "e2" } });
    expect(prompt).toMatch(/se_guardan/);
    expect(prompt).toMatch(/"luz": "noche"/);
    expect(prompt).toMatch(/tienda_belleza/);
  });
});

describe("errores de forma que se arreglan solos", () => {
  it('"feed.aparece_anuncio" pasa a "aparece_anuncio" y una palabra fuera de la frase pasa a la última', () => {
    const r = arreglarFormaDeAcciones({ frases: [{ escena_id: "e1", acciones: [{ escena: "feed", accion: "feed.aparece_anuncio", palabra: 9 }, { escena: "k_x", accion: "prota.feliz", palabra: 1 }] }] }, [{ id: "e1", narracion: "uno dos tres cuatro" }]);
    expect(r.plan.frases[0].acciones).toEqual([{ escena: "feed", accion: "aparece_anuncio", palabra: 3 }, { escena: "k_x", accion: "prota.feliz", palabra: 1 }]);
    expect(r.ajustes).toHaveLength(2);
  });
});

describe("tanda 3: la pregunta final", () => {
  it("la escena de la pregunta es la protagonista pensando en su último lugar, igual que en la historia (misma luz)", () => {
    const c = comp({ id: "k_noche", fondo: "tienda_ropa", luz: "noche", personajes: [prota], objetos: [] });
    const registro = crearRegistro([c], "semilla");
    const disparos = [
      { escena: "k_noche", accion: "prota.triste", cuadro: 10 },
      { escena: "opciones", accion: "aparece", cuadro: 100 },
    ] as Disparo[];
    const cu = composicionDeLaPregunta({ composiciones: [c], opciones: { a: "A", b: "B" } }, registro, disparos, "semilla")!;
    expect(cu.c.id).toBe(ID_PREGUNTA);
    expect([cu.c.fondo, cu.c.luz, cu.personajes[0].per.pose]).toEqual(["tienda_ropa", "noche", "pensar"]);
    expect(cu.personajes[0].aspecto).toEqual(registro.composicion("k_noche")!.personajes.find((u) => u.per.id === "prota")!.aspecto);
    // Sin opciones, no hay pregunta.
    expect(composicionDeLaPregunta({ composiciones: [c] }, registro, disparos)).toBeUndefined();
  });

  it("al cartel se llega con un corte, nunca viajando por el mundo oscuro", () => {
    const celular: Toma = { desde: 0, ultimaAccion: 10, focos: [], encuadre: { x: 500, y: 1000, zoom: 1 }, celular: true, escena: "feed" };
    const cartel: Toma = { desde: 120, ultimaAccion: 120, focos: [], encuadre: { x: 3000, y: 1300, zoom: 0.875 }, celular: false, escena: "opciones" };
    const { puntos } = planDeCamara([celular, cartel], 300, 30, { esKit: () => false, pantalla: null, encuadreKit: () => null });
    const iLlega = puntos.findIndex((p) => p.x === 3000);
    expect(puntos[iLlega].cuadro - puntos[iLlega - 1].cuadro).toBe(1);
  });
});

describe("tanda 4: influencer, estudio y plano de la plata", () => {
  it("la influencer es un tipo propio (ficha válida) y, sin aro ni trípode, lleva su celular en la mano", async () => {
    const { conCelularDeInfluencer } = await import("./ambiente");
    expect(FichaKitSchema.safeParse({ nombre: "Vale", tipo: "influencer", piel: "morena", pelo: "negro", peinado: "mono", ropa: "rosado", ropa2: "azul", accesorio: "ninguno" }).success).toBe(true);
    const sola = comp({ fondo: "tienda_belleza", personajes: [{ ...prota, id: "influ", tipo: "influencer" }], objetos: [] });
    expect(conCelularDeInfluencer(sola).objetos).toEqual([expect.objectContaining({ tipo: "celular", en_mano_de: "influ" })]);
    const conAro = comp({ fondo: "estudio", personajes: [{ ...prota, id: "influ", tipo: "influencer", posicion: "izquierda" }], objetos: [{ id: "aro", tipo: "aro_de_luz", lugar: "piso_derecha" }] });
    expect(conCelularDeInfluencer(conAro).objetos).toHaveLength(1);
    expect(svgRetrato({ tipo: "influencer", piel: "morena", pelo: "negro", peinado: "mono", ropa: "rosado", ropa2: "azul", accesorio: "ninguno" })).toContain("#E8C34A"); // aretes y collar
  });

  it("el estudio se dibuja (de noche, con su capa de noche)", () => {
    expect(svgFondo("estudio", "celeste")!.svg.length).toBeGreaterThan(1000);
    // Sin vidrios: de noche lo oscurece la noche en pantalla (con la luz de sus lámparas del techo).
    expect(lucesDeIsla("estudio").length).toBeGreaterThan(1);
  });

  it("cuando la plata vuela a la billetera de alguien, la cámara la encuadra en plano medio (no de cuerpo entero)", () => {
    const cu = ubicarComposicion(
      comp({ fondo: "tienda_ropa", personajes: [{ ...prota, posicion: "centro_izquierda" }], objetos: [{ id: "m", tipo: "mostrador", lugar: "piso_centro_derecha" }, { id: "billetes", tipo: "billetes", sobre: "m" }, { id: "billetera", tipo: "billetera", en_mano_de: "prota" }] }),
      ""
    );
    const foco = accionesDeComposicion(cu)["billetes.se_guardan"].foco;
    const u = cu.personajes[0];
    expect(foco.y + foco.alto).toBeLessThan(u.pies - 150); // no llega a los pies
  });
});
