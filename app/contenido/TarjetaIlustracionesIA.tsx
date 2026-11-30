"use client";
// Ilustraciones por escena con IA (fases 1 y 2, solo cuentas del reel
// ilustrado): estimado de costo ANTES de generar, confirmación explícita,
// estilo de la marca (fijo si la serie ya existe) y calidad.
import { useEffect, useState } from "react";
import type { Guion } from "@/video/guion.schema";

type Calidad = "low" | "medium" | "high";
type Estimado = {
  disponible: boolean;
  motivo?: string;
  escenas?: number;
  personajesNuevos?: number;
  personajesDeSerie?: { nombre: string; rol: string; imagen_url: string }[];
  estilo?: string;
  estiloFijadoPorSerie?: boolean;
  calidad?: Calidad;
  estimado?: { costoUsd: number; imagenes: number; porCalidad: Record<Calidad, number> };
  estilos?: { id: string; nombre: string; descripcion: string }[];
  yaGeneradas?: number;
};
type Resultado = { escenas: { escena_id: string; estado: "aprobada" | "regenerada" | "kit"; problema?: string }[]; costo: { totalUsd: number }; ms: number };

const NOMBRE_CALIDAD: Record<Calidad, string> = { low: "Básica", medium: "Recomendada", high: "Alta" };
const usd = (n: number) => `US$${n.toFixed(2).replace(".", ",")}`;

