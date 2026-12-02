import { describe, expect, it, vi } from "vitest";
import { prepararVersionInstagram, publicIdDeVideo, type DepsVersion } from "./versionInstagram";

const URL = "https://res.cloudinary.com/nube/video/upload/v1796188911/wajqmh8abh4rzt6xmqfk.mp4";
const C = { cloudName: "nube", apiKey: "k", apiSecret: "s" };
const st = (du: number, odu = 36.607) => `cld-cloudflare;dur=9,content-info;desc="width=1080,du=${du},bytes=1,odu=${odu},obytes=2"`;
function deps(p: { du?: number[]; falla?: boolean } = {}) {
  const orden: string[] = [];
  const du = [...(p.du ?? [36.607])];
  const d: DepsVersion = {
    generar: vi.fn(async (id: string, t: string) => {
      orden.push(`generar ${id} ${t}`);
      if (p.falla) throw new Error("timeout");
    }),
    cabecera: vi.fn(async (u: string) => {
      orden.push(`head ${u}`);
      const x = du.shift();
      return { ok: true, serverTiming: x === undefined ? null : st(x) };
    }),
    esperar: async () => {},
  };
  return { d, orden };
}

describe("la versión que va a Instagram, generada y medida antes del contenedor", () => {
  it("primero la genera Cloudinary (explicit) y después lee su duración en la metadata (HEAD, sin descargar)", async () => {
    const { d, orden } = deps();
    const r = await prepararVersionInstagram({ urlVideo: URL, ancho: 1080, esperadoS: 36.565, credenciales: C }, d);
    expect(r).toEqual({ ok: true, url: "https://res.cloudinary.com/nube/video/upload/f_mp4,vc_h264,ac_aac,q_auto,w_1080/v1796188911/wajqmh8abh4rzt6xmqfk.mp4", duracionS: 36.607 });
    expect(orden[0]).toBe("generar wajqmh8abh4rzt6xmqfk f_mp4,vc_h264,ac_aac,q_auto,w_1080");
    expect(orden[1]).toMatch(/^head .*f_mp4,vc_h264,ac_aac/);
  });

  it("la versión para Instagram más corta que el guion: no se publica (error definitivo con el motivo)", async () => {
    const r = await prepararVersionInstagram({ urlVideo: URL, ancho: 1080, esperadoS: 36.565, credenciales: C }, deps({ du: [20.04] }).d);
    expect(r).toEqual({ ok: false, definitivo: true, motivo: "la versión para Instagram dura 20,0 s y debería durar 36,6 s" });
  });

  it("sin duración en el guion se compara con el original; Cloudinary caído o sin metadata: se reintenta después (no definitivo)", async () => {
    expect((await prepararVersionInstagram({ urlVideo: URL, ancho: 1080, esperadoS: null, credenciales: C }, deps({ du: [20.04] }).d)).ok).toBe(false);
    const caido = await prepararVersionInstagram({ urlVideo: URL, ancho: 1080, esperadoS: 36.5, credenciales: C }, deps({ falla: true }).d);
    expect(caido).toMatchObject({ ok: false, definitivo: false });
    const sinMeta = await prepararVersionInstagram({ urlVideo: URL, ancho: 1080, esperadoS: 36.5, credenciales: C }, deps({ du: [] }).d);
    expect(sinMeta).toMatchObject({ ok: false, definitivo: false });
  });

  it("public_id del video desde su URL", () => {
    expect(publicIdDeVideo(URL)).toBe("wajqmh8abh4rzt6xmqfk");
    expect(publicIdDeVideo("https://res.cloudinary.com/n/video/upload/f_mp4,w_1/v12/carpeta/reel.mp4")).toBe("carpeta/reel");
  });
});
