// Elenco de la marca ("Mis personajes", 30 nov 2026): personajes del kit
// con rasgos FIJOS (tipo, piel, pelo, peinado, ropa, accesorio) que el
// usuario arma y elige como protagonista. Puro.
//
// En el plan, la IA siempre llama "prota" al protagonista ("sec1", "sec2"
// a los secundarios); el CÓDIGO le impone después los rasgos de la ficha
// (aplicarElenco): así es la misma persona en todos los episodios sin
// depender de que la IA obedezca.
import { z } from "zod";
import { ACCESORIOS, COLORES_ROPA, PEINADOS, PELOS, PIELES, TIPOS_PERSONAJE, esAdulto, esMayor, type Accesorio, type ColorPelo, type ColorRopa, type Piel, type TipoPersonaje } from "./catalogoKit";
import { PEINADOS_POR_TIPO, hashTexto } from "./composicion";
import type { PlanIlustrado } from "../motor/plan";

export const ID_PROTA = "prota";
export const IDS_SECUNDARIOS = ["sec1", "sec2"] as const;
export const MAX_SECUNDARIOS = IDS_SECUNDARIOS.length;

// Cómo se llama cada tipo en "Mis personajes".
export const TIPO_PARA_USUARIO: Record<TipoPersonaje, string> = {
  emprendedora: "Dueña de negocio",
  emprendedor: "Dueño de negocio",
  vendedora: "Vendedora",
  vendedor: "Vendedor",
  cliente: "Cliente",
  mama: "Mamá",
  papa: "Papá",
  abuela: "Persona mayor (mujer)",
  abuelo: "Persona mayor (hombre)",
  influencer: "Influencer",
  profesora: "Profesora",
  nina: "Niña",
  nino: "Niño",
};

const ROPAS_FICHA = Object.keys(COLORES_ROPA) as [ColorRopa, ...ColorRopa[]];
export const FichaKitSchema = z
  .object({
    nombre: z.string().trim().min(1).max(40),
    tipo: z.enum(TIPOS_PERSONAJE),
    piel: z.enum(Object.keys(PIELES) as [Piel, ...Piel[]]),
    pelo: z.enum(Object.keys(PELOS) as [ColorPelo, ...ColorPelo[]]),
    peinado: z.enum(PEINADOS),
    ropa: z.enum(ROPAS_FICHA),
    ropa2: z.enum(ROPAS_FICHA),
    accesorio: z.enum(ACCESORIOS),
  })
  .strict()
  .superRefine((f, ctx) => {
    if (!PEINADOS_POR_TIPO[f.tipo].includes(f.peinado)) ctx.addIssue({ code: "custom", path: ["peinado"], message: `ese peinado no está disponible para ${TIPO_PARA_USUARIO[f.tipo]} (sí: ${PEINADOS_POR_TIPO[f.tipo].join(", ")})` });
    if (f.ropa === f.ropa2) ctx.addIssue({ code: "custom", path: ["ropa2"], message: "elige dos colores de ropa distintos" });
    if (f.accesorio === "bigote" && !["papa", "vendedor", "emprendedor", "abuelo", "cliente"].includes(f.tipo)) ctx.addIssue({ code: "custom", path: ["accesorio"], message: "el bigote solo está disponible para personajes hombres adultos" });
    if (f.accesorio === "delantal" && !esAdulto(f.tipo)) ctx.addIssue({ code: "custom", path: ["accesorio"], message: "el delantal solo está disponible para personajes adultos" });
  });
export type FichaKit = z.output<typeof FichaKitSchema>;

export const ElencoSchema = z.object({ prota: FichaKitSchema, secundarios: z.array(FichaKitSchema).max(MAX_SECUNDARIOS).optional() }).strict();
export type Elenco = z.output<typeof ElencoSchema>;