export default function TarjetaIlustracionesIA({ piezaId, onGuion }: { piezaId: string; onGuion: (g: Guion) => void }) {
  const [est, setEst] = useState<Estimado | null>(null);
  const [estilo, setEstilo] = useState<string>("plano");
  const [calidad, setCalidad] = useState<Calidad>("medium");
  const [confirmando, setConfirmando] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    let vigente = true;
    fetch(`/api/contenido/${piezaId}/ilustraciones`)
      .then(async (r) => (r.status === 403 ? null : ((await r.json()) as Estimado)))
      .then((d) => {
        if (!vigente || !d) return;
        setEst(d);
        if (d.estilo) setEstilo(d.estilo);
        if (d.calidad) setCalidad(d.calidad);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [piezaId, resultado]);

  if (!est) return null;
  if (!est.disponible) {
    return est.motivo ? <div style={caja}><div style={titulo}>Ilustraciones con IA</div><div style={{ fontSize: 13, color: "#777" }}>{est.motivo}</div></div> : null;
  }
  const costo = est.estimado?.porCalidad[calidad] ?? 0;

  async function generar() {
    setGenerando(true);
    setError(null);
    try {
      const res = await fetch(`/api/contenido/${piezaId}/ilustraciones`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ estilo, calidad, confirmado: true }) });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudieron generar las ilustraciones.");
        return;
      }
      onGuion(data.guion as Guion);
      setResultado({ escenas: data.escenas, costo: data.costo, ms: data.ms });
      setConfirmando(false);
    } catch {
      setError("No se pudieron generar las ilustraciones. Revisa tu conexión y vuelve a intentar.");
    } finally {
      setGenerando(false);
    }
  }

  const conKit = resultado?.escenas.filter((e) => e.estado === "kit").length ?? 0;
  return (
    <div style={caja}>
      <div style={titulo}>Ilustraciones con IA</div>
      <p style={{ fontSize: 13, color: "#555", margin: "0 0 12px" }}>
        Cada frase de la historia con su propia imagen, en el estilo de tu marca. El celular, el chat y el cartel A/B siguen igual.
        {est.yaGeneradas ? ` Este reel ya tiene ${est.yaGeneradas} ilustraciones; generarlas de nuevo cuesta otra vez.` : ""}
      </p>

      {!!est.personajesDeSerie?.length && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 12 }}>
          {est.personajesDeSerie.map((p) => (
            <img key={p.imagen_url} src={p.imagen_url} alt={p.nombre} style={{ width: 44, height: 66, objectFit: "contain", background: "#f3f1fb", borderRadius: 8 }} />
          ))}
          <span style={{ fontSize: 12.5, color: "#555" }}>Personajes de esta serie: {est.personajesDeSerie.map((p) => `${p.nombre} (${p.rol})`).join(", ")}. Se reutilizan para que sean los mismos.</span>
        </div>
      )}

      <label style={etiqueta}>Estilo{est.estiloFijadoPorSerie ? " (fijado por la serie)" : ""}</label>
      <select value={estilo} disabled={est.estiloFijadoPorSerie || generando} onChange={(e) => setEstilo(e.target.value)} style={campo}>
        {est.estilos?.map((e) => (
          <option key={e.id} value={e.id}>
            {e.nombre}: {e.descripcion}
          </option>
        ))}
      </select>

      <label style={etiqueta}>Calidad</label>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        {(["low", "medium", "high"] as Calidad[]).map((c) => (
          <button key={c} type="button" disabled={generando} onClick={() => setCalidad(c)} style={{ ...opcion, ...(calidad === c ? opcionActiva : {}) }}>
            {NOMBRE_CALIDAD[c]} · {usd(est.estimado?.porCalidad[c] ?? 0)}
          </button>
        ))}
      </div>

      <div style={{ fontSize: 13, color: "#333", marginBottom: 12 }}>
        {est.escenas} ilustraciones{est.personajesNuevos ? " + la ficha del protagonista (episodio 1 de la serie)" : ""}. <b>Costo estimado: {usd(costo)}</b> en tu cuenta de OpenAI. Tarda 1 a 2 minutos.
      </div>

      {error && <div style={{ fontSize: 13, color: "#A32D2D", marginBottom: 10 }}>{error}</div>}
      {resultado && (
        <div style={{ fontSize: 13, color: "#1E6B4A", marginBottom: 10 }}>
          Listo: {resultado.escenas.length - conKit} ilustraciones{conKit ? `; ${conKit} frase(s) quedaron con la ilustración de siempre (no pasaron el control de calidad)` : ""}. Costo real: {usd(resultado.costo.totalUsd)}.
        </div>
      )}

      {!confirmando ? (
        <button type="button" onClick={() => setConfirmando(true)} disabled={generando} style={botonPrimario}>
          {est.yaGeneradas || resultado ? "Generar de nuevo" : "Generar ilustraciones"}
        </button>
      ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" onClick={generar} disabled={generando} style={botonPrimario}>
            {generando ? "Generando… (1 a 2 minutos)" : `Sí, generar por ~${usd(costo)}`}
          </button>
          {!generando && (
            <button type="button" onClick={() => setConfirmando(false)} style={botonSecundario}>
              Cancelar
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const caja = { background: "#fff", borderRadius: 14, border: "1px solid #e5e5e5", padding: 16, marginTop: 10 } as const;
const titulo = { fontSize: 14, fontWeight: 800, color: "#222", marginBottom: 6 } as const;
const etiqueta = { display: "block", fontSize: 12, fontWeight: 700, color: "#444", marginBottom: 6 } as const;
const campo = { width: "100%", padding: 10, borderRadius: 8, border: "1px solid #ddd", fontSize: 13, fontFamily: "inherit", marginBottom: 12 } as const;
const opcion = { padding: "8px 12px", borderRadius: 999, border: "1px solid #ddd", background: "#fff", fontSize: 12.5, fontWeight: 700, color: "#444", cursor: "pointer" } as const;
const opcionActiva = { background: "#534AB7", borderColor: "#534AB7", color: "#fff" } as const;
const botonPrimario = { padding: "10px 16px", borderRadius: 8, border: "none", background: "#534AB7", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" } as const;
const botonSecundario = { padding: "10px 16px", borderRadius: 8, border: "1px solid #ddd", background: "#fff", color: "#444", fontSize: 13, fontWeight: 700, cursor: "pointer" } as const;
