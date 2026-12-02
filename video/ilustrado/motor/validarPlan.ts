// Plan ilustrado que escribe la IA (fase 2): esquema estricto, reglas y
// ajuste con los tiempos reales de la voz. Puro.
//
// Datos reales, nunca inventados (regla del 18 nov 2026): la IA solo
// elige escena + acción + palabra. No hay ningún campo de texto que se
// muestre en pantalla (ni precio, ni descuento, ni reseñas, ni
// respuestas del chat): el esquema es estricto y rechaza cualquier campo
// extra. La única cadena libre es "metafora", que NUNCA se dibuja: es la
// explicación de la IA cuando el concepto no está en el catálogo.
import { tituloCorto } from "../portada/titulo";
import { z } from "zod";
import { normalizarEmocion } from "../efectos/emociones";
import { ElencoSchema, ID_PROTA } from "../kit/elenco";
import { esIdComposicion } from "../kit/catalogoKit";
import { CATALOGO, ESCENAS_SOLO_CODIGO, ICONOS_OPCION, ID_ESCENAS, MICRO, definicionAccion } from "./catalogo";
import { problemasDelPlan, type EscenarioPlan, type PlanIlustrado, MOVIMIENTOS_CAMARA_IA } from "./plan";
import { caminantesDePlan, crearRegistro, type Registro } from "./registro";
import { ComposicionKitSchema } from "../kit/catalogoKit";
import { problemasVariedad, VariedadSchema, type HuellaVisual } from "../kit/variedad";
import { DISTANCIA_MAXIMA_PUERTA, caminoDe, posicionesCercaDeLaPuerta, problemasComposicion } from "../kit/composicion";
import { PUERTAS } from "../kit/dibujoLugares";
import { esExtra } from "../kit/ambiente";
import { planoLimpio } from "./camara";
import { VestidoMarcaSchema, esLugarDeNegocio, type VestidoMarca } from "../kit/vestidoMarca";

// escena: del catálogo o una composición del kit ("k_..."); que exista y
// tenga la acción lo revisa problemasDelPlan con el registro del plan.
const AccionSchema = z
  .object({
    escena: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/),
    accion: z.string().min(1).max(40),
    palabra: z.number().int().min(0),
    objetivo: z.string().regex(/^[a-z][a-z0-9_]{0,20}$/).optional(),
  })
  .strict();

export const PlanIlustradoSchema = z
  .object({
    frases: z
      .array(
        z
          .object({
            escena_id: z.string().min(1),
            // Hasta 4 de la IA + las micro-acciones que inserta el arreglo de ritmo.
            acciones: z.array(AccionSchema).min(1).max(8),
            // Es solo una nota de la IA: si se pasa de 120 se recorta, nunca
            // invalida el plan (2 fallos en staging por esto).
            metafora: z
              .string()
              .transform((t) => (t.length > 120 ? `${t.slice(0, 117).replace(/\s+\S*$/, "")}…` : t))
              .optional(),
            // Emoción de la frase (lista cerrada). Lo desconocido es "neutra":
            // es un adorno, nunca invalida el plan.
            emocion: z.string().max(30).transform(normalizarEmocion).optional(),
          })
          .strict()
      )
      .min(1),
    // Portada (la IA propone; si se pasa de largo se recorta, nunca invalida el plan).
    portada: z.object({ titulo: z.string().max(200).transform(tituloCorto).optional(), subtitulo: z.string().max(200).transform(tituloCorto).optional() }).strip().optional(),
    // Elenco fijo (lo pone el código) y lo que falta en el kit (lo anota la IA).
    elenco: ElencoSchema.optional(),
    faltantes: z.array(z.object({ escena_id: z.string(), elemento: z.string().trim().min(2).max(60) }).strict()).max(12).optional(),
    // Ilustraciones por escena con IA (las pone el código, después).
    ilustracionesIA: z
      .array(z.object({ escena_id: z.string(), url: z.string().url(), camara: z.enum(MOVIMIENTOS_CAMARA_IA), descripcion: z.string().max(700).optional(), frase: z.string().max(600).optional() }).strict())
      .optional(),
    // Kit de escenas (visuales-v2): lugares con personajes y objetos.
    composiciones: z.array(ComposicionKitSchema).max(4).optional(),
    // Variedad entre reels (la pone el código, no la IA).
    variedad: VariedadSchema.optional(),
    // Historia narrada: los textos del cartel de opciones (los pone el código).
    opciones: z.object({ a: z.string().min(1).max(30), b: z.string().min(1).max(30), iconoA: z.enum(ICONOS_OPCION).optional(), iconoB: z.enum(ICONOS_OPCION).optional() }).strict().optional(),
    // Lo pone el código (escenarioDeNarracion).
    escenario: z.object({ rubro: z.enum(["ropa", "pasteleria", "belleza", "joyeria"]).optional(), mensajes: z.boolean().optional() }).strict().optional(),
    // Kit vestido con la marca (lo pone el código; solo cuentas del reel ilustrado).
    marca: VestidoMarcaSchema.optional(),
  })
  .strict();

// El escenario de un reel según lo que dice la voz (lo pone el código).
export function escenarioDeNarracion(narraciones: { narracion: string }[]): EscenarioPlan | undefined {
  const t = narraciones.map((n) => n.narracion).join(" ");
  const rubro = rubroDeTexto(t);
  const e: EscenarioPlan = { ...(rubro ? { rubro } : {}), ...(/whats\s?app|mensajes?\b|te escrib|escr[ií]ban/i.test(t) ? { mensajes: true } : {}) };
  return Object.keys(e).length ? e : undefined;
}

