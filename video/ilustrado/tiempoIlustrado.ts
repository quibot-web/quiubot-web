// Prototipo "reel ilustrado" (18 nov 2026, nueva dirección visual): un
// solo mundo 2.5D por reel, la cámara se mueve por él y cada cambio está
// amarrado a una palabra de la narración. Este archivo es puro (sin
// React): línea de tiempo global y cámara continua.
//
// Los tiempos vienen del mismo pipeline de voz del flujo real (alinear
// palabras + compactar pausas): cada escena dura (fin - inicio) de
// tiemposRender, una después de la otra, y cada palabra cae en
// (inicio de su escena) + (su inicio - inicio de la escena).
export type PalabraTiempo = { texto: string; inicio_s: number; fin_s: number };
export type TiemposIlustrado = {
  tiemposRender: { escena_id: string; inicio_s: number; fin_s: number }[];
  palabrasPorEscena: { escena_id: string; palabras: PalabraTiempo[] }[];
  segmentosAudio: { escena_id: string; tramos: { original: { inicio_s: number; fin_s: number }; compactado: { inicio_s: number; fin_s: number } }[] }[];
};

export type LineaDeTiempo = {
  fps: number;
  duracionCuadros: number;
  escenas: { id: string; desde: number; duracion: number; inicio_s: number }[];
  // Cuadro global del inicio de la palabra i de la escena "id".
  cuadroDePalabra: (id: string, indice: number) => number;
  // Todas las palabras con su cuadro global (subtítulos).
  palabras: { escena: string; texto: string; desde: number; hasta: number }[];
};

export function construirLineaDeTiempo(t: TiemposIlustrado, fps: number): LineaDeTiempo {
  // Cada escena empieza en round(tiempo REAL acumulado): sumar duraciones
  // ya redondeadas acumulaba medio cuadro de error por escena (la voz de
  // las últimas frases quedaba corrida, 23 nov 2026).
  let acumulado_s = 0;
  const escenas = t.tiemposRender.map((tr) => {
    const desde = Math.round(acumulado_s * fps);
    acumulado_s += tr.fin_s - tr.inicio_s;
    return { id: tr.escena_id, desde, duracion: Math.round(acumulado_s * fps) - desde, inicio_s: tr.inicio_s };
  });
  // Una frase sin audio propio (la voz por trozos no la alineó: inicio y
  // fin 0) suena dentro del tramo de la frase anterior; sus palabras
  // estimadas se ubican ahí, donde de verdad se oyen (si no, caían después
  // del final del reel: el cartel de la pregunta nunca aparecía).
  const referencia = (i: number) => {
    for (let k = i; k >= 0; k--) if (escenas[k].duracion > 0) return escenas[k];
    return escenas.find((x) => x.duracion > 0) ?? escenas[i];
  };
  const palabras = t.palabrasPorEscena.flatMap((pe) => {
    const i = escenas.findIndex((x) => x.id === pe.escena_id);
    const propia = escenas[i];
    const e = propia.duracion > 0 ? propia : referencia(i);
    const fin = e.desde + e.duracion;
    const ubicar = (s: number) => (propia.duracion > 0 ? e.desde + Math.round((s - e.inicio_s) * fps) : Math.max(e.desde, Math.min(fin, e.desde + Math.round((s - e.inicio_s) * fps))));
    return pe.palabras.map((p) => ({
      escena: pe.escena_id,
      texto: p.texto,
      desde: ubicar(p.inicio_s),
      hasta: ubicar(p.fin_s),
    }));
  });
  const cuadroDePalabra = (id: string, indice: number) => {
    const delaEscena = palabras.filter((p) => p.escena === id);
    const p = delaEscena[Math.min(indice, delaEscena.length - 1)];
    if (!p) throw new Error(`Palabra ${indice} de ${id} no existe`);
    return p.desde;
  };
  return { fps, duracionCuadros: Math.round(acumulado_s * fps), escenas, cuadroDePalabra, palabras };
}

// Cámara: puntos clave (cuadro -> centro del mundo y zoom) y movimiento
// suave entre ellos (ease in-out). Nunca corta: siempre interpola.
export type PuntoCamara = { cuadro: number; x: number; y: number; zoom: number };

// Seno in-out: la velocidad máxima es ~1,57 veces la promedio (con la
// cúbica era 3 veces) -- arranca y frena suave sin un tirón en el medio.
function suave(t: number): number {
  return 0.5 - Math.cos(Math.PI * t) / 2;
}

export function camaraEnCuadro(puntos: PuntoCamara[], frame: number): { x: number; y: number; zoom: number } {
  const orden = [...puntos].sort((a, b) => a.cuadro - b.cuadro);
  if (frame <= orden[0].cuadro) return orden[0];
  const ultimo = orden[orden.length - 1];
  if (frame >= ultimo.cuadro) return ultimo;
  const i = orden.findIndex((p) => p.cuadro > frame);
  const a = orden[i - 1];
  const b = orden[i];
  const t = suave((frame - a.cuadro) / Math.max(1, b.cuadro - a.cuadro));
  // El zoom se interpola en escala logarítmica (acercarse se siente parejo).
  const zoom = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * t);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, zoom };
}

// Silencio más largo entre palabras seguidas (en la línea de tiempo ya
// compactada) -- para el reporte y el test (máximo 0,6 s).
export function silencioMasLargo(linea: LineaDeTiempo): number {
  let maximo = 0;
  for (let i = 1; i < linea.palabras.length; i++) maximo = Math.max(maximo, linea.palabras[i].desde - linea.palabras[i - 1].hasta);
  return maximo / linea.fps;
}
