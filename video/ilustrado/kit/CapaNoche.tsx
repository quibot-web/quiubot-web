// Lienzo de la noche (ver nocheEnPantalla.ts): se pinta en cada cuadro con
// la función pura, antes de que el render capture el cuadro (layout effect).
import { useLayoutEffect, useRef } from "react";
import { pintarNoche, REDUCCION_NOCHE, type LuzNoche } from "./nocheEnPantalla";

export function LienzoNoche({ x, y, ancho, alto, nivel, luces }: { x: number; y: number; ancho: number; alto: number; nivel: number; luces: LuzNoche[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = Math.max(1, Math.ceil(ancho / REDUCCION_NOCHE));
  const h = Math.max(1, Math.ceil(alto / REDUCCION_NOCHE));
  const clave = `${nivel.toFixed(4)}|${luces.map((l) => `${l.x.toFixed(1)},${l.y.toFixed(1)},${l.r.toFixed(1)}`).join(";")}|${w}x${h}`;
  useLayoutEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const img = ctx.createImageData(w, h);
    pintarNoche(img.data, w, h, REDUCCION_NOCHE, nivel, luces);
    ctx.putImageData(img, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  if (nivel <= 0) return null;
  return <canvas ref={ref} width={w} height={h} style={{ position: "absolute", left: x, top: y, width: ancho, height: alto }} />;
}