// Ritmo: la voz va a ~2,8 palabras por segundo; 7 palabras ~ 2,5 s. Es
// la GUÍA antes de la voz; la regla final es por tiempo (MAX_SEGUNDOS_SIN_CAMBIO).
export const MAX_PALABRAS_SIN_ACCION = 7;
// ~2 s (pedido del 30 nov 2026: "ningún plano igual más de ~2 s").
export const MAX_SEGUNDOS_SIN_CAMBIO = 2.0;
// Acciones seguidas en islas distintas: la cámara necesita viajar.
export const MIN_PALABRAS_ENTRE_ISLAS = 2;
// Con los tiempos reales: separación mínima entre islas distintas.
export const MIN_SEGUNDOS_ENTRE_ISLAS = 0.6;
// Una pantalla del celular (feed, chat, perfil) se queda al menos estas
// palabras antes de cambiar a otra (staging, pieza 67d87ce8: el plan
// saltaba entre feed, perfil y chat cada 1-2 s). No choca con el ritmo:
// dentro de esa permanencia, los cambios son acciones o micro-acciones
// de la MISMA pantalla.
export const MIN_PALABRAS_POR_PANTALLA = 4;
// Entre que alguien se va y vuelve a entrar (la salida se ve completa).
export const MIN_PALABRAS_IRSE_Y_VOLVER = 4;
// Entre dos que pasan de largo en el mismo lugar (de a uno, nunca dos a la vez).
export const MIN_PALABRAS_ENTRE_PASOS = 5;
export const HABLA_DE_ROPA = /\b(ropa|prendas?|boutique|vestidos?|camisas?|blusas?|jeans|moda)\b/i;
export const HABLA_DE_PASTELERIA = /\b(tortas?|pasteler[ií]as?|pasteles?|postres?|panader[ií]as?|ponqu[eé]s?|cupcakes?|reposter[ií]a)\b/i;
export const HABLA_DE_BELLEZA = /\b(cosm[eé]ticos?|cremas?|maquillajes?|belleza|labiales?|skincare|cuidado de la piel|perfumes?|serums?|sérums?)\b/i;
// Lo que la voz dice de la hora: de noche, los lugares van con "luz": "noche".
export const HABLA_DE_NOCHE = /\b(noches?|nocturn[oa]s?|madrugadas?|anochec\w*|medianoche)\b/i;
// Joyería (paquete joyería, 2 dic 2026): solo palabras del negocio (un
// "anillo de la abuela" en la cocina no hace de la historia una joyería).
export const HABLA_DE_JOYERIA = /\b(joyer[ií]as?|joyas?|joyeros?|joyeras?|aretes?|topitos?)\b/i;
export function rubroDeTexto(t: string): "ropa" | "pasteleria" | "belleza" | "joyeria" | undefined {
  return HABLA_DE_JOYERIA.test(t) ? "joyeria" : HABLA_DE_ROPA.test(t) ? "ropa" : HABLA_DE_PASTELERIA.test(t) ? "pasteleria" : HABLA_DE_BELLEZA.test(t) ? "belleza" : undefined;
}
// El lugar del negocio según el rubro (nunca la tienda de frascos genérica).
export const FONDO_DEL_RUBRO = { ropa: "tienda_ropa", pasteleria: "pasteleria", belleza: "tienda_belleza", joyeria: "joyeria" } as const;
const NOMBRE_DEL_RUBRO = { ropa: "ropa", pasteleria: "pastelería", belleza: "belleza o cosméticos", joyeria: "joyería" } as const;
// Lo que justifica celebrar o aplaudir en la frase.
// "meta" solo como objetivo ("tu meta"): "Meta" la empresa no justifica celebrar.
export const JUSTIFICA_CELEBRAR = /(logr|gan[oóaé]|vend[ií]|vendes|vende\b|compr[aó]|éxito|exito|felic|celebr|aplau|lo hiciste|funcion[oó]|resultado|(?:tu|la|su|mi) meta\b|r[eé]cord|genial|incre[ií]ble|por fin|¡)/i;

// Arreglo automático (29 nov 2026): un "celebra"/"aplaude" sin motivo en la
// frase pasa a "quieto" en vez de tumbar el plan (fallaba 3 veces seguidas
// con textos tipo lista, sin logros).
// Errores de forma que se arreglan solos (sin gastar otro intento de la IA):
// "feed.aparece_anuncio" en una escena del celular -> "aparece_anuncio", y
// una palabra después del final de la frase -> la última palabra.
export function arreglarFormaDeAcciones<P>(plan: P, escenas: { id: string; narracion: string }[]): { plan: P; ajustes: string[] } {
  const frases = (plan as { frases?: unknown }).frases;
  if (!Array.isArray(frases)) return { plan, ajustes: [] };
  const palabrasDe = Object.fromEntries(escenas.map((e) => [e.id, contarPalabras(e.narracion)]));
  const ajustes: string[] = [];
  const nuevas = frases.map((f: { escena_id?: string; acciones?: { escena?: string; accion?: string; palabra?: number }[] }) => {
    if (!f || !Array.isArray(f.acciones)) return f;
    const n = palabrasDe[f.escena_id ?? ""];
    return {
      ...f,
      acciones: f.acciones.map((a) => {
        let r = a;
        if (a && typeof a.escena === "string" && (ID_ESCENAS as readonly string[]).includes(a.escena) && typeof a.accion === "string" && a.accion.startsWith(`${a.escena}.`)) {
          ajustes.push(`${f.escena_id}: "${a.accion}" -> "${a.accion.slice(a.escena.length + 1)}"`);
          r = { ...r, accion: a.accion.slice(a.escena.length + 1) };
        }
        if (n && typeof r?.palabra === "number" && r.palabra > n - 1) {
          ajustes.push(`${f.escena_id}: ${r.accion} en la palabra ${r.palabra} -> ${n - 1} (la frase tiene ${n} palabras)`);
          r = { ...r, palabra: n - 1 };
        }
        return r;
      }),
    };
  });
  return { plan: { ...(plan as object), frases: nuevas } as P, ajustes };
}

