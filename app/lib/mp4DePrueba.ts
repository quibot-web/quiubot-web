// SOLO PRUEBAS: un mp4 mínimo (cajas reales, sin imagen ni sonido de verdad)
// con una pista de video y una de audio de la duración pedida. fragmentado:
// mdhd en 0 y la duración en moof/traf/trun (como algunos codificadores web).
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const caja = (tipo: string, ...cuerpo: number[][]): number[] => {
  const datos = cuerpo.flat();
  return [...u32(8 + datos.length), ...[...tipo].map((c) => c.charCodeAt(0)), ...datos];
};
const completa = (tipo: string, version: number, flags: number, ...cuerpo: number[][]) => caja(tipo, [version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...cuerpo);

function pista(id: number, handler: "vide" | "soun", escala: number, unidades: number): number[] {
  const tkhd = completa("tkhd", 0, 3, u32(0), u32(0), u32(id), u32(0), u32(unidades), new Array(60).fill(0));
  const mdhd = completa("mdhd", 0, 0, u32(0), u32(0), u32(escala), u32(unidades), [0, 0, 0, 0]);
  const hdlr = completa("hdlr", 0, 0, u32(0), [...handler].map((c) => c.charCodeAt(0)), new Array(12).fill(0), [0]);
  return caja("trak", tkhd, caja("mdia", mdhd, hdlr));
}

export function mp4DePrueba(p: { video: number; audio: number; fragmentado?: boolean; mdat?: number }): Uint8Array {
  const [ev, ea] = [30000, 48000];
  const uv = Math.round(p.video * ev);
  const ua = Math.round(p.audio * ea);
  const ftyp = caja("ftyp", [..."isom"].map((c) => c.charCodeAt(0)), u32(512));
  if (!p.fragmentado) {
    const moov = caja("moov", pista(1, "vide", ev, uv), pista(2, "soun", ea, ua));
    return new Uint8Array([...ftyp, ...moov, ...caja("mdat", new Array(p.mdat ?? 64).fill(7))]);
  }
  // Fragmentado: 1 muestra de video por cuadro (1000 unidades = 1/30 s) y bloques de audio de 1024.
  const trex = (id: number, dur: number) => completa("trex", 0, 0, u32(id), u32(1), u32(dur), u32(0), u32(0));
  const moov = caja("moov", pista(1, "vide", ev, 0), pista(2, "soun", ea, 0), caja("mvex", trex(1, 1000), trex(2, 1024)));
  const traf = (id: number, n: number) => caja("traf", completa("tfhd", 0, 0x20000, u32(id)), completa("trun", 0, 0, u32(n)));
  const moof = caja("moof", completa("mfhd", 0, 0, u32(1)), traf(1, Math.round(uv / 1000)), traf(2, Math.round(ua / 1024)));
  return new Uint8Array([...ftyp, ...moov, ...moof, ...caja("mdat", new Array(64).fill(7))]);
}
