// La escena de la pregunta final ("¿Qué harías tú?", 30 nov 2026): la
// protagonista en su lugar, pensando (la mano en el mentón), con el cartel
// de A y B encima. La arma el código con la última composición en que
// actuó la protagonista (mismo lugar, misma luz, misma persona). Puro.
import type { Rect } from "../motor/geometria";
import type { Disparo, PlanIlustrado } from "../motor/plan";
import type { Registro } from "../motor/registro";
import { ID_PROTA } from "./elenco";
import { ubicarComposicion, type ComposicionUbicada } from "./composicion";
import type { ComposicionKit } from "./catalogoKit";

export const ID_PREGUNTA = "k_pregunta";

// Cómo se ve el lugar dentro del cartel (coordenadas de la isla del cartel,
// 900 x 1260): la cabeza de la protagonista arriba de la mitad de abajo,
// a ESCALA_PREGUNTA, y el lugar continúa MARGEN_PREGUNTA alrededor de la
// isla (la cámara deja ver un poco más que la isla: nunca el mundo oscuro).
export const ESCALA_PREGUNTA = 1.3;
export const TOPE_CABEZA_PREGUNTA = 600;
export const MARGEN_PREGUNTA = { x: 420, y: 760 } as const;

export function composicionDeLaPregunta(plan: Pick<PlanIlustrado, "composiciones" | "opciones">, registro: Registro, disparos: Disparo[], semilla = ""): ComposicionUbicada | undefined {
  if (!plan.opciones) return undefined;
  const conProta = (id: string) => registro.composicion(id)?.personajes.some((u) => u.per.id === ID_PROTA);
  const inicioCartel = disparos.find((d) => d.escena === "opciones")?.cuadro ?? Infinity;
  // La última composición con la protagonista antes del cartel (si no,
  // cualquiera con ella; si no hay protagonista, el cartel va solo).
  const antes = [...disparos].reverse().find((d) => d.cuadro <= inicioCartel && registro.composicion(d.escena) && conProta(d.escena))?.escena;
  const id = antes ?? (plan.composiciones ?? []).find((c) => conProta(c.id))?.id;
  const base = id ? registro.composicion(id) : undefined;
  const prota = base?.personajes.find((u) => u.per.id === ID_PROTA);
  if (!base || !prota) return undefined;
  const a = prota.aspecto;
  const c: ComposicionKit = {
    id: ID_PREGUNTA,
    fondo: base.c.fondo,
    // La pared de la variedad; la del negocio de la marca la vuelve a poner ubicarComposicion.
    ...(base.pared.startsWith("#") ? {} : { pared: base.pared as Exclude<typeof base.pared, `#${string}`> }),
    ...(base.c.luz ? { luz: base.c.luz } : {}),
    personajes: [{ id: ID_PROTA, tipo: a.tipo, posicion: "centro", plano: "frente", mira: "derecha", pose: "pensar", expresion: "atento", piel: a.piel, pelo: a.pelo, peinado: a.peinado, ropa: a.ropa, ropa2: a.ropa2, accesorio: a.accesorio }],
    objetos: [],
  };
  const cu = ubicarComposicion(c, semilla, undefined, base.marca);
  cu.personajes[0].aspecto = a;
  return cu;
}

// Lo que se ve del lugar (en coordenadas del lugar) y cómo se pone en la
// isla del cartel: isla = (lugar - origen) * ESCALA_PREGUNTA.
export function vistaDeLaPregunta(cu: ComposicionUbicada, anchoIsla: number): { origen: { x: number; y: number }; vista: Rect } {
  const u = cu.personajes[0];
  const topeCabeza = u.pies + (u.p.cabeza.cy - u.p.cabeza.ry - u.p.pies) * u.escala;
  const origen = { x: u.cx - anchoIsla / 2 / ESCALA_PREGUNTA, y: topeCabeza - TOPE_CABEZA_PREGUNTA / ESCALA_PREGUNTA };
  return { origen, vista: { x: origen.x - MARGEN_PREGUNTA.x / ESCALA_PREGUNTA, y: origen.y - MARGEN_PREGUNTA.y / ESCALA_PREGUNTA, ancho: (anchoIsla + 2 * MARGEN_PREGUNTA.x) / ESCALA_PREGUNTA, alto: (1260 + 2 * MARGEN_PREGUNTA.y) / ESCALA_PREGUNTA } };
}
