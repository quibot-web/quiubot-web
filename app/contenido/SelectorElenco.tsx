"use client";
// Quién actúa en el reel ("Mis personajes"): protagonista y hasta 2
// secundarios. Sin elegir, la IA arma un protagonista nuevo, distinto a
// los de reels anteriores.
import { TIPO_PARA_USUARIO } from "@/video/ilustrado/kit/elenco";
import type { PersonajeMarcaUI } from "./MisPersonajes";

export default function SelectorElenco({ personajes, protagonista, secundarios, onCambio }: { personajes: PersonajeMarcaUI[]; protagonista: string | null; secundarios: string[]; onCambio: (p: string | null, s: string[]) => void }) {
  return (
    <div style={{ marginTop: 12 }} data-prueba="selector-elenco">
      <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#444", marginBottom: 6 }}>Protagonista</label>
      <select value={protagonista ?? ""} onChange={(e) => onCambio(e.target.value || null, secundarios.filter((x) => x !== e.target.value))} style={{ width: "100%", padding: 9, borderRadius: 8, border: "1px solid #ddd", fontSize: 13, fontFamily: "inherit", background: "#fff" }}>
        <option value="">Uno nuevo (la IA lo arma, distinto a los de tus reels anteriores)</option>
        {personajes.map((p) => (
          <option key={p.id} value={p.id}>{p.nombre} · {TIPO_PARA_USUARIO[p.ficha.tipo]}</option>
        ))}
      </select>
      {protagonista && personajes.length > 1 && (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#444", marginBottom: 4 }}>Secundarios (opcional, hasta 2)</div>
          {personajes.filter((p) => p.id !== protagonista).map((p) => {
            const marcado = secundarios.includes(p.id);
            return (
              <label key={p.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, marginRight: 12, fontSize: 13 }}>
                <input type="checkbox" checked={marcado} disabled={!marcado && secundarios.length >= 2} onChange={() => onCambio(protagonista, marcado ? secundarios.filter((x) => x !== p.id) : [...secundarios, p.id])} />
                {p.nombre}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