export function repararEmocionesSinMotivo<P>(plan: P, escenas: { id: string; narracion: string }[]): { plan: P; ajustes: string[] } {
  const frases = (plan as { frases?: unknown }).frases;
  if (!Array.isArray(frases)) return { plan, ajustes: [] };
  const narracionDe = Object.fromEntries(escenas.map((e) => [e.id, e.narracion]));
  const ajustes: string[] = [];
  const nuevas = frases.map((f: { escena_id?: string; acciones?: { accion?: string; objetivo?: string }[] }) => {
    if (!f || !Array.isArray(f.acciones)) return f;
    return {
      ...f,
      acciones: f.acciones.map((a) => {
        const [quien, verbo] = String(a?.accion ?? "").split(".");
        if ((verbo === "celebra" || verbo === "aplaude") && !JUSTIFICA_CELEBRAR.test(narracionDe[f.escena_id ?? ""] ?? "")) {
          ajustes.push(`${f.escena_id}: ${a.accion} -> ${quien}.quieto (la frase no justifica celebrar)`);
          const { objetivo: _objetivo, ...resto } = a;
          return { ...resto, accion: `${quien}.quieto` };
        }
        return a;
      }),
    };
  });
  return { plan: { ...(plan as object), frases: nuevas } as P, ajustes };
}

export const contarPalabras = (narracion: string) => narracion.trim().split(/\s+/).filter(Boolean).length;
const islaEn = (registro: Registro) => (escena: string) => registro.escena(escena)?.isla ?? escena;

// Escenas del guion (id + narración) -> problemas del plan, en español,
// listos para devolverle a la IA en el reintento.
// historial: huellas de los últimos reels de la cuenta (variedad: la
// apertura no se repite).
// Historia narrada: las frases (escena_id) de la opción A y de la B.
export type OpcionesDeHistoria = { a: string; b: string };

// Solo kit (30 nov 2026, cuentas del reel ilustrado): las islas de objeto
// suelto (billetera, multitud, reloj, gráfica) dejaban "fondo negro con un
// objeto suelto"; cada frase va con una composición del kit (lugar +
// personaje u objeto), y el celular solo cuando la frase habla de la pantalla.
export const ISLAS_SUELTAS = ["billetera", "multitud", "reloj_cliente", "grafica"] as const;
export const HABLA_DE_PANTALLA = /celular|tel[eé]fono|pantalla|feed|publicaci[oó]n|\bpost\b|anuncio|\bchat|mensaje|whats\s?app|instagram|facebook|\bmeta\b|\blikes?\b|me gusta|coraz[oó]n|comentari|historias|promocion|bot[oó]n|perfil|seguidor|redes|\bvideo|\breel|scroll|desliz|escrib|notificaci|s[ií]gue(nos|me)|\bseguir/i;
// marca: el kit vestido con la marca (lugar principal). fuentesReales: lo
// que el usuario y la marca escribieron (datos reales): el certificado
// solo se muestra si la marca dice que lo entrega.
export type ReglasPlan = { historial?: HuellaVisual[]; opcionesDeHistoria?: OpcionesDeHistoria; soloKit?: boolean; conProta?: boolean; marca?: VestidoMarca | null; fuentesReales?: string };

// Objetos que afirman algo de la marca: solo si la marca lo escribió.
export const MARCA_ENTREGA_CERTIFICADO = /certificad|certificaci/i;
export function problemasDeDatosDeMarca(p: PlanIlustrado, reglas: ReglasPlan, escenas: { narracion: string }[]): string[] {
  const problemas: string[] = [];
  // Sin fuentes (revalidar un plan ya aprobado tras editar la voz) no se
  // vuelve a revisar: el plan nuevo siempre se genera con ellas.
  const fuentes = reglas.fuentesReales;
  for (const c of p.composiciones ?? [])
    for (const o of c.objetos)
      if (o.tipo === "certificado" && fuentes !== undefined && !MARCA_ENTREGA_CERTIFICADO.test(fuentes)) problemas.push(`${c.id}: "${o.id}" (certificado) no va: la marca no escribió que entrega certificado (dato real); quítalo o usa un estuche`);
  // El lugar principal de la marca: el negocio de la historia es el suyo,
  // salvo que la voz nombre otro negocio (la voz manda).
  const m = reglas.marca;
  if (m) {
    const rubro = rubroDeTexto(escenas.map((e) => e.narracion).join(" "));
    const otroNegocio = rubro && FONDO_DEL_RUBRO[rubro] !== m.lugar;
    if (!otroNegocio)
      for (const c of p.composiciones ?? []) if (esLugarDeNegocio(c.fondo) && c.fondo !== m.lugar) problemas.push(`${c.id}: el negocio de la historia es el de la marca: usa "fondo": "${m.lugar}" (su lugar principal), no "${c.fondo}"`);
  }
  return problemas;
}