// Los rasgos de la ficha, impuestos a "prota" y "sec1/sec2" en todas las
// composiciones del plan. El elenco queda guardado en el plan (el episodio
// siguiente de la serie lo reutiliza).
export function aplicarElenco(plan: PlanIlustrado, elenco: Elenco): PlanIlustrado {
  const porId: Record<string, FichaKit> = { [ID_PROTA]: elenco.prota };
  (elenco.secundarios ?? []).forEach((f, i) => (porId[IDS_SECUNDARIOS[i]] = f));
  const composiciones = plan.composiciones?.map((c) => ({
    ...c,
    personajes: c.personajes.map((p) => {
      const f = porId[p.id];
      return f ? { ...p, tipo: f.tipo, piel: f.piel, pelo: f.pelo, peinado: f.peinado, ropa: f.ropa, ropa2: f.ropa2, accesorio: f.accesorio } : p;
    }),
  }));
  return { ...plan, ...(composiciones ? { composiciones } : {}), elenco };
}

// El tipo con que la IA puso al protagonista (para armarle una ficha nueva).
export function tipoDelProta(plan: PlanIlustrado): TipoPersonaje | null {
  for (const c of plan.composiciones ?? []) for (const p of c.personajes) if (p.id === ID_PROTA) return p.tipo;
  return null;
}

// Protagonista nuevo, lo más distinto posible de los de reels anteriores
// (que no son de la misma serie): se prueban combinaciones y gana la que
// más rasgos cambia frente a la más parecida del historial. Determinista
// con la semilla.
export function fichaDistinta(tipo: TipoPersonaje, historial: FichaKit[], semilla: string, nombre = "Protagonista"): FichaKit {
  const pieles = Object.keys(PIELES) as Piel[];
  const pelos = (Object.keys(PELOS) as ColorPelo[]).filter((c) => (esMayor(tipo) ? c === "canoso" : c !== "canoso" || tipo === "profesora"));
  const peinados = PEINADOS_POR_TIPO[tipo];
  const ropas = ROPAS_FICHA.filter((c) => c !== "blanco");
  const accesorios: Accesorio[] = ["papa", "vendedor", "emprendedor", "abuelo"].includes(tipo) ? ["ninguno", "gafas", "bigote"] : ["ninguno", "gafas"];
  const distancia = (a: FichaKit, b: FichaKit) =>
    (a.piel !== b.piel ? 3 : 0) + (a.pelo !== b.pelo ? 2 : 0) + (a.peinado !== b.peinado ? 2 : 0) + (a.ropa !== b.ropa ? 2 : 0) + (a.ropa2 !== b.ropa2 ? 1 : 0) + (a.accesorio !== b.accesorio ? 1 : 0) + (a.tipo !== b.tipo ? 2 : 0);
  let mejor: FichaKit | null = null;
  let mejorPuntaje = -1;
  for (let k = 0; k < 80; k++) {
    const h = hashTexto(`${semilla}:prota:${k}`);
    const ropa = ropas[h % ropas.length];
    const ropa2 = ropas.filter((c) => c !== ropa)[(h >>> 5) % (ropas.length - 1)];
    const candidata: FichaKit = { nombre, tipo, piel: pieles[(h >>> 9) % pieles.length], pelo: pelos[(h >>> 13) % pelos.length], peinado: peinados[(h >>> 17) % peinados.length], ropa, ropa2, accesorio: accesorios[(h >>> 21) % accesorios.length] };
    const puntaje = historial.length ? Math.min(...historial.map((x) => distancia(candidata, x))) : 0;
    if (puntaje > mejorPuntaje) {
      mejor = candidata;
      mejorPuntaje = puntaje;
    }
    if (!historial.length) break;
  }
  return mejor!;
}

// Las fichas de protagonista de planes anteriores (para no repetir).
export function fichasDeHistorial(planes: (PlanIlustrado | null | undefined)[]): FichaKit[] {
  return planes.flatMap((p) => (p?.elenco ? [p.elenco.prota] : []));
}
