import { describe, expect, it } from "vitest";
import { aplicarElenco, fichaDistinta, fichasDeHistorial, FichaKitSchema, ID_PROTA, tipoDelProta, type FichaKit } from "./elenco";
import { problemasSoloKit, validarPlanIlustrado } from "../motor/validarPlan";
import { construirPromptPlanIlustrado } from "../promptPlanIlustrado";
import { crearRegistro } from "../motor/registro";
import { agruparFaltantes } from "@/app/lib/faltantesKit";
import type { PlanIlustrado } from "../motor/plan";

const DANIELA: FichaKit = { nombre: "Daniela", tipo: "emprendedora", piel: "triguena", pelo: "castano", peinado: "rizado", ropa: "amarillo", ropa2: "azul", accesorio: "ninguno" };
const kit = (personajes: object[], fondo = "tienda") => ({ id: "k_tienda", fondo, personajes, objetos: [] });

describe("ficha de un personaje (Mis personajes)", () => {
  it("válida con los rasgos del kit; rechaza peinados de otro tipo, dos ropas iguales y bigote en una dueña", () => {
    expect(FichaKitSchema.safeParse(DANIELA).success).toBe(true);
    expect(FichaKitSchema.safeParse({ ...DANIELA, peinado: "colitas", tipo: "abuelo" }).success).toBe(false);
    expect(FichaKitSchema.safeParse({ ...DANIELA, ropa2: "amarillo" }).success).toBe(false);
    expect(FichaKitSchema.safeParse({ ...DANIELA, accesorio: "bigote" }).success).toBe(false);
    expect(FichaKitSchema.safeParse({ ...DANIELA, nombre: "" }).success).toBe(false);
  });

  it("aplicarElenco: 'prota' queda EXACTAMENTE con la ficha en todas las composiciones (lo que la IA puso se reemplaza)", () => {
    const plan: PlanIlustrado = {
      frases: [],
      composiciones: [
        kit([{ id: ID_PROTA, tipo: "vendedora", posicion: "centro", plano: "frente", mira: "derecha", pose: "parado", expresion: "normal", piel: "clara", pelo: "rubio" }]),
        { ...kit([{ id: ID_PROTA, tipo: "emprendedora", posicion: "izquierda", plano: "frente", mira: "derecha", pose: "acomodar", expresion: "feliz" }]), id: "k_otra" },
      ] as never,
    };
    const r = aplicarElenco(plan, { prota: DANIELA });
    for (const c of r.composiciones!) {
      const p = c.personajes.find((x) => x.id === ID_PROTA)!;
      expect([p.tipo, p.piel, p.pelo, p.peinado, p.ropa, p.ropa2, p.accesorio]).toEqual(["emprendedora", "triguena", "castano", "rizado", "amarillo", "azul", "ninguno"]);
    }
    // Pose y expresión las sigue decidiendo el plan.
    expect(r.composiciones![1].personajes[0].pose).toBe("acomodar");
    expect(r.elenco?.prota.nombre).toBe("Daniela");
    expect(fichasDeHistorial([r, null])).toEqual([DANIELA]);
    expect(tipoDelProta(plan)).toBe("vendedora");
  });

  it("protagonista nuevo distinto a los de reels anteriores: otra piel, pelo, peinado o ropa", () => {
    const nueva = fichaDistinta("emprendedora", [DANIELA], "pastelería");
    expect(FichaKitSchema.safeParse({ ...nueva, nombre: "x" }).success).toBe(true);
    const cambios = (["piel", "pelo", "peinado", "ropa", "ropa2", "accesorio"] as const).filter((k) => nueva[k] !== DANIELA[k]).length;
    expect(cambios).toBeGreaterThanOrEqual(4);
    // Determinista con la misma semilla; los mayores siempre canosos.
    expect(fichaDistinta("emprendedora", [DANIELA], "pastelería")).toEqual(nueva);
    expect(fichaDistinta("abuela", [], "s").pelo).toBe("canoso");
  });
});

