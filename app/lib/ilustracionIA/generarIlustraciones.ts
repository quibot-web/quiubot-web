// Orquestador de las ilustraciones por escena de un reel (fases 1 y 2):
//   1. Qué frases se ilustran (las del kit/objetos; nunca celular ni cartel).
//   2. La IA de texto describe cada escena y, en el episodio 1 de una serie,
//      crea la ficha de los protagonistas (personajes_nuevos).
//   3. Cada ficha nueva -> imagen de referencia (fondo transparente).
//   4. Cada escena -> UNA imagen, editando sobre las fichas de los
//      recurrentes que aparecen (así es la misma persona en cada episodio).
//   5. Control por visión; lo que falla se regenera UNA vez con la
//      corrección; si vuelve a fallar, esa frase queda con el kit (respaldo).
//   6. Se suben las aprobadas al Cloudinary del usuario.
// Las dependencias externas (IA de texto, subida, descarga) se inyectan.
import type { IlustracionIA, PlanIlustrado } from "@/video/ilustrado/motor/plan";
import { editarImagen, ErrorImagenUsuario, generarImagen, type CalidadImagen, type ModeloImagen } from "./openaiImagenes";
import { ESTILOS, type IdEstilo } from "./estilos";
import { construirPromptEscenas, frasesIlustrables, leerRespuestaEscenas, promptEscena, promptFicha, type PersonajeSerie, type RespuestaEscenas } from "./escenasIA";
import { revisarIlustraciones, type FichaQc } from "./qc";

export type Subida = { url: string; public_id: string };
export type DepsIlustraciones = {
  apiKey: string;
  llamarTexto: (prompt: string) => Promise<string>;
  subir: (bytes: Uint8Array, p: { carpeta: string; nombre: string; formato: "png" | "jpeg" }) => Promise<Subida>;
  descargar: (url: string) => Promise<Uint8Array>;
};

export type EntradaIlustraciones = {
  narraciones: { id: string; narracion: string }[];
  plan: PlanIlustrado;
  estilo: IdEstilo;
  calidad: CalidadImagen;
  modelo?: ModeloImagen;
  personajesSerie: PersonajeSerie[];
  negocio: string;
  carpetaEpisodio: string; // quiubot/<marca>/series/<serie>/episodios/<pieza>
  carpetaPersonajes: string; // quiubot/<marca>/series/<serie>/personajes
};

export type EstadoEscena = { escena_id: string; estado: "aprobada" | "regenerada" | "kit"; problema?: string; costoUsd: number; ms: number };
export type ResultadoIlustraciones = {
  ilustraciones: IlustracionIA[];
  personajesNuevos: (PersonajeSerie & { cloudinary_public_id: string })[];
  escenas: EstadoEscena[];
  costo: { imagenesUsd: number; fichasUsd: number; qcUsd: number; totalUsd: number };
  ms: number;
};

const CONCURRENCIA = 3;

async function enParalelo<T, R>(items: T[], fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCIA, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  }));
  return out;
}

export async function describirEscenas(entrada: Pick<EntradaIlustraciones, "narraciones" | "plan" | "personajesSerie" | "negocio">, llamarTexto: DepsIlustraciones["llamarTexto"], intentos = 3): Promise<{ ok: true; r: RespuestaEscenas; ilustrables: string[] } | { ok: false; errores: string[] }> {
  const ilustrables = frasesIlustrables(entrada.plan);
  let errores: string[] | undefined;
  for (let k = 1; k <= intentos; k++) {
    let crudo: unknown;
    try {
      crudo = JSON.parse(await llamarTexto(construirPromptEscenas({ ...entrada, ilustrables, erroresPrevios: errores })));
    } catch {
      errores = ["La respuesta no fue un JSON válido."];
      continue;
    }
    const leida = leerRespuestaEscenas(crudo, ilustrables, entrada.personajesSerie);
    if (leida.ok) return { ok: true, r: leida.r, ilustrables };
    errores = leida.errores;
  }
  return { ok: false, errores: errores ?? [] };
}

