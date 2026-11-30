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

const { leerWav, escribirWav, duracionS, unirTrozos, generarFrase, generarVozPorTrozos, tramoConVoz, palabrasDeFrase } = await import("./vozPorTrozos");
const { construirCamposDeTiempo } = await import("./compactarPausas");

// WAV de prueba: 24 kHz, mono, 16 bits, con `segundos` de audio.
const wavDe = (segundos: number) => escribirWav({ sampleRate: 24000, canales: 1, bitsPorMuestra: 16 }, new Uint8Array(Math.round(segundos * 24000) * 2).fill(1));
// WAV con voz de verdad: `antes` s de silencio, `voz` s de tono, `despues` s de silencio.
const wavConVoz = (antes: number, voz: number, despues: number) => {
  const sr = 24000;
  const m = new Int16Array(Math.round((antes + voz + despues) * sr));
  for (let i = Math.round(antes * sr); i < Math.round((antes + voz) * sr); i++) m[i] = Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / sr));
  return escribirWav({ sampleRate: sr, canales: 1, bitsPorMuestra: 16 }, new Uint8Array(m.buffer));
};
const palabrasDe = (texto: string, desde = 0) => texto.split(" ").map((t, i) => ({ texto: t, inicio_s: desde + i * 0.3, fin_s: desde + i * 0.3 + 0.25 }));

describe("voz por trozos", () => {
  beforeEach(() => {
    llamarTTS.mockReset();
    llamarTranscripcion.mockReset();
    subir.mockReset();
    subir.mockResolvedValue("https://cloudinary.test/voz.mp3");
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

  it("el tramo con voz de una frase se mide en el PCM (no lo decide Whisper)", () => {
    const t = tramoConVoz(leerWav(wavConVoz(0.3, 1.2, 0.4)));
    expect(t.inicio_s).toBeCloseTo(0.27, 1);
    expect(t.fin_s).toBeCloseTo(1.53, 1);
  });

  it("una frase: con Whisper, sus palabras quedan dentro de su voz; sin Whisper, repartidas en su voz medida", () => {
    const voz = { inicio_s: 0.3, fin_s: 1.5 };
    const con = palabrasDeFrase({ id: "e6", narracion: "¿Qué harías tú?" }, palabrasDe("que harias tu", 0.4), voz);
    expect(con.faltas).toEqual([]);
    expect(con.palabras[0].inicio_s).toBe(0.3);
    expect(con.palabras.at(-1)!.fin_s).toBe(1.5);
    const sin = palabrasDeFrase({ id: "e6", narracion: "¿Qué harías tú?" }, [], voz);
    expect(sin.faltas.length).toBeGreaterThan(0);
    expect(sin.palabras.map((p) => p.texto)).toEqual(["¿Qué", "harías", "tú?"]);
    expect(sin.palabras[0].inicio_s).toBe(0.3);
    expect(sin.palabras.at(-1)!.fin_s).toBeCloseTo(1.5, 6);
    for (const p of sin.palabras) expect(p.fin_s).toBeGreaterThan(p.inicio_s);
  });

  it("caso real (influencer): Whisper nunca oye '¿Qué harías tú?' -> igual queda con SU tramo de audio, entre la frase anterior y la siguiente", async () => {
    const narr = [
      { id: "e5", narracion: "Opción B: un anuncio con tus clientas." },
      { id: "e6", narracion: "¿Qué harías tú?" },
      { id: "e7", narracion: "Comenta A o B." },
    ];
    llamarTTS.mockImplementation(async (_k: string, texto: string) => (texto.startsWith("Opción") ? wavConVoz(0.1, 2.4, 0.2) : texto.startsWith("¿Qué") ? wavConVoz(0.1, 0.9, 0.2) : wavConVoz(0.1, 1.1, 0.2)));
    llamarTranscripcion.mockImplementation(async (_k: string, wav: ArrayBuffer) => {
      const d = duracionS(leerWav(wav));
      if (d > 2.5) return palabrasDe("opcion b un anuncio con tus clientas", 0.15);
      if (d < 1.3) return []; // Whisper no oye la pregunta
      return palabrasDe("comenta a o b", 0.15);
    });
    const r = await generarVozPorTrozos(narr, { openaiKey: "k", voz: "cedar", cloudinary: { cloudName: "c", apiKey: "a", apiSecret: "s" } });
    expect(r.avisos.join(" ")).toMatch(/frase e6/);
    const [e5, e6, e7] = r.tramosPorEscena!;
    expect(e6.inicio_s).toBeGreaterThan(e5.fin_s);
    expect(e7.inicio_s).toBeGreaterThan(e6.fin_s);
    expect(e6.fin_s - e6.inicio_s).toBeGreaterThan(0.8);
    // Con los tiempos del reel: la pregunta tiene su tramo de audio real.
    const campos = construirCamposDeTiempo(r.palabrasPorEscena!, r.silencios);
    const t6 = campos.tiemposRender.find((t) => t.escena_id === "e6")!;
    expect(t6.fin_s - t6.inicio_s).toBeGreaterThan(0.6);
    expect(campos.segmentosAudio.find((s) => s.escena_id === "e6")!.tramos.length).toBeGreaterThan(0);
    for (const p of r.palabrasPorEscena![1].palabras) {
      expect(p.inicio_s).toBeGreaterThanOrEqual(e6.inicio_s - 1e-6);
      expect(p.fin_s).toBeLessThanOrEqual(e6.fin_s + 1e-6);
    }
  });

  it("si Whisper no reconoce una frase, se repite SOLO esa frase (hasta 3 veces)", async () => {
    llamarTTS.mockResolvedValue(wavConVoz(0.1, 1, 0.1));
    llamarTranscripcion.mockResolvedValueOnce([]).mockResolvedValueOnce(palabrasDe("comenta a o b"));
    const t = await generarFrase({ id: "e7", narracion: "Comenta A o B." }, "k", "cedar");
    expect(t.faltas).toEqual([]);
    expect(t.intentos).toBe(2);
    expect(llamarTTS.mock.calls[0][3]).toBe("wav");
  });

  it("una falla de red se reintenta; Whisper caído no tumba la frase; sin créditos no se reintenta", async () => {
    llamarTTS.mockRejectedValueOnce(new Error("fetch failed")).mockResolvedValue(wavConVoz(0.1, 1, 0.1));
    llamarTranscripcion.mockResolvedValue(palabrasDe("hola a todos"));
    const ok = await generarFrase({ id: "e1", narracion: "Hola a todos." }, "k", "cedar");
    expect(ok.intentos).toBe(2);
    llamarTranscripcion.mockReset();
    llamarTranscripcion.mockRejectedValue(new Error("fetch failed"));
    const sinWhisper = await generarFrase({ id: "e1", narracion: "Hola a todos." }, "k", "cedar");
    expect(sinWhisper.palabras).toHaveLength(3);
    llamarTTS.mockReset();
    llamarTTS.mockRejectedValue(new Error("Tu cuenta de OpenAI no tiene créditos."));
    await expect(generarFrase({ id: "e1", narracion: "Hola." }, "k", "cedar")).rejects.toThrow(/créditos/);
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
