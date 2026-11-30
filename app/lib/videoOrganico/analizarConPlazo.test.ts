import { describe, expect, it, vi } from "vitest";
import { analizarConPlazo, MENSAJE_CALIDAD_TARDO } from "./controlCalidadCliente";

describe("plazo del control de calidad (staging, 30 nov 2026)", () => {
  it("si el análisis se pasa del plazo, se reintenta UNA vez con el doble de plazo", async () => {
    vi.useFakeTimers();
    let llamadas = 0;
    const lento = () => new Promise<string>((ok) => setTimeout(() => ok("aprobado"), ++llamadas === 1 ? 5000 : 1500));
    const avisos: string[] = [];
    const p = analizarConPlazo(lento, 1000, () => avisos.push("reintento"));
    await vi.advanceTimersByTimeAsync(1000); // el primero se pasa
    await vi.advanceTimersByTimeAsync(1500); // el segundo cabe en 2000
    await expect(p).resolves.toBe("aprobado");
    expect(llamadas).toBe(2);
    expect(avisos).toEqual(["reintento"]);
    vi.useRealTimers();
  });

  it("si el reintento también se pasa, error claro; otros errores no se reintentan", async () => {
    vi.useFakeTimers();
    const nunca = () => new Promise<string>(() => {});
    const p = analizarConPlazo(nunca, 1000);
    const esperado = expect(p).rejects.toThrow(new RegExp(MENSAJE_CALIDAD_TARDO.replace(".", "\\.")));
    await vi.advanceTimersByTimeAsync(3000);
    await esperado;
    vi.useRealTimers();
    let n = 0;
    await expect(analizarConPlazo(async () => { n++; throw new Error("la visión falló"); }, 1000)).rejects.toThrow(/visión/);
    expect(n).toBe(1);
  });
});
