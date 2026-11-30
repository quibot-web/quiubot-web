import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const llamarTTS = vi.fn();
const llamarTranscripcion = vi.fn();
const subir = vi.fn();
vi.mock("./generarVoz", () => ({
  llamarTTS: (...a: unknown[]) => llamarTTS(...a),
  llamarTranscripcion: (...a: unknown[]) => llamarTranscripcion(...a),
  subirAudioACloudinary: (...a: unknown[]) => subir(...a),
}));

const { partirEnTrozos, leerWav, escribirWav, duracionS, unirTrozos, generarTrozo, generarVozPorTrozos } = await import("./vozPorTrozos");

// WAV de prueba: 24 kHz, mono, 16 bits, con `segundos` de audio.
const wavDe = (segundos: number) => escribirWav({ sampleRate: 24000, canales: 1, bitsPorMuestra: 16 }, new Uint8Array(Math.round(segundos * 24000) * 2).fill(1));
const palabrasDe = (texto: string, desde = 0) => texto.split(" ").map((t, i) => ({ texto: t, inicio_s: desde + i * 0.3, fin_s: desde + i * 0.3 + 0.25 }));

describe("voz por trozos", () => {
  beforeEach(() => {
    llamarTTS.mockReset();
    llamarTranscripcion.mockReset();
    subir.mockReset();
    subir.mockResolvedValue("https://cloudinary.test/voz.mp3");
  });

  it("parte en trozos de frases seguidas de máximo 22 palabras (una frase larga va sola)", () => {
    const n = (w: number, id: string) => ({ id, narracion: Array(w).fill("palabra").join(" ") });
    expect(partirEnTrozos([n(10, "e1"), n(10, "e2"), n(5, "e3"), n(30, "e4"), n(3, "e5"), n(4, "e6")])).toEqual([[0, 1], [2], [3], [4, 5]]);
  });

  it("lee y escribe WAV PCM con duración exacta (también con tamaño 'streaming' 0xFFFFFFFF)", () => {
    const w = wavDe(1.5);
    expect(duracionS(leerWav(w))).toBeCloseTo(1.5, 5);
    new DataView(w).setUint32(40, 0xffffffff, true);
    expect(duracionS(leerWav(w))).toBeCloseTo(1.5, 5);
    expect(() => leerWav(new ArrayBuffer(10))).toThrow(/WAV/);
  });

  it("al unir, los tiempos de cada trozo se corren a su lugar (duración del anterior + pausa)", () => {
    const a = { audio: leerWav(wavDe(2)), palabras: palabrasDe("hola a todos") };
    const b = { audio: leerWav(wavDe(1)), palabras: palabrasDe("comenta a o b") };
    const u = unirTrozos([a, b], 0.2);
    expect(u.duracion_s).toBeCloseTo(3.2, 3);
    expect(u.palabras[3]).toEqual({ texto: "comenta", inicio_s: expect.closeTo(2.2, 3), fin_s: expect.closeTo(2.45, 3) });
    expect(duracionS(leerWav(u.wav))).toBeCloseTo(3.2, 3);
  });

  it("caso real: Whisper no oyó 'Comenta A o B.' -> se repite SOLO ese trozo y sale completo", async () => {
    llamarTTS.mockResolvedValue(wavDe(1));
    llamarTranscripcion.mockResolvedValueOnce(palabrasDe("que harias tu")).mockResolvedValueOnce(palabrasDe("que harias tu comenta a o b"));
    const t = await generarTrozo([{ id: "e6", narracion: "¿Qué harías tú?" }, { id: "e7", narracion: "Comenta A o B." }], "k", "cedar");
    expect(t.faltas).toEqual([]);
    expect(t.intentos).toBe(2);
    expect(llamarTTS).toHaveBeenCalledTimes(2);
    expect(llamarTTS.mock.calls[0][3]).toBe("wav");
  });

  it("si un trozo sigue sin alinear tras 3 intentos: queda el mejor, con aviso -- nunca un error", async () => {
    llamarTTS.mockResolvedValue(wavDe(1));
    llamarTranscripcion.mockImplementation(async (_k: string, _a: ArrayBuffer) => palabrasDe("hola a todos"));
    const narr = [{ id: "e1", narracion: "Hola a todos." }, { id: "e2", narracion: "Comenta A o B." }];
    const r = await generarVozPorTrozos(narr, { openaiKey: "k", voz: "cedar", cloudinary: { cloudName: "c", apiKey: "a", apiSecret: "s" } });
    expect(r.avisos.length).toBe(1);
    expect(r.avisos[0]).toMatch(/e1, e2.*tiempos estimados/);
    expect(llamarTTS).toHaveBeenCalledTimes(3);
    expect(subir).toHaveBeenCalledWith(expect.any(ArrayBuffer), expect.anything(), "wav");
  });

  it("una falla de red se reintenta; sin créditos no (no se arregla sola)", async () => {
    llamarTTS.mockRejectedValueOnce(new Error("fetch failed")).mockResolvedValue(wavDe(1));
    llamarTranscripcion.mockResolvedValue(palabrasDe("hola a todos"));
    const ok = await generarTrozo([{ id: "e1", narracion: "Hola a todos." }], "k", "cedar");
    expect(ok.intentos).toBe(2);
    llamarTTS.mockReset();
    llamarTTS.mockRejectedValue(new Error("Tu cuenta de OpenAI no tiene créditos."));
    await expect(generarTrozo([{ id: "e1", narracion: "Hola." }], "k", "cedar")).rejects.toThrow(/créditos/);
    expect(llamarTTS).toHaveBeenCalledTimes(1);
  });

  it("silencios medidos sobre el PCM (sin ffmpeg): 0,5 s de voz, 0,4 s de silencio, 0,5 s de voz", async () => {
    const { detectarSilenciosPcm } = await import("./detectarSilenciosReales");
    const sr = 24000;
    const m = new Int16Array(Math.round(1.4 * sr));
    for (let i = 0; i < m.length; i++) {
      const t = i / sr;
      if (t < 0.5 || t >= 0.9) m[i] = Math.round(8000 * Math.sin(2 * Math.PI * 220 * t));
    }
    const s = detectarSilenciosPcm({ sampleRate: sr, canales: 1, bitsPorMuestra: 16, datos: new Uint8Array(m.buffer) });
    expect(s).toHaveLength(1);
    expect(s[0].inicio_s).toBeCloseTo(0.5, 1);
    expect(s[0].fin_s).toBeCloseTo(0.9, 1);
  });
});
