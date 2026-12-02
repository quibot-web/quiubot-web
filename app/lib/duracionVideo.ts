// Duración real de las pistas de un reel (2 dic 2026, "Los ahorros de mamá ·
// Parte 2" salió de ~0:20 en Instagram siendo de 0:36). Puro: lo usan el
// navegador (antes de subir el render), la ruta que recibe el video y el
// publicador (antes de mandarlo a Instagram).
export const TOLERANCIA_DURACION_S = 0.3;

// ---------- MP4: duración de la pista de video y de la de audio ----------
// moov/trak/mdia/{hdlr (vide|soun), mdhd (timescale, duration)}. Si el mp4
// es fragmentado (mdhd en 0), suma las duraciones de muestra de cada
// moof/traf/trun (con los valores por defecto de trex/tfhd).
type Caja = { tipo: string; inicio: number; fin: number; datos: number; truncada?: boolean };
function cajas(v: DataView, inicio: number, fin: number): Caja[] {
  const res: Caja[] = [];
  let o = inicio;
  while (o + 8 <= fin) {
    let tam = v.getUint32(o);
    const tipo = String.fromCharCode(v.getUint8(o + 4), v.getUint8(o + 5), v.getUint8(o + 6), v.getUint8(o + 7));
    let cab = 8;
    if (tam === 1) {
      if (o + 16 > fin) break;
      tam = Number(v.getBigUint64(o + 8));
      cab = 16;
    } else if (tam === 0) tam = fin - o;
    if (tam < cab || o + tam > fin) {
      // Caja truncada (archivo cortado): se toma lo que haya.
      res.push({ tipo, inicio: o, fin, datos: o + cab, truncada: true });
      break;
    }
    res.push({ tipo, inicio: o, fin: o + tam, datos: o + cab });
    o += tam;
  }
  return res;
}
const hijo = (v: DataView, c: Caja | undefined, tipo: string) => (c ? cajas(v, c.datos, c.fin).find((x) => x.tipo === tipo) : undefined);
const hijos = (v: DataView, c: Caja | undefined, tipo: string) => (c ? cajas(v, c.datos, c.fin).filter((x) => x.tipo === tipo) : []);