export function problemasSoloKit(p: PlanIlustrado, escenas: { id: string; narracion: string }[], registro: Registro, conProta: boolean, opcionesDeHistoria?: OpcionesDeHistoria): string[] {
  const problemas: string[] = [];
  const narracion = Object.fromEntries(escenas.map((e) => [e.id, e.narracion]));
  // De noche: si la frase lo dice, los lugares de esa frase van de noche.
  for (const f of p.frases) {
    if (!HABLA_DE_NOCHE.test(narracion[f.escena_id] ?? "")) continue;
    for (const id of new Set(f.acciones.filter((a) => a.accion !== MICRO).map((a) => a.escena).filter(esIdComposicion))) {
      const c = (p.composiciones ?? []).find((x) => x.id === id);
      if (c && c.luz !== "noche") problemas.push(`${f.escena_id}: la frase dice que es de noche: la composición "${id}" va con "luz": "noche" (ventanas oscuras, lámparas encendidas)`);
    }
  }
  // El lugar del negocio es el de su rubro (la pastelería no va en la
  // tienda de frascos; la marca de cremas, en la tienda de belleza).
  const rubro = rubroDeTexto(escenas.map((e) => e.narracion).join(" "));
  if (rubro) {
    const fondo = FONDO_DEL_RUBRO[rubro];
    for (const c of p.composiciones ?? []) if (c.fondo === "tienda") problemas.push(`${c.id}: la historia es de ${NOMBRE_DEL_RUBRO[rubro]}: el negocio va en "fondo": "${fondo}", no en la tienda de estantes con frascos`);
    if ((p.composiciones ?? []).length && !(p.composiciones ?? []).some((c) => c.fondo === fondo)) problemas.push(`la historia es de ${NOMBRE_DEL_RUBRO[rubro]}: al menos una composición con "fondo": "${fondo}" (el negocio de la protagonista)`);
  }
  // Cada opción con su propia escena del kit: la protagonista haciendo esa
  // opción (no solo el celular), antes del cartel.
  if (opcionesDeHistoria && conProta) {
    for (const [letra, id] of [["A", opcionesDeHistoria.a], ["B", opcionesDeHistoria.b]] as const) {
      const f = p.frases.find((x) => x.escena_id === id);
      if (f && !f.acciones.some((a) => esIdComposicion(a.escena) && a.accion.startsWith(`${ID_PROTA}.`))) problemas.push(`${id}: la opción ${letra} se ilustra con su propia escena del kit: "${ID_PROTA}" haciendo esa opción (una acción "${ID_PROTA}.<verbo>" en una composición), además del celular si la frase lo nombra`);
    }
  }
  for (const f of p.frases) {
    if (f.acciones.some((a) => a.escena === "opciones")) continue; // el cartel final lo pone el código
    for (const a of f.acciones) if ((ISLAS_SUELTAS as readonly string[]).includes(a.escena)) problemas.push(`${f.escena_id}: "${a.escena}" es un objeto suelto sobre un fondo vacío; usa una composición del kit (un lugar con el personaje o el objeto)`);
    const reales = f.acciones.filter((a) => a.accion !== MICRO);
    const conCelular = reales.some((a) => registro.escena(a.escena)?.celular);
    const conKit = reales.some((a) => esIdComposicion(a.escena));
    if (!conCelular && !conKit) problemas.push(`${f.escena_id}: la frase necesita su escena completa: una composición del kit (lugar + personaje u objeto)`);
    if (conCelular && !HABLA_DE_PANTALLA.test(narracion[f.escena_id] ?? "")) problemas.push(`${f.escena_id}: el celular solo va cuando la frase habla de la pantalla (publicación, anuncio, chat, mensajes, likes); aquí usa una composición del kit`);
  }
  if (conProta && !(p.composiciones ?? []).some((c) => c.personajes.some((x) => x.id === ID_PROTA))) problemas.push(`el protagonista tiene que aparecer con id "${ID_PROTA}" en al menos una composición del kit`);
  return problemas;
}

