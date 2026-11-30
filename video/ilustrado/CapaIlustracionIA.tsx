// Ilustraciones por escena con IA (fase 1, 30 nov 2026): la imagen de cada
// frase a pantalla completa, ENCIMA del mundo del kit, mientras dura esa
// frase. Movimiento de cámara (acercar, alejar, paneos, subir, quieta con
// respiración) + una capa de partículas de luz que se mueve en sentido
// contrario a la cámara (da profundidad) + fundidos contra el kit.
// Sin ilustración para una frase = se ve el kit (respaldo automático).
import { AbsoluteFill, Easing, interpolate } from "remotion";
import type { IlustracionIA, MovimientoCamaraIA } from "./motor/plan";
import type { LineaDeTiempo } from "./tiempoIlustrado";

export const FUNDIDO_IA = 8; // cuadros
// La imagen baja un poco: arriba va el subtítulo (top 14,5 %) y el prompt
// pide fondo tranquilo en esa franja; así las caras quedan más abajo.
const DESPLAZAMIENTO_Y = 4;

export type TramoIA = { escena_id: string; url: string; camara: MovimientoCamaraIA; desde: number; hasta: number; entra: boolean; sale: boolean };

// Tramos de cuadros de cada ilustración (solo las que tienen frase y url
// local). entra/sale: si hay que fundir contra el kit (no contra otra
// ilustración pegada).
export function tramosIA(ilustraciones: IlustracionIA[] | undefined, linea: Pick<LineaDeTiempo, "escenas" | "duracionCuadros">, urls: Record<string, string>): TramoIA[] {
  if (!ilustraciones?.length) return [];
  const porId = new Map(ilustraciones.map((i) => [i.escena_id, i]));
  const tramos: TramoIA[] = [];
  linea.escenas.forEach((e, k) => {
    const il = porId.get(e.id);
    const url = il ? urls[il.escena_id] : undefined;
    if (!il || !url) return;
    const siguiente = linea.escenas[k + 1];
    const hasta = siguiente ? siguiente.desde : linea.duracionCuadros;
    tramos.push({ escena_id: e.id, url, camara: il.camara, desde: e.desde, hasta, entra: true, sale: true });
  });
  for (let k = 0; k < tramos.length; k++) {
    if (k > 0 && tramos[k - 1].hasta === tramos[k].desde) tramos[k].entra = false;
    if (k < tramos.length - 1 && tramos[k].hasta === tramos[k + 1].desde) tramos[k].sale = false;
  }
  return tramos;
}

// Opacidad de la capa IA en un cuadro (1 = tapa por completo el kit).
export function opacidadIA(tramos: TramoIA[], frame: number): number {
  const t = tramos.find((x) => frame >= x.desde - (x.entra ? FUNDIDO_IA : 0) && frame < x.hasta + (x.sale ? FUNDIDO_IA : 0));
  if (!t) return 0;
  const entrada = t.entra ? interpolate(frame, [t.desde - FUNDIDO_IA, t.desde], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  const salida = t.sale ? interpolate(frame, [t.hasta, t.hasta + FUNDIDO_IA], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  return Math.min(entrada, salida);
}

export function transformDeCamara(camara: MovimientoCamaraIA, p: number, frame: number, fps: number): { escala: number; x: number; y: number } {
  const e = Easing.inOut(Easing.cubic)(Math.min(1, Math.max(0, p)));
  switch (camara) {
    case "acercar":
      return { escala: 1.04 + 0.12 * e, x: 0, y: -1.5 * e };
    case "alejar":
      return { escala: 1.16 - 0.12 * e, x: 0, y: 0 };
    case "paneo_izquierda":
      return { escala: 1.14, x: 5 - 10 * e, y: 0 };
    case "paneo_derecha":
      return { escala: 1.14, x: -5 + 10 * e, y: 0 };
    case "subir":
      return { escala: 1.12, x: 0, y: 4 - 8 * e };
    case "quieta":
    default:
      return { escala: 1.06 + 0.006 * Math.sin((frame / fps) * Math.PI * 0.8), x: 0, y: 0 };
  }
}

// Partículas de luz fijas por escena (semilla = id): se desplazan en
// sentido contrario a la cámara y suben despacio.
function particulas(semilla: string): { x: number; y: number; r: number; o: number; v: number }[] {
  let h = 0;
  for (const c of semilla) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const azar = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  return Array.from({ length: 14 }, () => ({ x: azar() * 100, y: azar() * 100, r: 4 + azar() * 10, o: 0.08 + azar() * 0.14, v: 0.6 + azar() * 1.2 }));
}

export function CapaIlustracionIA({ tramos, frame, fps }: { tramos: TramoIA[]; frame: number; fps: number }) {
  const visibles = tramos.filter((t) => frame >= t.desde - (t.entra ? FUNDIDO_IA : 0) && frame < t.hasta + (t.sale ? FUNDIDO_IA : 0));
  if (!visibles.length) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {visibles.map((t) => {
        const p = (frame - t.desde) / Math.max(1, t.hasta - t.desde);
        const cam = transformDeCamara(t.camara, p, frame, fps);
        const opacidad = opacidadIA([t], frame);
        const puntos = particulas(t.escena_id);
        return (
          <AbsoluteFill key={t.escena_id} style={{ opacity: opacidad, overflow: "hidden", background: "#000" }}>
            <img
              src={t.url}
              crossOrigin="anonymous"
              alt=""
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `translate(${cam.x}%, ${cam.y + DESPLAZAMIENTO_Y}%) scale(${cam.escala})`, transformOrigin: "50% 60%" }}
            />
            {/* Profundidad: la luz va al revés de la cámara. */}
            {puntos.map((q, i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: `${q.x - cam.x * 1.6}%`,
                  top: `${((q.y - (frame / fps) * q.v * 2 - cam.y * 1.6) % 100 + 100) % 100}%`,
                  width: q.r * 2,
                  height: q.r * 2,
                  borderRadius: "50%",
                  background: "rgba(255, 244, 214, 1)",
                  opacity: q.o,
                }}
              />
            ))}
            {/* Viñeta suave y lectura del subtítulo. */}
            <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.45) 100%)" }} />
          </AbsoluteFill>
        );
      })}
    </AbsoluteFill>
  );
}
