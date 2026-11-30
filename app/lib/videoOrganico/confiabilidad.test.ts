import { afterEach, describe, expect, it, vi } from "vitest";
import { alinearPalabras } from "./alinearPalabras";
import { PlanIlustradoSchema, repararEmocionesSinMotivo, validarPlanIlustrado } from "@/video/ilustrado/motor/validarPlan";
import { problemasDeLaHistoria, TOPE_PALABRAS_HISTORIA } from "@/app/lib/historiaNarrada";

vi.mock("server-only", () => ({}));
const { llamarOpenAI, esErrorReintentable } = await import("./generarGuionConVoz");
const { generarHistoriaNarrada, mensajeAdaptacionFallida } = await import("./generarHistoriaNarrada");

const pal = (texto: string) => texto.split(" ").map((t, i) => ({ texto: t, inicio_s: i, fin_s: i + 0.8 }));

describe("sincronización tolerante (números, signos, tildes)", () => {
  it("Whisper en dígitos y con signos alinea con la narración en letras", () => {
    const narr = [{ id: "e1", narracion: "Invertiste un millón quinientos mil pesos y el veinte por ciento no llegó." }, { id: "e2", narracion: "Tu wifi falló y el dos por uno no vendió." }];
    const r = alinearPalabras(narr, pal("Invertiste $1.500.000 y el 20% no llegó. Tu Wi-Fi falló y el 2x1 no vendió."));
    expect(r.cobertura).toEqual([{ escena_id: "e1", encontradas: 13, total: 13 }, { escena_id: "e2", encontradas: 10, total: 10 }]);
  });

  it("una frase que Whisper no oyó no rompe nada: queda con tiempos estimados", () => {
    const narr = [{ id: "e1", narracion: "Qué harías tú." }, { id: "e2", narracion: "Comenta A o B." }];
    const r = alinearPalabras(narr, pal("Qué harías tú"));
    expect(r.cobertura[1].encontradas).toBe(0);
    expect(r.palabrasPorEscena[1].palabras.every((p) => Number.isFinite(p.inicio_s))).toBe(true);
  });
});

describe("plan e historia: lo que antes tumbaba la generación", () => {
  it("una metáfora de más de 120 caracteres se recorta, no invalida el plan", () => {
    const plan = { frases: [{ escena_id: "e1", acciones: [{ escena: "feed", accion: "aparece", palabra: 0 }], metafora: "x ".repeat(100) }] };
    const r = PlanIlustradoSchema.safeParse(plan);
    if (r.success) expect(r.data.frases[0].metafora!.length).toBeLessThanOrEqual(120);
    else expect(r.error.issues.some((i) => i.path.includes("metafora"))).toBe(false);
  });

  it(`una historia de 95 palabras ya no se rechaza por largo (tope ${TOPE_PALABRAS_HISTORIA})`, () => {
    const frases = Array.from({ length: 5 }, (_, i) => `Esta es la frase número ${i} de una historia larga que sigue y sigue con más palabras hasta llegar.`);
    const texto = frases.join(" ");
    const problemas = problemasDeLaHistoria(texto, { frases, hashtags: [], opciones: null } as never);
    expect(problemas.some((p) => /acórtala/.test(p))).toBe(false);
  });
});

describe("arreglos en vez de rechazos", () => {
  it("'celebra' sin motivo en la frase pasa a 'quieto' (y deja de ser un problema)", () => {
    const escenas = [{ id: "e1", narracion: "Muchos negocios quieren tu pantalla y Meta decide." }];
    const plan = { frases: [{ escena_id: "e1", acciones: [{ escena: "k_salon", accion: "nina.celebra", palabra: 0 }] }] };
    const r = repararEmocionesSinMotivo(plan, escenas);
    expect(r.plan.frases[0].acciones[0].accion).toBe("nina.quieto");
    expect(r.ajustes).toHaveLength(1);
    expect(validarPlanIlustrado(r.plan, escenas).some((p) => /sin motivo/.test(p))).toBe(false);
    // Con motivo, no se toca.
    const conMotivo = repararEmocionesSinMotivo(plan, [{ id: "e1", narracion: "¡Por fin vendiste todo!" }]);
    expect(conMotivo.plan.frases[0].acciones[0].accion).toBe("nina.celebra");
  });

  it("texto de 150 palabras: aviso claro de que es largo, sin gastar IA", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const texto = Array(150).fill("palabra").join(" ");
    const r = await generarHistoriaNarrada({ apiKeyUsuario: "k", entrada: { tema: texto } } as never);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("Tu historia es larga para un reel de 30 segundos: tiene 150 palabras y caben unas 90. Quita una o dos frases y vuelve a generar.");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mensajeAdaptacionFallida("hola", ["Frase 1 cambió"])).toMatch(/frases más cortas/);
    vi.unstubAllGlobals();
  });
});

describe("OpenAI: reintentos automáticos", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("tiempo agotado o 5xx se reintenta solo; sin créditos no", async () => {
    expect(esErrorReintentable(Object.assign(new Error("This operation was aborted"), { name: "AbortError" }))).toBe(true);
    expect(esErrorReintentable(new Error("Error de OpenAI (503): ocupado"))).toBe(true);
    expect(esErrorReintentable(new Error('Error de OpenAI (429): {"code":"insufficient_quota"}'))).toBe(false);
    const ok = new Response(JSON.stringify({ choices: [{ message: { content: "{}" }, finish_reason: "stop" }] }));
    const f = vi.fn().mockRejectedValueOnce(Object.assign(new Error("aborted"), { name: "AbortError" })).mockResolvedValueOnce(ok);
    vi.stubGlobal("fetch", f);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await expect(llamarOpenAI("k", "p")).resolves.toBe("{}");
    vi.useRealTimers();
    expect(f).toHaveBeenCalledTimes(2);
  });
});
