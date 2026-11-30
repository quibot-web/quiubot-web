// Vista previa animada de un personaje de "Mis personajes" (30 nov 2026):
// el personaje del kit en una tienda, con poses en bucle (saluda, sonríe,
// acomoda, señala). Mismo dibujo que en los reels: EscenaKit con las piezas
// del kit rasterizadas una vez. La usa @remotion/player en /contenido.
import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, useCurrentFrame, useDelayRender, useVideoConfig } from "remotion";
import { ComposicionKitSchema } from "./catalogoKit";
import { rectPersonaje, ubicarComposicion } from "./composicion";
import { EscenaKit } from "./EscenaKit";
import { piezasDeComposicion, rasterizarPiezas, type ImagenesKit } from "./piezas";
import { ID_PROTA, type FichaKit } from "./elenco";

export const DURACION_PREVIEW = 180;
export const LADO_PREVIEW = 720;

// Poses en bucle (cuadros dentro de los 6 s del preview).
export const DISPAROS_PREVIEW = { [`${ID_PROTA}.saluda`]: [12], [`${ID_PROTA}.feliz`]: [55], [`${ID_PROTA}.acomoda`]: [95], [`${ID_PROTA}.senala`]: [140] };

export function composicionPreview(ficha: Omit<FichaKit, "nombre">) {
  return ComposicionKitSchema.parse({
    id: "k_preview",
    fondo: "tienda",
    pared: "crema",
    personajes: [{ id: ID_PROTA, tipo: ficha.tipo, posicion: "centro", plano: "frente", mira: "derecha", pose: "parado", expresion: "normal", piel: ficha.piel, pelo: ficha.pelo, peinado: ficha.peinado, ropa: ficha.ropa, ropa2: ficha.ropa2, accesorio: ficha.accesorio }],
    objetos: [],
  });
}

export function PreviewPersonaje({ ficha }: { ficha: Omit<FichaKit, "nombre"> }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const clave = JSON.stringify(ficha);
  const cu = useMemo(() => ubicarComposicion(composicionPreview(ficha), "preview"), [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  const { delayRender, continueRender } = useDelayRender();
  const [imagenes, setImagenes] = useState<{ clave: string; kit: ImagenesKit } | null>(null);
  useEffect(() => {
    let vigente = true;
    const espera = delayRender("Dibujando el personaje");
    rasterizarPiezas(piezasDeComposicion(cu)).then((kit) => {
      if (vigente) setImagenes({ clave, kit });
      continueRender(espera);
    });
    return () => {
      vigente = false;
    };
  }, [cu, clave, delayRender, continueRender]);
  // Encuadre: el personaje de cuerpo entero, centrado, con aire.
  const u = cu.personajes[0];
  const r = rectPersonaje(u);
  const alto = r.alto * 1.25;
  const k = LADO_PREVIEW / alto;
  const cx = r.x + r.ancho / 2;
  const cy = r.y + r.alto / 2 - r.alto * 0.02;
  return (
    <AbsoluteFill style={{ background: "#EFE3CC", overflow: "hidden" }}>
      {imagenes?.clave === clave && (
        <div style={{ position: "absolute", left: 0, top: 0, width: cu.isla.ancho, height: cu.isla.alto, transformOrigin: "0 0", transform: `translate(${LADO_PREVIEW / 2 - cx * k}px, ${LADO_PREVIEW / 2 - cy * k}px) scale(${k})` }}>
          <EscenaKit cu={cu} frame={frame % DURACION_PREVIEW} fps={fps} d={DISPAROS_PREVIEW} imagenes={imagenes.kit} />
        </div>
      )}
    </AbsoluteFill>
  );
}