export function validarPlanIlustrado(plan: unknown, escenas: { id: string; narracion: string }[], opciones: ReglasPlan = {}): string[] {
  const parseado = PlanIlustradoSchema.safeParse(plan);
  if (!parseado.success) return parseado.error.issues.map((i) => `${i.path.join(".") || "plan"}: ${i.message}`);
  const p = parseado.data as PlanIlustrado;
  const registro = crearRegistro(p.composiciones, "", { caminantes: caminantesDePlan(p) });
  const islaDe = islaEn(registro);
  const palabras = Object.fromEntries(escenas.map((e) => [e.id, contarPalabras(e.narracion)]));
  const problemas = [...(parseado.data.composiciones ?? []).flatMap((c) => problemasComposicion(c)), ...problemasDelPlan(p, palabras, registro), ...problemasVariedad(p, opciones.historial ?? []), ...(opciones.soloKit ? problemasSoloKit(p, escenas, registro, opciones.conProta ?? false, opciones.opcionesDeHistoria) : []), ...problemasDeDatosDeMarca(p, opciones, escenas)];

  // El cartel de opciones solo lo pone el código (con sus textos en el plan).
  if (!p.opciones && p.frases.some((f) => f.acciones.some((a) => (ESCENAS_SOLO_CODIGO as readonly string[]).includes(a.escena)))) problemas.push(`la escena "opciones" no está disponible: usa las del catálogo`);
  const ids = p.frases.map((f) => f.escena_id);
  const esperados = escenas.map((e) => e.id);
  if (ids.join("|") !== esperados.join("|")) problemas.push(`el plan debe tener una entrada por frase, en orden: ${esperados.join(", ")} (llegó: ${ids.join(", ")})`);
  // Entrar e irse (tanda 2): solo entra quien no está (al principio, si su
  // primera acción es entrar, o después de irse) y solo se va quien está;
  // quien se fue no hace nada hasta que vuelve a entrar.
  if (problemas.length === 0) {
    const presente = new Map<string, boolean>();
    const seFue = new Map<string, number>(); // palabra global en que se fue
    const ultimoPaso = new Map<string, number>(); // por lugar: palabra global del último que pasó de largo
    const inicioDe: Record<string, number> = {};
    let acum = 0;
    for (const e of escenas) {
      inicioDe[e.id] = acum;
      acum += palabras[e.id];
    }
    const enOrden = p.frases.flatMap((f) => f.acciones.map((a) => ({ ...a, frase: f.escena_id }))).filter((a) => registro.composicion(a.escena) && a.accion !== MICRO);
    for (const a of enOrden) {
      const [id, verbo] = a.accion.split(".");
      if (!registro.composicion(a.escena)!.personajes.some((u) => u.per.id === id)) continue;
      const clave = `${a.escena}|${id}`;
      if (!presente.has(clave)) presente.set(clave, verbo !== "entra" && verbo !== "pasa_de_largo");
      const esta = presente.get(clave)!;
      const pos = (inicioDe[a.frase] ?? 0) + a.palabra;
      // Por la puerta: quien entra o se va tiene que estar cerca de ella (el
      // plano muestra el recorrido entero, de su lugar a la puerta).
      const cu = registro.composicion(a.escena)!;
      const u = cu.personajes.find((x) => x.per.id === id)!;
      if ((verbo === "entra" || verbo === "se_va") && PUERTAS[cu.c.fondo] && Math.abs(caminoDe(u, cu.c.fondo)) > DISTANCIA_MAXIMA_PUERTA)
        problemas.push(`${a.frase}: "${id}" está muy lejos de la puerta de ${a.escena} para "${a.accion}"; ponlo en "posicion": ${posicionesCercaDeLaPuerta(cu.c.fondo).map((x) => `"${x}"`).join(" o ")}`);
      if (verbo === "entra") {
        if (esta) problemas.push(`${a.frase}: "${id}" ya está en ${a.escena} cuando "${a.accion}"; para que vuelva, primero ${id}.se_va (o quita esta entrada)`);
        // Irse y volver: la salida tiene que verse completa (~1,3 s caminando).
        const fue = seFue.get(clave);
        if (!esta && fue !== undefined && pos - fue < MIN_PALABRAS_IRSE_Y_VOLVER) problemas.push(`${a.frase}: "${id}" vuelve a entrar ${pos - fue} palabras después de irse; deja al menos ${MIN_PALABRAS_IRSE_Y_VOLVER} palabras entre ${id}.se_va y ${id}.entra (la salida tiene que verse completa)`);
        presente.set(clave, true);
      } else if (verbo === "pasa_de_largo") {
        const previo = ultimoPaso.get(a.escena);
        if (previo !== undefined && pos - previo < MIN_PALABRAS_ENTRE_PASOS) problemas.push(`${a.frase}: "${a.accion}" llega ${pos - previo} palabras después del anterior que pasa de largo en ${a.escena}; de a uno: deja al menos ${MIN_PALABRAS_ENTRE_PASOS} palabras entre los dos (o deja uno solo)`);
        ultimoPaso.set(a.escena, pos);
        if (esta) problemas.push(`${a.frase}: "${id}" ya está en ${a.escena}; quien pasa de largo no está antes (cruza y se va): usa otro personaje o quita sus otras acciones`);
        presente.set(clave, false);
      } else if (verbo === "se_va") {
        if (!esta) problemas.push(`${a.frase}: "${id}" no está en ${a.escena} cuando "${a.accion}"`);
        presente.set(clave, false);
        seFue.set(clave, pos);
      } else if (!esta) problemas.push(`${a.frase}: "${id}" se fue de ${a.escena} y no puede "${a.accion}" hasta que vuelva a entrar (${id}.entra)`);
    }
  }
  // El lugar es el que nombra la voz: si habla de ropa, la tienda de ropa
  // (revisión del episodio 1: la tienda de frascos no ayudaba a entender).
  const narracionTotal = escenas.map((e) => e.narracion).join(" ");
  if (HABLA_DE_ROPA.test(narracionTotal)) for (const c of p.composiciones ?? []) if (c.fondo === "tienda") problemas.push(`${c.id}: la narración habla de ropa: usa "fondo": "tienda_ropa" (percheros, ropa doblada, maniquí), no la tienda de estantes con frascos`);
  // Dos opciones, dos escenas: A y B no comparten ninguna (revisión del
  // episodio 1: las dos se ilustraban con el mismo feed y no ayudaban a decidir).
  if (opciones.opcionesDeHistoria) {
    const deFrase = (id: string) => new Set(p.frases.find((f) => f.escena_id === id)?.acciones.filter((a) => a.accion !== MICRO).map((a) => a.escena) ?? []);
    const a = deFrase(opciones.opcionesDeHistoria.a);
    const b = deFrase(opciones.opcionesDeHistoria.b);
    const comunes = [...a].filter((x) => b.has(x));
    if (comunes.length) problemas.push(`las opciones A (${opciones.opcionesDeHistoria.a}) y B (${opciones.opcionesDeHistoria.b}) repiten ${comunes.map((c) => `"${c}"`).join(", ")}: cada opción con su propia escena, que se vean distintas`);
  }
  // Emociones con motivo: celebrar o aplaudir solo si la frase lo justifica
  // (un logro, una venta, algo que salió bien), nunca "porque sí".
  const narracionDe = Object.fromEntries(escenas.map((e) => [e.id, e.narracion]));
  for (const f of p.frases)
    for (const a of f.acciones) {
      const verbo = a.accion.split(".")[1];
      if ((verbo === "celebra" || verbo === "aplaude") && !JUSTIFICA_CELEBRAR.test(narracionDe[f.escena_id] ?? "")) problemas.push(`${f.escena_id}: "${a.accion}" sin motivo: la frase no habla de un logro ni de algo que salió bien; usa una acción que muestre lo que dice (p. ej. <id>.acomoda, <id>.senala, <id>.quieto)`);
    }
  // Reglas de director (revisión de la v6): cada acción del kit se puede
  // mostrar con un plano limpio; si no, se le dice a la IA quién estorba.
  if (problemas.length === 0) {
    const vistas = new Set<string>();
    for (const f of p.frases)
      for (const a of f.acciones) {
        if (!registro.composicion(a.escena) || a.accion === MICRO) continue;
        const clave = `${a.escena}|${a.accion}|${a.objetivo ?? ""}`;
        if (vistas.has(clave)) continue;
        vistas.add(clave);
        const r = planoLimpio(a.escena, a.accion, a.objetivo, registro);
        const estorban = r.estorban.filter((id) => !esExtra(id));
        if (!r.ok) problemas.push(`${f.escena_id}: la cámara no puede mostrar "${a.accion}" sin cortar a alguien en el borde${estorban.length ? ` (estorban: ${estorban.join(", ")})` : ""}; deja espacio alrededor: mueve a esos personajes a otra posicion, al "plano": "fondo" o a un pupitre`);
      }
  }
  if (problemas.length > 0) return problemas;

  // Posición global de cada acción en palabras habladas desde el inicio
  // del reel ("pos", para el ritmo). Para separar lugares distintos, la
  // pausa entre frases (~0,25-0,4 s) cuenta como una palabra más
  // ("posConPausa"): la cámara viaja durante ella.
  const inicioFrase: Record<string, number> = {};
  const indiceFrase: Record<string, number> = {};
  let acumulado = 0;
  escenas.forEach((e, i) => {
    inicioFrase[e.id] = acumulado;
    indiceFrase[e.id] = i;
    acumulado += palabras[e.id];
  });
  // "e2[3] \"Meta\"": cómo se nombra una palabra en los mensajes de reintento.
  const textos = escenas.flatMap((e) => e.narracion.trim().split(/\s+/).filter(Boolean).map((t, i) => `${e.id}[${i}] "${t}"`));
  const etiquetaPalabra = (pos: number) => textos[pos] ?? `palabra ${pos}`;
  const globales = p.frases
    .flatMap((f) => f.acciones.map((a) => ({ ...a, frase: f.escena_id, pos: inicioFrase[f.escena_id] + a.palabra, posConPausa: inicioFrase[f.escena_id] + indiceFrase[f.escena_id] + a.palabra })))
    .sort((a, b) => a.pos - b.pos);

  if (globales[0].pos > 1) problemas.push(`${globales[0].frase}: la primera acción del reel debe ir en la palabra 0 o 1 (movimiento desde el inicio)`);
  for (let i = 1; i < globales.length; i++) {
    const a = globales[i - 1];
    const b = globales[i];
    if (b.pos - a.pos > MAX_PALABRAS_SIN_ACCION) {
      const candidatas = Array.from({ length: b.pos - a.pos - 1 }, (_, k) => a.pos + 1 + k)
        .filter((pos) => pos - a.pos <= MAX_PALABRAS_SIN_ACCION && b.pos - pos <= MAX_PALABRAS_SIN_ACCION)
        .map((pos) => etiquetaPalabra(pos));
      problemas.push(`${b.frase}: hay ${b.pos - a.pos} palabras sin ningún cambio antes de "${b.escena}.${b.accion}" (máximo ${MAX_PALABRAS_SIN_ACCION}); pon una acción en alguna de estas palabras: ${candidatas.join(", ")}`);
    }
    if (islaDe(a.escena) !== islaDe(b.escena) && b.posConPausa - a.posConPausa < MIN_PALABRAS_ENTRE_ISLAS) {
      problemas.push(`${b.frase}: "${a.escena}.${a.accion}" y "${b.escena}.${b.accion}" son de lugares distintos y están a ${b.pos - a.pos} palabra(s); sepáralas al menos ${MIN_PALABRAS_ENTRE_ISLAS} palabras`);
    }
  }
  // Reglas de pantallas del celular y del cierre (pieza 67d87ce8).
  const ultimaFrase = escenas[escenas.length - 1]?.id;
  for (const f of p.frases) {
    const palabrasUsadas = new Map<number, string>();
    for (const a of f.acciones) {
      const otra = palabrasUsadas.get(a.palabra);
      if (otra) problemas.push(`${f.escena_id}: "${otra}" y "${a.escena}.${a.accion}" están en la misma palabra ${etiquetaPalabra(inicioFrase[f.escena_id] + a.palabra)}; cada acción va en su propia palabra`);
      palabrasUsadas.set(a.palabra, `${a.escena}.${a.accion}`);
      if (a.escena === "perfil" && a.accion !== MICRO && f.escena_id !== ultimaFrase) {
        problemas.push(`${f.escena_id}: el perfil (Seguir) solo va en la última frase (${ultimaFrase}), que es el cierre; aquí usa feed, chat u otra escena`);
      }
    }
  }
  const toque = globales.find((g) => g.escena === "perfil" && g.accion === "toque_seguir");
  if (toque) {
    for (const g of globales) if (g.pos > toque.pos && g.escena !== "perfil") problemas.push(`${g.frase}: después de tocar Seguir no va nada más ("${g.escena}.${g.accion}" está después); el reel cierra en el perfil`);
  }
  // Cuánto dura cada pantalla del celular: desde su primera acción hasta
  // la primera acción de la pantalla que la reemplaza.
  let tramo: { escena: string; desde: number } | null = null;
  for (const g of globales) {
    if (islaDe(g.escena) !== "celular" || g.accion === MICRO) continue;
    if (!tramo) tramo = { escena: g.escena, desde: g.pos };
    else if (g.escena !== tramo.escena) {
      if (g.pos - tramo.desde < MIN_PALABRAS_POR_PANTALLA) {
        problemas.push(`${g.frase}: la pantalla "${tramo.escena}" del celular dura solo ${g.pos - tramo.desde} palabra(s) antes de cambiar a "${g.escena}"; cada pantalla se queda al menos ${MIN_PALABRAS_POR_PANTALLA} palabras (mueve "${g.escena}.${g.accion}" a ${etiquetaPalabra(tramo.desde + MIN_PALABRAS_POR_PANTALLA)} o después, o usa otra acción de "${tramo.escena}")`);
      }
      tramo = { escena: g.escena, desde: g.pos };
    }
  }

  const fin = acumulado - 1;
  const ultima = globales[globales.length - 1];
  if (fin - ultima.pos > MAX_PALABRAS_SIN_ACCION) problemas.push(`${ultima.frase}: las últimas ${fin - ultima.pos} palabras del reel no tienen ningún cambio (máximo ${MAX_PALABRAS_SIN_ACCION})`);
  return problemas;
}

