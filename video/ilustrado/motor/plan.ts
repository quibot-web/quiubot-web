// Plan ilustrado de un reel: por cada escena del guion (frase narrada),
// qué acciones de qué escenas del catálogo dispara cada palabra. Puro.
// En la fase 2 lo escribe la IA (con validación); en la fase 1 lo usa el
// prototipo como dato fijo.
import type { VestidoMarca } from "../kit/vestidoMarca";
import type { Emocion } from "../efectos/emociones";
import type { Variedad } from "../kit/variedad";
import type { Elenco } from "../kit/elenco";
import type { LineaDeTiempo } from "../tiempoIlustrado";
import type { ComposicionKit } from "../kit/catalogoKit";
import type { OpcionesCartel } from "./catalogo";
import { crearRegistro, type Registro } from "./registro";

// escena: una del catálogo (feed, chat, billetera...) o el id de una
// composición del kit ("k_..."). En el kit, accion = "elemento.verbo" y
// objetivo (opcional) = otro elemento al que apunta (ej. lo que señala).
export type AccionPlan = { escena: string; accion: string; palabra: number; objetivo?: string };
// emocion: la marca la IA por frase (lista cerrada, efectos/emociones.ts); sin
// marca, "neutra". El código elige los efectos de imagen y sonido.
export type FrasePlan = { escena_id: string; acciones: AccionPlan[]; metafora?: string; emocion?: Emocion };
// variedad: pared, paleta de ropa y movimiento de cámara que eligió el
// código para este reel (lo leen los reels siguientes de la cuenta).
// opciones: los textos del cartel final de una historia narrada (los pone el código).
// escenario: lo que el código sabe de la historia por la narración (rubro,
// si se habla de mensajes): cambia las fotos ilustradas, el botón del
// anuncio y los mensajes del chat. Nunca lo escribe la IA.
export type EscenarioPlan = { rubro?: "ropa" | "pasteleria" | "belleza" | "joyeria"; mensajes?: boolean };
// Ilustraciones por escena generadas con IA (fase 1, 30 nov 2026): una
// imagen por frase, a pantalla completa ENCIMA del mundo del kit mientras
// dura esa frase. Si una frase no tiene ilustración, se ve el kit de
// siempre (respaldo automático). Las pone el código, nunca el plan de la IA.
export const MOVIMIENTOS_CAMARA_IA = ["acercar", "alejar", "paneo_izquierda", "paneo_derecha", "subir", "quieta"] as const;
export type MovimientoCamaraIA = (typeof MOVIMIENTOS_CAMARA_IA)[number];
// frase: el texto que ilustró; si la narración cambia, la ilustración se
// descarta (ver conIlustracionesVigentes) y esa frase vuelve al kit.
export type IlustracionIA = { escena_id: string; url: string; camara: MovimientoCamaraIA; descripcion?: string; frase?: string };

export function conIlustracionesVigentes(plan: PlanIlustrado, narraciones: { id: string; narracion: string }[]): PlanIlustrado {
  if (!plan.ilustracionesIA?.length) return plan;
  const texto = Object.fromEntries(narraciones.map((n) => [n.id, n.narracion.trim()]));
  const vigentes = plan.ilustracionesIA.filter((il) => il.frase === undefined || il.frase.trim() === texto[il.escena_id]);
  return { ...plan, ilustracionesIA: vigentes };
}
// elenco: los rasgos fijos de "prota" (y "sec1/sec2"), impuestos por el
// código (kit/elenco.ts). faltantes: lo que la narración nombra y el kit no
// tiene (se registra para agregarlo en las próximas tandas).
export type FaltanteKit = { escena_id: string; elemento: string };
// portada: lo que propone la IA para la portada (título de 3-5 palabras y
// subtítulo de intriga del capítulo). Opcional: la portada se arma igual.
export type PortadaPlan = { titulo?: string; subtitulo?: string };
export type PlanIlustrado = { frases: FrasePlan[]; portada?: PortadaPlan; composiciones?: ComposicionKit[]; variedad?: Variedad; opciones?: OpcionesCartel; escenario?: EscenarioPlan; ilustracionesIA?: IlustracionIA[]; elenco?: Elenco; faltantes?: FaltanteKit[]; marca?: VestidoMarca };

// Una acción ya con su cuadro global.
export type Disparo = AccionPlan & { cuadro: number; frase: string; inicioFrase: number };

export function problemasDelPlan(plan: PlanIlustrado, palabrasPorFrase: Record<string, number>, registro: Registro = crearRegistro(plan.composiciones)): string[] {
  const problemas: string[] = [];
  for (const f of plan.frases) {
    const total = palabrasPorFrase[f.escena_id];
    if (total === undefined) problemas.push(`${f.escena_id}: la frase no existe en la narración`);
    for (const a of f.acciones) {
      const def = registro.escena(a.escena);
      if (!def) problemas.push(`${f.escena_id}: escena desconocida "${a.escena}"`);
      else if (!def.acciones[a.accion]) problemas.push(`${f.escena_id}: la escena "${a.escena}" no tiene la acción "${a.accion}" (tiene: ${Object.keys(def.acciones).filter((x) => x !== "micro").join(", ")})`);
      if (a.objetivo !== undefined) {
        const cu = registro.composicion(a.escena);
        const existe = !!cu && (cu.personajes.some((u) => u.per.id === a.objetivo) || cu.objetos.some((o) => o.obj.id === a.objetivo));
        if (!existe) problemas.push(`${f.escena_id}: el objetivo "${a.objetivo}" de "${a.escena}.${a.accion}" no es un elemento de esa composición`);
      }
      if (total !== undefined && (!Number.isInteger(a.palabra) || a.palabra < 0 || a.palabra >= total)) problemas.push(`${f.escena_id}: palabra ${a.palabra} fuera de rango (0-${total - 1})`);
    }
  }
  return problemas;
}

export function resolverDisparos(plan: PlanIlustrado, linea: LineaDeTiempo): Disparo[] {
  const res: Disparo[] = [];
  for (const f of plan.frases) {
    const inicioFrase = linea.escenas.find((e) => e.id === f.escena_id)?.desde ?? 0;
    for (const a of f.acciones) res.push({ ...a, cuadro: linea.cuadroDePalabra(f.escena_id, a.palabra), frase: f.escena_id, inicioFrase });
  }
  return res.sort((a, b) => a.cuadro - b.cuadro);
}

// Cuadros de cada acción de una escena, en orden (para los componentes).
export type DisparosEscena = Record<string, number[]>;
export function disparosDeEscena(disparos: Disparo[], escena: string): DisparosEscena {
  const res: DisparosEscena = {};
  for (const d of disparos) if (d.escena === escena) (res[d.accion] ??= []).push(d.cuadro);
  return res;
}
