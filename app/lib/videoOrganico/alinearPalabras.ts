import type { PalabraConTiempo } from "./generarVoz";
import { normalizarPalabra as normalizarComparacion, palabrasDeTokenNumerico } from "./numerosEspanol";

// Fase B v2.0 (docs/diseno/plan_contenido_organico_fase_b_v2.md,
// punto 3). Whisper no garantiza alinear EXACTO con el texto que se
// le dio a TTS (puede fusionar, separar o transcribir distinto una
// palabra) -- en el caso normal (conteo exacto) se asigna por
// posición; si no coincide, se alinea por similitud de secuencia
// (LCS) en vez de fallar o alinear a ciegas. El control de calidad
// (video/visuales/validarEdicionDesdeAudio.ts lo complementa; esto es
// otro paso) usa el "puntaje" para marcar "desfase" si es muy bajo.

export type EscenaConNarracion = { id: string; narracion: string };
export type TiempoRenderEscena = { escena_id: string; inicio_s: number; fin_s: number };
export type PalabrasDeEscena = { escena_id: string; palabras: PalabraConTiempo[] };
// palabrasPorEscena -- el tiempo real de CADA palabra de la narración
// de esa escena, no solo el inicio/fin del conjunto (tiemposRender).
// video/visuales/index.tsx lo necesita para resolver "visual.eventos"
// (video/visuales/schema.ts), que apunta a una palabra puntual dentro
// de la narración de su propia escena, nunca a la escena completa.
// cobertura: cuántas palabras de cada frase encontró Whisper en la voz (las
// demás se interpolan). Una frase casi sin palabras encontradas = la voz
// no la dijo (TTS cortada), ver vozIncompleta.
export type CoberturaEscena = { escena_id: string; encontradas: number; total: number };
export type ResultadoAlineacion = { tiemposRender: TiempoRenderEscena[]; palabrasPorEscena: PalabrasDeEscena[]; puntaje: number; cobertura: CoberturaEscena[] };

// Mismo criterio de normalización en los dos lados (lo esperado y lo
// que transcribió Whisper) -- minúsculas, sin puntuación pegada a la
// palabra, espacios colapsados. Los números en letras son
// responsabilidad del prompt (la IA nunca escribe dígitos en
// narracion); esta función no los convierte, solo normaliza forma.
// Comparación tolerante (29 nov 2026): sin tildes ni signos dentro de la
// palabra ("Wi-Fi" = "wifi", "tú" = "tu"), igual en los dos lados.
function normalizarPalabra(palabra: string): string {
  return normalizarComparacion(palabra);
}

// Whisper a veces escribe en dígitos lo que la voz dijo en letras
// ("300.000", "20%", "$1.500.000", "2x1"): se reparte el tiempo de ese token
// entre las palabras que la voz realmente dijo.
export function expandirNumerosDeWhisper(palabras: PalabraConTiempo[]): PalabraConTiempo[] {
  const out: PalabraConTiempo[] = [];
  for (const p of palabras) {
    const dichas = /\d/.test(p.texto) ? palabrasDeTokenNumerico(p.texto) : null;
    if (!dichas || dichas.length === 0) {
      out.push(p);
      continue;
    }
    const paso = (p.fin_s - p.inicio_s) / dichas.length;
    dichas.forEach((texto, k) => out.push({ texto, inicio_s: p.inicio_s + paso * k, fin_s: p.inicio_s + paso * (k + 1) }));
  }
  return out;
}

function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// Iguales, o casi iguales si son palabras de 4+ letras ("Kiubot" ~
// "Quiubot"). Los números nunca son "parecidos": o coinciden o no.
function coinciden(a: string, b: string): boolean {
  if (a === b) return true;
  if (/\d/.test(a) || /\d/.test(b) || Math.min(a.length, b.length) < 4) return false;
  return distancia(a, b) <= Math.floor(Math.min(a.length, b.length) / 3);
}

