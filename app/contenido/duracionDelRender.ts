// Al terminar el render y antes de subir (2 dic 2026, reel publicado
// cortado): la pista de video y la de audio del mp4 tienen que medir lo
// que dice el guion (±0,3 s). Si no, se renderiza otra vez; si vuelve a
// fallar, error claro (nunca se sube un video incompleto).
import { duracionesMp4, problemaDeDuracion } from "@/app/lib/duracionVideo";

export type ResultadoDuracion = { ok: true; blob: Blob } | { ok: false; motivo: string };
const bytesDe = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

export async function asegurarDuracionDelRender(blob: Blob, esperadoS: number, rerenderizar: () => Promise<Blob>, leer: (b: Blob) => Promise<Uint8Array> = bytesDe): Promise<ResultadoDuracion> {
  const primero = problemaDeDuracion(duracionesMp4(await leer(blob)), esperadoS);
  if (!primero) return { ok: true, blob };
  const otro = await rerenderizar();
  const segundo = problemaDeDuracion(duracionesMp4(await leer(otro)), esperadoS);
  if (!segundo) return { ok: true, blob: otro };
  return { ok: false, motivo: `El video salió incompleto dos veces (${segundo}). No se subió: vuelve a intentarlo o avísanos.` };
}
