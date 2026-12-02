// Vista previa de "Mi kit" (2 dic 2026): el lugar principal de la marca
// vestido con sus colores y su logo, con quien atiende (uniforme de la
// marca) y una clienta con la bolsa. Mismo dibujo que en los reels:
// EscenaKit con las piezas del kit. La usa @remotion/player en /contenido
// y el arnés de muestras.
import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, useCurrentFrame, useDelayRender, useVideoConfig } from "remotion";
import { ubicarComposicion } from "./composicion";
import { EscenaKit } from "./EscenaKit";
import { piezasDeComposicion, rasterizarPiezas, type ImagenesKit } from "./piezas";
import { prepararLogoKit } from "./logoKit";
import type { VestidoMarca } from "./vestidoMarca";
import { composicionPreviewKit } from "./escenaMiKit";

export { composicionPreviewKit };

export const DURACION_PREVIEW_KIT = 150;
// La isla entera (2200 x 1500) a la mitad.
export const ANCHO_PREVIEW_KIT = 1100;
export const ALTO_PREVIEW_KIT = 750;

export const DISPAROS_PREVIEW_KIT = { "atiende.saluda": [10], "clienta.feliz": [40], "bolsa.destaca": [70], "atiende.senala": [100], "vitrina.destaca": [118] };

export function PreviewKit({ vestido }: { vestido: VestidoMarca }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const clave = JSON.stringify(vestido);
  const cu = useMemo(() => ubicarComposicion(composicionPreviewKit(vestido), "mi-kit", undefined, vestido), [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  const { delayRender, continueRender } = useDelayRender();
  const [imagenes, setImagenes] = useState<{ clave: string; kit: ImagenesKit } | null>(null);
  useEffect(() => {
    let vigente = true;
    const espera = delayRender("Dibujando tu kit");
    prepararLogoKit(vestido)
      .then((logo) => rasterizarPiezas(piezasDeComposicion(cu, logo)))
      .then((kit) => {
        if (vigente) setImagenes({ clave, kit });
        continueRender(espera);
      });
    return () => {
      vigente = false;
    };
  }, [cu, clave, vestido, delayRender, continueRender]);
  const k = ANCHO_PREVIEW_KIT / cu.isla.ancho;
  return (
    <AbsoluteFill style={{ background: "#EFE3CC", overflow: "hidden" }}>
      {imagenes?.clave === clave && (
        <div style={{ position: "absolute", left: 0, top: 0, width: cu.isla.ancho, height: cu.isla.alto, transformOrigin: "0 0", transform: `scale(${k})` }}>
          <EscenaKit cu={cu} frame={frame % DURACION_PREVIEW_KIT} fps={fps} d={DISPAROS_PREVIEW_KIT} imagenes={imagenes.kit} />
        </div>
      )}
    </AbsoluteFill>
  );
}