// truncado: el archivo termina antes de lo que declaran sus cajas (una
// descarga o subida cortada: el moov al inicio seguiría diciendo 36 s).
export type DuracionesMp4 = { video: number | null; audio: number | null; truncado?: boolean };
export function duracionesMp4(bytes: Uint8Array): DuracionesMp4 {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const raiz = cajas(v, 0, bytes.byteLength);
  const moov = raiz.find((c) => c.tipo === "moov");
  const res: DuracionesMp4 = { video: null, audio: null, truncado: raiz.some((c) => c.truncada) };
  if (!moov) return res;
  const pistas = new Map<number, { tipo: "video" | "audio" | null; escala: number; duracion: number; porDefecto: number }>();
  for (const trak of hijos(v, moov, "trak")) {
    const tkhd = hijo(v, trak, "tkhd");
    const id = tkhd ? v.getUint32(tkhd.datos + (v.getUint8(tkhd.datos) === 1 ? 20 : 12)) : 0;
    const mdia = hijo(v, trak, "mdia");
    const hdlr = hijo(v, mdia, "hdlr");
    const mdhd = hijo(v, mdia, "mdhd");
    if (!hdlr || !mdhd) continue;
    const h = String.fromCharCode(v.getUint8(hdlr.datos + 8), v.getUint8(hdlr.datos + 9), v.getUint8(hdlr.datos + 10), v.getUint8(hdlr.datos + 11));
    const tipo = h === "vide" ? "video" : h === "soun" ? "audio" : null;
    const ver = v.getUint8(mdhd.datos);
    const escala = ver === 1 ? v.getUint32(mdhd.datos + 20) : v.getUint32(mdhd.datos + 12);
    const duracion = ver === 1 ? Number(v.getBigUint64(mdhd.datos + 24)) : v.getUint32(mdhd.datos + 16);
    pistas.set(id, { tipo, escala, duracion, porDefecto: 0 });
  }
  // Fragmentado: valores por defecto (trex) y suma de cada trun.
  const mvex = hijo(v, moov, "mvex");
  for (const trex of hijos(v, mvex, "trex")) {
    const p = pistas.get(v.getUint32(trex.datos + 4));
    if (p) p.porDefecto = v.getUint32(trex.datos + 12);
  }
  const fragmentos = new Map<number, number>();
  for (const moof of raiz.filter((c) => c.tipo === "moof")) {
    for (const traf of hijos(v, moof, "traf")) {
      const tfhd = hijo(v, traf, "tfhd");
      if (!tfhd) continue;
      const banderas = v.getUint32(tfhd.datos) & 0xffffff;
      const id = v.getUint32(tfhd.datos + 4);
      let o = tfhd.datos + 8;
      if (banderas & 0x1) o += 8;
      if (banderas & 0x2) o += 4;
      let porDefecto = pistas.get(id)?.porDefecto ?? 0;
      if (banderas & 0x8) porDefecto = v.getUint32(o);
      for (const trun of hijos(v, traf, "trun")) {
        const b = v.getUint32(trun.datos) & 0xffffff;
        const n = v.getUint32(trun.datos + 4);
        let q = trun.datos + 8;
        if (b & 0x1) q += 4;
        if (b & 0x4) q += 4;
        const paso = (b & 0x100 ? 4 : 0) + (b & 0x200 ? 4 : 0) + (b & 0x400 ? 4 : 0) + (b & 0x800 ? 4 : 0);
        let suma = 0;
        for (let i = 0; i < n && q + paso <= trun.fin; i++, q += paso) suma += b & 0x100 ? v.getUint32(q) : porDefecto;
        fragmentos.set(id, (fragmentos.get(id) ?? 0) + suma);
      }
    }
  }
  for (const [id, p] of pistas) {
    if (!p.tipo || !p.escala) continue;
    const unidades = p.duracion > 0 ? p.duracion : (fragmentos.get(id) ?? 0);
    if (unidades > 0 && res[p.tipo] === null) res[p.tipo] = unidades / p.escala;
  }
  return res;
}

// ¿Las dos pistas miden lo que dice el guion? null si está bien; si no, el motivo.
export function problemaDeDuracion(d: DuracionesMp4, esperadoS: number, tolerancia = TOLERANCIA_DURACION_S): string | null {
  const f = (s: number) => `${s.toFixed(1).replace(".", ",")} s`;
  if (d.truncado) return "el archivo del video está incompleto (cortado)";
  if (d.video === null) return "el video no tiene pista de imagen legible";
  if (d.audio === null) return "el video no tiene pista de audio legible";
  if (Math.abs(d.video - esperadoS) > tolerancia) return `la imagen dura ${f(d.video)} y el guion ${f(esperadoS)}`;
  if (Math.abs(d.audio - esperadoS) > tolerancia) return `el audio dura ${f(d.audio)} y el guion ${f(esperadoS)}`;
  return null;
}

// ---------- Cloudinary: la metadata de un video sin descargarlo ----------
// La cabecera Server-Timing de la entrega trae content-info con la duración
// del derivado (du) y del original (odu), en segundos, y sus bytes.
export function infoDeServerTiming(cabecera: string | null): { du: number | null; odu: number | null; bytes: number | null } {
  const num = (clave: string) => {
    const m = cabecera?.match(new RegExp(`(?:^|[,;\\s])${clave}=([0-9.]+)`));
    return m ? Number(m[1]) : null;
  };
  return { du: num("du"), odu: num("odu"), bytes: num("bytes") };
}

// La duración que el guion le da al reel (la del render): la del reel
// ilustrado es el fin de la última frase; si el guion no la trae, null.
export function duracionDeGuion(guion: unknown): number | null {
  const t = (guion as { tiemposRender?: { fin_s: number }[] } | null)?.tiemposRender;
  if (!Array.isArray(t) || t.length === 0) return null;
  const fin = Math.max(...t.map((x) => Number(x.fin_s) || 0));
  return fin > 0 ? fin : null;
}