describe("solo kit: escenas completas, celular solo cuando se nombra", () => {
  const escenas = [
    { id: "e1", narracion: "Tienes una pastelería y quedan ocho tortas" },
    { id: "e2", narracion: "Pagas un anuncio en Instagram" },
  ];
  const prota = { id: ID_PROTA, tipo: "emprendedora", posicion: "centro", plano: "frente", mira: "derecha", pose: "parado", expresion: "normal" };
  const base = (e1: object[], e2: object[], conProta = true): PlanIlustrado => ({ composiciones: [kit(conProta ? [prota] : [], "pasteleria")] as never, frases: [{ escena_id: "e1", acciones: e1 as never }, { escena_id: "e2", acciones: e2 as never }] });
  const reg = (p: PlanIlustrado) => crearRegistro(p.composiciones);

  it("válido: lugar del kit con prota y el celular en la frase que habla del anuncio", () => {
    const p = base([{ escena: "k_tienda", accion: "prota.acomoda", palabra: 1 }], [{ escena: "feed", accion: "aparece_anuncio", palabra: 2 }]);
    expect(problemasSoloKit(p, escenas, reg(p), true)).toEqual([]);
  });

  it("objeto suelto (billetera) = pantalla vacía: rechazado", () => {
    const p = base([{ escena: "billetera", accion: "sale_moneda", palabra: 1 }], [{ escena: "feed", accion: "aparece_anuncio", palabra: 2 }]);
    expect(problemasSoloKit(p, escenas, reg(p), true).join(" | ")).toMatch(/e1: "billetera" es un objeto suelto.*e1: la frase necesita su escena completa/);
  });

  it("celular en una frase que no habla de la pantalla: rechazado", () => {
    const p = base([{ escena: "chat", accion: "llega_mensaje", palabra: 1 }], [{ escena: "feed", accion: "aparece_anuncio", palabra: 2 }]);
    expect(problemasSoloKit(p, escenas, reg(p), true).join(" | ")).toMatch(/e1: el celular solo va cuando la frase habla de la pantalla/);
  });

  it("sin 'prota' en ninguna composición: rechazado", () => {
    const p = base([{ escena: "k_tienda", accion: "micro", palabra: 1 }], [{ escena: "feed", accion: "aparece_anuncio", palabra: 2 }], false);
    expect(problemasSoloKit(p, escenas, reg(p), true).join(" | ")).toMatch(/protagonista tiene que aparecer con id "prota"/);
  });

  it("el validador solo aplica estas reglas en modo solo kit (los planes viejos siguen valiendo)", () => {
    const p = base([{ escena: "billetera", accion: "sale_moneda", palabra: 1 }], [{ escena: "feed", accion: "aparece_anuncio", palabra: 2 }]);
    expect(validarPlanIlustrado(p, escenas).some((x) => /objeto suelto/.test(x))).toBe(false);
    expect(validarPlanIlustrado(p, escenas, { soloKit: true, conProta: true }).some((x) => /objeto suelto/.test(x))).toBe(true);
  });

  it("el prompt solo kit: sin islas sueltas, con prota fijo y la lista de faltantes", () => {
    const prompt = construirPromptPlanIlustrado(escenas, undefined, { conKit: true, soloKit: true, elenco: { prota: { tipo: "emprendedora", nombre: "Daniela" } } });
    expect(prompt).toContain('id "prota"');
    expect(prompt).toContain("Es Daniela, tipo \"emprendedora\"");
    expect(prompt).toContain('"faltantes"');
    expect(prompt).not.toMatch(/- billetera \(|- multitud \(|- reloj_cliente \(|- grafica \(/);
    expect(prompt).toMatch(/- feed \(pantalla del celular\)/);
  });
});

describe("faltantes del kit (admin)", () => {
  it("agrupa por elemento: lo pedido por más cuentas primero, con frases de ejemplo", () => {
    const g = agruparFaltantes([
      { elemento: "cremas", frase: "muestra tus cremas", user_id: "a", creado_en: "2026-11-30T10:00:00Z" },
      { elemento: "Cremas", frase: "cremas naturales", user_id: "b", creado_en: "2026-11-30T11:00:00Z" },
      { elemento: "maleta", frase: "con su maleta", user_id: "a", creado_en: "2026-11-29T10:00:00Z" },
      { elemento: "maleta", frase: "con su maleta", user_id: "a", creado_en: "2026-11-29T12:00:00Z" },
    ]);
    expect(g.map((x) => [x.elemento, x.veces, x.cuentas])).toEqual([["cremas", 2, 2], ["maleta", 2, 1]]);
    expect(g[0].ultimaVez).toBe("2026-11-30T11:00:00Z");
    expect(g[1].ejemplos).toEqual(["con su maleta"]);
  });
});