function partirEnPalabras(texto: string): string[] {
  return texto
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(normalizarPalabra)
    .filter((p) => p.length > 0);
}

// Igual separación, SIN normalizar -- es lo que se muestra en pantalla
// (SubtitulosSincronizados.tsx). Bug real encontrado al revisar los
// cuadros del spike de ReelAutomatico: el subtítulo salía con la
// capitalización/puntuación que Whisper adivinó al transcribir
// ("Todos" con mayúscula a mitad de frase, porque Whisper decidió que
// ahí había un punto), no con la que la narración realmente escribió.
// Whisper es la única fuente de TIEMPO (inicio_s/fin_s); el TEXTO que
// se ve siempre es el que escribió la narración -- nunca lo que
// Whisper creyó escuchar.
function partirEnPalabrasOriginal(texto: string): string[] {
  return texto.trim().split(/\s+/).filter(Boolean);
}

// LCS clásico (DP O(n*m), de sobra para una narración de un reel --
// decenas de palabras, nunca miles) -- devuelve los pares de índices
// (iEsperada, jReal) que coinciden, en orden, maximizando la cantidad
// de coincidencias (nunca solo la primera que encuentra).
function alinearPorSimilitud(esperadas: string[], reales: string[]): Map<number, number> {
  const n = esperadas.length;
  const m = reales.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = coinciden(esperadas[i - 1], reales[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }

  const pares = new Map<number, number>();
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (coinciden(esperadas[i - 1], reales[j - 1]) && dp[i][j] === dp[i - 1][j - 1] + 1) {
      pares.set(i - 1, j - 1);
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  return pares;
}

export function alinearPalabras(escenas: EscenaConNarracion[], palabrasRealesCrudas: PalabraConTiempo[]): ResultadoAlineacion {
  const palabrasReales = expandirNumerosDeWhisper(palabrasRealesCrudas);
  const porEscena = escenas.map((e) => partirEnPalabras(e.narracion));
  const esperadas = porEscena.flat();
  const originales = escenas.map((e) => partirEnPalabrasOriginal(e.narracion)).flat();
  const reales = palabrasReales.map((p) => normalizarPalabra(p.texto));

  if (esperadas.length === 0 || palabrasReales.length === 0) {
    return {
      tiemposRender: escenas.map((e) => ({ escena_id: e.id, inicio_s: 0, fin_s: 0 })),
      palabrasPorEscena: escenas.map((e) => ({ escena_id: e.id, palabras: [] })),
      puntaje: 0,
      cobertura: escenas.map((e, i) => ({ escena_id: e.id, encontradas: 0, total: porEscena[i].length })),
    };
  }

  // Caso normal: el conteo coincide exacto -- asignación 1:1 por
  // posición, sin correr el LCS (más barato y, al coincidir el
  // conteo, igual de correcto).
  // Mismo conteo Y casi todas las palabras iguales en orden: par 1 a 1.
  // (Antes bastaba el conteo: dos diferencias que se compensaban corrían
  // todos los tiempos.)
  const coincideConteo = esperadas.length === palabrasReales.length && esperadas.filter((e, i) => coinciden(e, reales[i])).length >= esperadas.length * 0.8;
  const pares: Map<number, number> = coincideConteo
    ? new Map(esperadas.map((_, i) => [i, i]))
    : alinearPorSimilitud(esperadas, reales);

  // Tiempo asignado a cada palabra esperada: directo si está en
  // "pares", interpolado linealmente entre los vecinos alineados más
  // cercanos si no (y en los bordes, el tiempo del vecino alineado más
  // cercano, sin extrapolar hacia afuera del audio real).
  const tiempos: PalabraConTiempo[] = esperadas.map((_, i) => {
    const j = pares.get(i);
    const texto = originales[i];
    if (j !== undefined) return { texto, inicio_s: palabrasReales[j].inicio_s, fin_s: palabrasReales[j].fin_s };
    return { texto, inicio_s: NaN, fin_s: NaN };
  });

  for (let i = 0; i < tiempos.length; i++) {
    if (!Number.isNaN(tiempos[i].inicio_s)) continue;
    let antes = i - 1;
    while (antes >= 0 && Number.isNaN(tiempos[antes].inicio_s)) antes--;
    let despues = i + 1;
    while (despues < tiempos.length && Number.isNaN(tiempos[despues].inicio_s)) despues++;

    if (antes < 0 && despues >= tiempos.length) {
      tiempos[i] = { texto: tiempos[i].texto, inicio_s: 0, fin_s: 0 };
    } else if (antes < 0) {
      tiempos[i] = { texto: tiempos[i].texto, inicio_s: tiempos[despues].inicio_s, fin_s: tiempos[despues].inicio_s };
    } else if (despues >= tiempos.length) {
      tiempos[i] = { texto: tiempos[i].texto, inicio_s: tiempos[antes].fin_s, fin_s: tiempos[antes].fin_s };
    } else {
      const t = (i - antes) / (despues - antes);
      const inicio = tiempos[antes].fin_s + (tiempos[despues].inicio_s - tiempos[antes].fin_s) * t;
      tiempos[i] = { texto: tiempos[i].texto, inicio_s: inicio, fin_s: inicio };
    }
  }

  const tiemposRender: TiempoRenderEscena[] = [];
  const palabrasPorEscena: PalabrasDeEscena[] = [];
  let cursor = 0;
  for (let indiceEscena = 0; indiceEscena < escenas.length; indiceEscena++) {
    const cantidad = porEscena[indiceEscena].length;
    const delaEscena = tiempos.slice(cursor, cursor + cantidad);
    cursor += cantidad;
    palabrasPorEscena.push({ escena_id: escenas[indiceEscena].id, palabras: delaEscena });
    if (delaEscena.length === 0) {
      tiemposRender.push({ escena_id: escenas[indiceEscena].id, inicio_s: 0, fin_s: 0 });
      continue;
    }
    tiemposRender.push({
      escena_id: escenas[indiceEscena].id,
      inicio_s: delaEscena[0].inicio_s,
      fin_s: delaEscena[delaEscena.length - 1].fin_s,
    });
  }

  const puntaje = pares.size / esperadas.length;
  const cobertura: CoberturaEscena[] = [];
  let desde = 0;
  for (let k = 0; k < escenas.length; k++) {
    const total = porEscena[k].length;
    let encontradas = 0;
    for (let i = desde; i < desde + total; i++) if (pares.has(i)) encontradas++;
    cobertura.push({ escena_id: escenas[k].id, encontradas, total });
    desde += total;
  }
  return { tiemposRender, palabrasPorEscena, puntaje, cobertura };
}

// ¿La voz llegó incompleta? (24 nov 2026: una TTS de la narración de la
// torta llegó cortada, 6,3 s en vez de ~10 s: Whisper no encontró la última
// frase, que quedó con 0,17 s interpolados. El control después del render
// lo habría visto recién con el video hecho.) Se mira antes de seguir:
// el puntaje global y que cada frase tenga al menos la mitad de sus
// palabras en la voz.
export const PUNTAJE_MINIMO_ALINEACION = 0.85;
export const COBERTURA_MINIMA_FRASE = 0.5;
export function vozIncompleta(a: Pick<ResultadoAlineacion, "puntaje" | "cobertura">): string[] {
  const hallazgos: string[] = [];
  if (a.puntaje < PUNTAJE_MINIMO_ALINEACION) hallazgos.push(`la voz solo dice el ${Math.round(a.puntaje * 100)} % de las palabras del guion`);
  for (const c of a.cobertura) if (c.total > 0 && c.encontradas / c.total < COBERTURA_MINIMA_FRASE) hallazgos.push(`${c.escena_id}: la voz dice ${c.encontradas} de ${c.total} palabras de la frase`);
  return hallazgos;
}