export async function generarIlustraciones(entrada: EntradaIlustraciones, deps: DepsIlustraciones): Promise<ResultadoIlustraciones> {
  const t0 = Date.now();
  const estilo = ESTILOS[entrada.estilo];
  const costo = { imagenesUsd: 0, fichasUsd: 0, qcUsd: 0, totalUsd: 0 };
  const vacio = (): ResultadoIlustraciones => ({ ilustraciones: [], personajesNuevos: [], escenas: [], costo, ms: Date.now() - t0 });
  if (frasesIlustrables(entrada.plan).length === 0) return vacio();

  // 2. Descripción de escenas (+ protagonistas nuevos).
  const desc = await describirEscenas(entrada, deps.llamarTexto);
  if (!desc.ok) throw new Error(`No se pudieron describir las escenas: ${desc.errores.join(" | ")}`);
  const { r } = desc;

  // 3. Fichas: las de la serie se descargan; las nuevas se generan.
  const fichas = new Map<string, { p: PersonajeSerie; bytes: Uint8Array; tipo: string }>();
  await Promise.all(entrada.personajesSerie.map(async (p) => fichas.set(p.clave, { p, bytes: await deps.descargar(p.imagen_url), tipo: "image/png" })));
  const personajesNuevos: ResultadoIlustraciones["personajesNuevos"] = [];
  await enParalelo(r.personajes_nuevos, async (n) => {
    const img = await generarImagen({ apiKey: deps.apiKey, modelo: entrada.modelo, calidad: entrada.calidad, prompt: promptFicha(estilo, n), fondo: "transparent", formato: "png" });
    costo.fichasUsd += img.costoUsd;
    const sub = await deps.subir(img.bytes, { carpeta: entrada.carpetaPersonajes, nombre: n.clave, formato: "png" });
    const p = { clave: n.clave, nombre: n.nombre, rol: n.rol, descripcion: n.descripcion, imagen_url: sub.url };
    personajesNuevos.push({ ...p, cloudinary_public_id: sub.public_id });
    fichas.set(n.clave, { p, bytes: img.bytes, tipo: "image/png" });
  });

  // 4. Una imagen por escena, sobre las fichas de sus recurrentes.
  const fraseDe = Object.fromEntries(entrada.narraciones.map((n) => [n.id, n.narracion]));
  type Generada = { escena: RespuestaEscenas["escenas"][number]; bytes: Uint8Array | null; costoUsd: number; ms: number; problema?: string };
  const generarUna = async (escena: RespuestaEscenas["escenas"][number], correccion?: string): Promise<Generada> => {
    const t = Date.now();
    const suyas = escena.personajes.map((c) => fichas.get(c)).filter((x): x is NonNullable<typeof x> => !!x);
    const prompt = promptEscena(estilo, escena, suyas.map((x) => x.p), correccion);
    const comun = { apiKey: deps.apiKey, modelo: entrada.modelo, calidad: entrada.calidad, prompt, formato: "jpeg" as const };
    try {
      const img = suyas.length ? await editarImagen({ ...comun, referencias: suyas.map((x, i) => ({ bytes: x.bytes, nombre: `ficha_${i}.png`, tipo: x.tipo })) }) : await generarImagen(comun);
      return { escena, bytes: img.bytes, costoUsd: img.costoUsd, ms: Date.now() - t };
    } catch (err) {
      return { escena, bytes: null, costoUsd: 0, ms: Date.now() - t, problema: err instanceof ErrorImagenUsuario ? "OpenAI rechazó la imagen (contenido)" : String(err).slice(0, 200) };
    }
  };
  const fichasQc: FichaQc[] = [...fichas.values()].map((f) => ({ clave: f.p.clave, nombre: f.p.nombre, bytes: f.bytes, tipo: f.tipo }));
  const revisar = async (gs: Generada[]) => {
    const conImagen = gs.filter((g) => g.bytes);
    if (!conImagen.length) return new Map<string, { aprobada: boolean; aceptable: boolean; problema?: string }>();
    const qc = await revisarIlustraciones(deps.apiKey, conImagen.map((g) => ({ escena_id: g.escena.escena_id, frase: fraseDe[g.escena.escena_id] ?? "", descripcion: g.escena.descripcion, bytes: g.bytes!, tipo: "image/jpeg", personajes: g.escena.personajes })), fichasQc);
    costo.qcUsd += qc.costoUsd;
    return new Map(qc.veredictos.map((v) => [v.escena_id, { aprobada: v.aprobada, aceptable: v.aceptable ?? v.aprobada, problema: v.problema ?? undefined }]));
  };

  const generadas = await enParalelo(r.escenas, (e) => generarUna(e));
  const veredictos = await revisar(generadas);
  const estados = new Map<string, EstadoEscena>();
  const aRegenerar: Generada[] = [];
  for (const g of generadas) {
    costo.imagenesUsd += g.costoUsd;
    const v = veredictos.get(g.escena.escena_id);
    if (g.bytes && v?.aprobada) estados.set(g.escena.escena_id, { escena_id: g.escena.escena_id, estado: "aprobada", costoUsd: g.costoUsd, ms: g.ms });
    else aRegenerar.push({ ...g, problema: g.problema ?? v?.problema ?? "no pasó el control" });
  }
  // 5. Una sola regeneración, con la corrección del control.
  const finales = new Map(generadas.filter((g) => estados.has(g.escena.escena_id)).map((g) => [g.escena.escena_id, g]));
  if (aRegenerar.length) {
    const segundas = await enParalelo(aRegenerar, (g) => generarUna(g.escena, g.problema));
    const v2 = await revisar(segundas);
    for (const g of segundas) {
      costo.imagenesUsd += g.costoUsd;
      const anterior = aRegenerar.find((x) => x.escena.escena_id === g.escena.escena_id)!;
      // Segundo intento: basta con que no tenga problemas graves.
      const ok = g.bytes && v2.get(g.escena.escena_id)?.aceptable;
      if (ok) finales.set(g.escena.escena_id, g);
      estados.set(g.escena.escena_id, {
        escena_id: g.escena.escena_id,
        estado: ok ? "regenerada" : "kit",
        problema: ok ? anterior.problema : (g.problema ?? v2.get(g.escena.escena_id)?.problema ?? anterior.problema),
        costoUsd: anterior.costoUsd + g.costoUsd,
        ms: anterior.ms + g.ms,
      });
    }
  }

  // 6. Subir las aprobadas.
  const ilustraciones: IlustracionIA[] = [];
  for (const escena of r.escenas) {
    const g = finales.get(escena.escena_id);
    if (!g?.bytes) continue;
    const sub = await deps.subir(g.bytes, { carpeta: entrada.carpetaEpisodio, nombre: escena.escena_id, formato: "jpeg" });
    ilustraciones.push({ escena_id: escena.escena_id, url: sub.url, camara: escena.camara, descripcion: escena.descripcion, frase: fraseDe[escena.escena_id] });
  }
  costo.totalUsd = Math.round((costo.imagenesUsd + costo.fichasUsd + costo.qcUsd) * 10000) / 10000;
  return { ilustraciones, personajesNuevos, escenas: r.escenas.map((e) => estados.get(e.escena_id)!).filter(Boolean), costo, ms: Date.now() - t0 };
}
