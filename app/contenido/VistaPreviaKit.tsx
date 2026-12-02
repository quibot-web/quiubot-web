"use client";
// Vista previa animada de "Mi kit" (reproductor de Remotion en el navegador).
import { Player } from "@remotion/player";
import { ALTO_PREVIEW_KIT, ANCHO_PREVIEW_KIT, DURACION_PREVIEW_KIT, PreviewKit } from "@/video/ilustrado/kit/PreviewKit";
import type { VestidoMarca } from "@/video/ilustrado/kit/vestidoMarca";

export default function VistaPreviaKit({ vestido }: { vestido: VestidoMarca }) {
  return (
    <Player
      component={PreviewKit}
      inputProps={{ vestido }}
      durationInFrames={DURACION_PREVIEW_KIT}
      fps={30}
      compositionWidth={ANCHO_PREVIEW_KIT}
      compositionHeight={ALTO_PREVIEW_KIT}
      style={{ width: "100%", aspectRatio: `${ANCHO_PREVIEW_KIT} / ${ALTO_PREVIEW_KIT}`, borderRadius: 12, overflow: "hidden", border: "1px solid #eee" }}
      autoPlay
      loop
    />
  );
}