// Con los tiempos reales de la voz: si dos acciones seguidas de islas
// distintas quedaron a menos de MIN_SEGUNDOS_ENTRE_ISLAS, la segunda se
// corre a la palabra siguiente de su frase (si existe y no choca). La
// cámara igual lo resuelve (llega hasta 0,8 s tarde); esto lo evita.
export function ajustarPlanConTiempos(plan: PlanIlustrado, palabrasPorEscena: { escena_id: string; palabras: { inicio_s: number }[] }[]): { plan: PlanIlustrado; ajustes: string[] } {
  const ajustes: string[] = [];
  const copia = copiar(plan);
  const islaDe = islaEn(crearRegistro(plan.composiciones));
  const tiempo = (frase: string, i: number) => palabrasPorEscena.find((p) => p.escena_id === frase)?.palabras[i]?.inicio_s;
  const todas = () =>
    copia.frases
      .flatMap((f) => f.acciones.map((a) => ({ a, frase: f.escena_id, t: tiempo(f.escena_id, a.palabra) ?? Infinity })))
      .sort((x, y) => x.t - y.t);
  for (let vuelta = 0; vuelta < 20; vuelta++) {
    const lista = todas();
    const i = lista.findIndex((x, k) => k > 0 && islaDe(lista[k - 1].a.escena) !== islaDe(x.a.escena) && x.t - lista[k - 1].t < MIN_SEGUNDOS_ENTRE_ISLAS);
    if (i === -1) break;
    const { a, frase } = lista[i];
    const total = palabrasPorEscena.find((p) => p.escena_id === frase)?.palabras.length ?? 0;
    let siguiente = a.palabra + 1;
    while (siguiente < total && (tiempo(frase, siguiente) ?? Infinity) - lista[i - 1].t < MIN_SEGUNDOS_ENTRE_ISLAS) siguiente++;
    if (siguiente >= total) break; // no hay a dónde correrla: la cámara lo resuelve
    ajustes.push(`${frase}: ${a.escena}.${a.accion} de la palabra ${a.palabra} a la ${siguiente}`);
    a.palabra = siguiente;
  }
  return { plan: copia, ajustes };
}

