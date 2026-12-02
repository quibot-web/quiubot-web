import { describe, expect, it } from "vitest";
import { duracionDeGuion, duracionesMp4, infoDeServerTiming, problemaDeDuracion } from "./duracionVideo";
import { mp4DePrueba } from "./mp4DePrueba";
import { asegurarDuracionDelRender } from "@/app/contenido/duracionDelRender";

describe("duración de las pistas del mp4", () => {
  it("lee la pista de imagen y la de audio (normal y fragmentado)", () => {
    const d = duracionesMp4(mp4DePrueba({ video: 36.5, audio: 36.55 }));
    expect(d.video).toBeCloseTo(36.5, 3);
    expect(d.audio).toBeCloseTo(36.55, 3);
    expect(d.truncado).toBe(false);
    const f = duracionesMp4(mp4DePrueba({ video: 36.5, audio: 36.5, fragmentado: true }));
    expect(f.video).toBeCloseTo(36.5, 1);
    expect(f.audio).toBeCloseTo(36.5, 1);
  });

  it("video más corto que el audio (el reel de 0:36 que quedó de 0:20): se detecta con el motivo", () => {
    const d = duracionesMp4(mp4DePrueba({ video: 20.1, audio: 36.57 }));
    expect(problemaDeDuracion(d, 36.57)).toBe("la imagen dura 20,1 s y el guion 36,6 s");
    expect(problemaDeDuracion(duracionesMp4(mp4DePrueba({ video: 36.57, audio: 20.1 })), 36.57)).toBe("el audio dura 20,1 s y el guion 36,6 s");
    expect(problemaDeDuracion(duracionesMp4(mp4DePrueba({ video: 36.4, audio: 36.8 })), 36.57)).toBeNull(); // ±0,3 s
  });

  it("un archivo cortado (subida o descarga a medias) se detecta aunque el moov diga 36 s", () => {
    const entero = mp4DePrueba({ video: 36.5, audio: 36.5, mdat: 4000 });
    const cortado = entero.slice(0, entero.length - 1500);
    expect(problemaDeDuracion(duracionesMp4(cortado), 36.5)).toMatch(/incompleto/);
    expect(problemaDeDuracion(duracionesMp4(new Uint8Array([1, 2, 3])), 36.5)).toMatch(/pista de imagen/);
  });

  it("la metadata de Cloudinary (Server-Timing content-info) y la duración del guion", () => {
    const st = 'cld-cloudflare;dur=943,content-info;desc="width=1080,height=1920,du=20.04,bytes=2011553,odu=36.607,obytes=12261994"';
    expect(infoDeServerTiming(st)).toEqual({ du: 20.04, odu: 36.607, bytes: 2011553 });
    expect(infoDeServerTiming(null)).toEqual({ du: null, odu: null, bytes: null });
    expect(duracionDeGuion({ tiemposRender: [{ fin_s: 7.8 }, { fin_s: 36.565 }] })).toBe(36.565);
    expect(duracionDeGuion({})).toBeNull();
  });
});

describe("al terminar el render y antes de subir", () => {
  const blob = (b: Uint8Array) => new Blob([b as unknown as BlobPart]);
  const leer = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  it("video más corto que el audio: se renderiza otra vez y se sube el bueno", async () => {
    let renders = 0;
    const r = await asegurarDuracionDelRender(blob(mp4DePrueba({ video: 20, audio: 36.6 })), 36.6, async () => (renders++, blob(mp4DePrueba({ video: 36.6, audio: 36.6 }))), leer);
    expect(renders).toBe(1);
    expect(r.ok).toBe(true);
  });
  it("si vuelve a salir corto: error claro y nada se sube", async () => {
    const r = await asegurarDuracionDelRender(blob(mp4DePrueba({ video: 20, audio: 36.6 })), 36.6, async () => blob(mp4DePrueba({ video: 20, audio: 36.6 })), leer);
    expect(r).toEqual({ ok: false, motivo: "El video salió incompleto dos veces (la imagen dura 20,0 s y el guion 36,6 s). No se subió: vuelve a intentarlo o avísanos." });
  });
  it("si está bien, no se vuelve a renderizar", async () => {
    let renders = 0;
    const r = await asegurarDuracionDelRender(blob(mp4DePrueba({ video: 36.6, audio: 36.6 })), 36.6, async () => (renders++, blob(new Uint8Array())), leer);
    expect(r.ok).toBe(true);
    expect(renders).toBe(0);
  });
});
