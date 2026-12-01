// Efectos de imagen según la emoción (emociones.ts): el temblor, el
// acercamiento y el latido mueven el mundo (nunca el subtítulo); la viñeta,
// el desaturado, el destello y la luz cálida van encima, en pantalla.
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ALTO_PANTALLA, ANCHO_PANTALLA } from "../motor/geometria";
import { TOPES, type EstadoVisual } from "./emociones";

// Al temblar, un poco más de escala: nunca se ve el borde del mundo.
export function escalaSinBordes(e: EstadoVisual): number {
  return e.escala * Math.max(1 + (2 * Math.abs(e.dx)) / ANCHO_PANTALLA, 1 + (2 * Math.abs(e.dy)) / ALTO_PANTALLA);
}

// Tristeza: el color se apaga de verdad (saturate), no una capa gris encima
// (se veía como neblina).
export function MundoConEmocion({ estado, children }: { estado: EstadoVisual; children: ReactNode }) {
  const quieto = estado.dx === 0 && estado.dy === 0 && estado.escala === 1;
  const gris = estado.desaturar > 0.001;
  if (quieto && !gris) return <>{children}</>;
  return (
    <div style={{ position: "absolute", inset: 0, transformOrigin: "50% 50%", ...(quieto ? {} : { transform: `translate(${estado.dx}px, ${estado.dy}px) scale(${escalaSinBordes(estado)})` }), ...(gris ? { filter: `saturate(${(1 - estado.desaturar).toFixed(3)})` } : {}) }}>
      {children}
    </div>
  );
}

// Viñeta: oscuro en los bordes, nada en el centro (lienzo chico, pintado una vez).
const REDUCCION = 8;
export function alfaVineta(x: number, y: number): number {
  const dx = (x - ANCHO_PANTALLA / 2) / (ANCHO_PANTALLA * 0.62);
  const dy = (y - ALTO_PANTALLA * 0.47) / (ALTO_PANTALLA * 0.6);
  const d = Math.hypot(dx, dy);
  const t = Math.max(0, Math.min(1, (d - 0.55) / 0.5));
  return t * t * (3 - 2 * t);
}
function Vineta({ opacidad }: { opacidad: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = ANCHO_PANTALLA / REDUCCION;
  const h = ALTO_PANTALLA / REDUCCION;
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const o = (j * w + i) * 4;
        img.data[o] = 10;
        img.data[o + 1] = 8;
        img.data[o + 2] = 20;
        img.data[o + 3] = Math.round(255 * TOPES.vineta * alfaVineta((i + 0.5) * REDUCCION, (j + 0.5) * REDUCCION));
      }
    ctx.putImageData(img, 0, 0);
  }, [w, h]);
  return <canvas ref={ref} width={w} height={h} style={{ position: "absolute", left: 0, top: 0, width: ANCHO_PANTALLA, height: ALTO_PANTALLA, opacity: opacidad }} />;
}

export function CapaEmocion({ estado }: { estado: EstadoVisual }) {
  const capa = (color: string, a: number, clave: string) => (a > 0.001 ? <div key={clave} style={{ position: "absolute", inset: 0, background: color, opacity: a }} /> : null);
  return (
    <>
      {capa("#FFBA69", estado.calida, "calida")}
      {estado.vineta > 0.001 && <Vineta opacidad={estado.vineta / TOPES.vineta} />}
      {capa("#FFFFFF", estado.destello, "destello")}
    </>
  );
}