export function accionesDisponiblesTexto(solo?: readonly string[]): string {
  return ID_ESCENAS.filter((e) => !(ESCENAS_SOLO_CODIGO as readonly string[]).includes(e) && (!solo || solo.includes(e))).map((e) => `- ${e} (${CATALOGO[e].isla === "celular" ? "pantalla del celular" : "objeto del mundo"}):\n${Object.keys(CATALOGO[e].acciones).filter((a) => a !== MICRO).map((a) => `    · ${a}: ${definicionAccion(e, a)!.descripcion}`).join("\n")}`).join("\n");
}

// ---------- Arreglos de ritmo (fase 2, staging 23 nov 2026) ----------
// Con frases reales de 8-12 palabras la IA dejaba huecos de 8 palabras
// sin cambio y no lo corregía al reintentar. En vez de rechazar el plan
// (o adelantar la acción siguiente, que haría aparecer la imagen antes
// de que la voz la nombre), se inserta una MICRO-ACCIÓN neutra de la
// escena que está en pantalla en la mitad del hueco. Solo si no se
// puede, la acción siguiente se adelanta 1 palabra dentro de su frase.

type AccionUbicada = { frase: string; indiceFrase: number; accion: PlanIlustrado["frases"][number]["acciones"][number] };

// Conserva las composiciones del kit (antes solo copiaba las frases).
function copiar(plan: PlanIlustrado): PlanIlustrado {
  return { ...plan, frases: plan.frases.map((f) => ({ ...f, acciones: f.acciones.map((a) => ({ ...a })) })) };
}

function insertarMicro(plan: PlanIlustrado, frase: string, escena: string, palabra: number): boolean {
  const f = plan.frases.find((x) => x.escena_id === frase);
  const def = crearRegistro(plan.composiciones).escena(escena);
  if (!f || f.acciones.length >= 8 || !def || !(MICRO in def.acciones)) return false;
  if (f.acciones.some((a) => a.palabra === palabra)) return false;
  f.acciones.push({ escena, accion: MICRO, palabra });
  f.acciones.sort((x, y) => x.palabra - y.palabra);
  return true;
}

// Antes de la voz, por palabras (guía de 7 palabras).
export function repararRitmoPorPalabras(plan: PlanIlustrado, escenas: { id: string; narracion: string }[]): { plan: PlanIlustrado; ajustes: string[] } {
  const copia = copiar(plan);
  const ajustes: string[] = [];
  const largo = Object.fromEntries(escenas.map((e) => [e.id, contarPalabras(e.narracion)]));
  const inicio: Record<string, number> = {};
  let total = 0;
  for (const e of escenas) {
    inicio[e.id] = total;
    total += largo[e.id];
  }
  const ubicar = (pos: number) => {
    const e = escenas.find((x) => pos >= inicio[x.id] && pos < inicio[x.id] + largo[x.id]);
    return e ? { frase: e.id, palabra: pos - inicio[e.id] } : null;
  };
  for (let vuelta = 0; vuelta < 30; vuelta++) {
    const lista = copia.frases
      .filter((f) => inicio[f.escena_id] !== undefined)
      .flatMap((f, indiceFrase) => f.acciones.map((accion) => ({ frase: f.escena_id, indiceFrase, accion, pos: inicio[f.escena_id] + accion.palabra })))
      .sort((x, y) => x.pos - y.pos);
    if (lista.length === 0) break;
    // Huecos entre acciones y al final del reel (el final cuenta como una acción virtual).
    const fin = { pos: total, accion: null as AccionUbicada["accion"] | null, frase: "" };
    const pares = [...lista.map((x, k) => [x, lista[k + 1] ?? fin] as const)];
    const hueco = pares.find(([a, b]) => b.pos - a.pos > MAX_PALABRAS_SIN_ACCION);
    if (!hueco) break;
    const [a, b] = hueco;
    const medio = ubicar(a.pos + Math.floor((b.pos - a.pos) / 2));
    if (medio && insertarMicro(copia, medio.frase, a.accion.escena, medio.palabra)) {
      ajustes.push(`${medio.frase}: micro-acción de ${a.accion.escena} en la palabra ${medio.palabra} (hueco de ${b.pos - a.pos} palabras)`);
      continue;
    }
    // Sin micro-acción posible: la acción siguiente se adelanta 1 palabra dentro de su frase.
    if (b.accion && b.accion.palabra > 0) {
      ajustes.push(`${b.frase}: ${b.accion.escena}.${b.accion.accion} de la palabra ${b.accion.palabra} a la ${b.accion.palabra - 1}`);
      b.accion.palabra -= 1;
      continue;
    }
    break;
  }
  return { plan: copia, ajustes };
}

// Con la voz real, por tiempo: ningún tramo de más de 2,5 s sin cambio.
// La micro-acción va en la palabra más cercana a la mitad del tramo,
// a no menos de MIN_SEGUNDOS_ENTRE_ISLAS de la acción siguiente.
export function rellenarRitmoPorTiempo(
  plan: PlanIlustrado,
  palabrasPorEscena: { escena_id: string; palabras: { inicio_s: number; fin_s?: number }[] }[],
  maxSegundos = MAX_SEGUNDOS_SIN_CAMBIO
): { plan: PlanIlustrado; ajustes: string[] } {
  const copia = copiar(plan);
  const ajustes: string[] = [];
  const palabras = palabrasPorEscena.flatMap((p) => p.palabras.map((w, i) => ({ frase: p.escena_id, palabra: i, t: w.inicio_s })));
  if (palabras.length === 0) return { plan: copia, ajustes };
  const ultima = palabrasPorEscena[palabrasPorEscena.length - 1]?.palabras.at(-1);
  const finVoz = ultima?.fin_s ?? (ultima ? ultima.inicio_s + 0.4 : 0);
  const tiempo = (frase: string, i: number) => palabras.find((w) => w.frase === frase && w.palabra === i)?.t ?? Infinity;
  for (let vuelta = 0; vuelta < 40; vuelta++) {
    const lista = copia.frases.flatMap((f) => f.acciones.map((a) => ({ a, t: tiempo(f.escena_id, a.palabra) }))).sort((x, y) => x.t - y.t);
    if (lista.length === 0) break;
    const pares = lista.map((x, k) => [x, lista[k + 1] ?? { a: null, t: finVoz }] as const);
    const hueco = pares.find(([x, y]) => y.t - x.t > maxSegundos);
    if (!hueco) break;
    const [x, y] = hueco;
    const medio = (x.t + y.t) / 2;
    const candidata = palabras
      .filter((w) => w.t > x.t + 0.3 && w.t < y.t - (y.a ? MIN_SEGUNDOS_ENTRE_ISLAS : 0))
      .sort((p, q) => Math.abs(p.t - medio) - Math.abs(q.t - medio))[0];
    if (!candidata || !insertarMicro(copia, candidata.frase, x.a.escena, candidata.palabra)) {
      ajustes.push(`sin palabra para rellenar un tramo de ${(y.t - x.t).toFixed(1)} s después de ${x.a.escena}.${x.a.accion}`);
      break;
    }
    ajustes.push(`${candidata.frase}: micro-acción de ${x.a.escena} en la palabra ${candidata.palabra} (tramo de ${(y.t - x.t).toFixed(1)} s sin cambio)`);
  }
  return { plan: copia, ajustes };
}

// Tramo más largo sin cambio (segundos), para pruebas y registro.
export function tramoMasLargoSinCambio(plan: PlanIlustrado, palabrasPorEscena: { escena_id: string; palabras: { inicio_s: number; fin_s?: number }[] }[]): number {
  const t = (frase: string, i: number) => palabrasPorEscena.find((p) => p.escena_id === frase)?.palabras[i]?.inicio_s ?? Infinity;
  const tiempos = plan.frases.flatMap((f) => f.acciones.map((a) => t(f.escena_id, a.palabra))).sort((a, b) => a - b);
  const ultima = palabrasPorEscena[palabrasPorEscena.length - 1]?.palabras.at(-1);
  tiempos.push(ultima?.fin_s ?? (ultima ? ultima.inicio_s + 0.4 : 0));
  let maximo = 0;
  for (let i = 1; i < tiempos.length; i++) maximo = Math.max(maximo, tiempos[i] - tiempos[i - 1]);
  return maximo;
}

