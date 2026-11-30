"use client";
// "Mis personajes" (solo cuentas del reel ilustrado): el elenco de la marca
// con el kit. Crear, editar y borrar; cada uno con su vista previa.
import { useState } from "react";
import dynamic from "next/dynamic";
import { TIPO_PARA_USUARIO, type FichaKit } from "@/video/ilustrado/kit/elenco";
import { COLORES_ROPA, PIELES } from "@/video/ilustrado/kit/catalogoKit";

// El editor (con el dibujo del kit) se carga solo al abrirlo.
const EditorPersonaje = dynamic(() => import("./EditorPersonaje"), { ssr: false, loading: () => <div style={{ fontSize: 13, color: "#777" }}>Cargando editor…</div> });

export type PersonajeMarcaUI = { id: string; nombre: string; ficha: FichaKit };

export default function MisPersonajes({ personajes, onCambio, motivo }: { personajes: PersonajeMarcaUI[]; onCambio: (p: PersonajeMarcaUI[]) => void; motivo?: string | null }) {
  const [abierto, setAbierto] = useState(false);
  const [editando, setEditando] = useState<PersonajeMarcaUI | "nuevo" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function guardar(ficha: FichaKit): Promise<string | null> {
    const esNuevo = editando === "nuevo";
    const res = await fetch(esNuevo ? "/api/personajes" : `/api/personajes/${(editando as PersonajeMarcaUI).id}`, { method: esNuevo ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ficha) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.error || "No se pudo guardar el personaje.";
    onCambio(esNuevo ? [...personajes, data.personaje] : personajes.map((p) => (p.id === data.personaje.id ? data.personaje : p)));
    setEditando(null);
    return null;
  }

  async function borrar(p: PersonajeMarcaUI) {
    if (!window.confirm(`¿Borrar a ${p.nombre}? Los reels que ya lo usaron no cambian.`)) return;
    setError(null);
    const res = await fetch(`/api/personajes/${p.id}`, { method: "DELETE" });
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error || "No se pudo borrar.");
      return;
    }
    onCambio(personajes.filter((x) => x.id !== p.id));
  }

  return (
    <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e5e5", padding: 16, marginBottom: 16 }} data-prueba="mis-personajes">
      <button type="button" onClick={() => setAbierto(!abierto)} style={{ all: "unset", cursor: "pointer", display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 15, fontWeight: 800, color: "#222" }}>Mis personajes {personajes.length ? `(${personajes.length})` : ""}</span>
        <span style={{ fontSize: 13, color: "#534AB7", fontWeight: 700 }}>{abierto ? "Ocultar" : "Ver y crear"}</span>
      </button>
      {abierto && (
        <div style={{ marginTop: 12 }}>
          <p style={{ fontSize: 13, color: "#555", margin: "0 0 12px" }}>Los personajes de tus reels ilustrados. Elige quién actúa al crear cada reel; en una serie, el siguiente episodio sigue con el mismo.</p>
          {motivo && <p style={{ fontSize: 13, color: "#A32D2D" }}>{motivo}</p>}
          {editando ? (
            <EditorPersonaje inicial={editando === "nuevo" ? undefined : editando.ficha} onGuardar={guardar} onCancelar={() => setEditando(null)} />
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 10, marginBottom: 12 }}>
                {personajes.map((p) => (
                  <div key={p.id} style={{ border: "1px solid #eee", borderRadius: 12, padding: 10, display: "flex", gap: 10, alignItems: "center" }}>
                    <Muestra ficha={p.ficha} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 14, color: "#222" }}>{p.nombre}</div>
                      <div style={{ fontSize: 12, color: "#777", marginBottom: 6 }}>{TIPO_PARA_USUARIO[p.ficha.tipo]}</div>
                      <button type="button" onClick={() => setEditando(p)} style={enlace}>Editar</button> · <button type="button" onClick={() => borrar(p)} style={{ ...enlace, color: "#A32D2D" }}>Borrar</button>
                    </div>
                  </div>
                ))}
              </div>
              {error && <p style={{ fontSize: 13, color: "#A32D2D" }}>{error}</p>}
              {!motivo && (
                <button type="button" onClick={() => setEditando("nuevo")} style={{ padding: "10px 16px", borderRadius: 8, border: "none", background: "#534AB7", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                  + Crear personaje
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Miniatura liviana (sin el dibujo del kit): los colores del personaje.
function Muestra({ ficha }: { ficha: FichaKit }) {
  return (
    <div aria-hidden style={{ width: 40, height: 56, position: "relative", flexShrink: 0 }}>
      <div style={{ position: "absolute", left: 10, top: 2, width: 20, height: 20, borderRadius: "50%", background: PIELES[ficha.piel] }} />
      <div style={{ position: "absolute", left: 6, top: 22, width: 28, height: 18, borderRadius: "8px 8px 2px 2px", background: COLORES_ROPA[ficha.ropa] }} />
      <div style={{ position: "absolute", left: 9, top: 40, width: 22, height: 14, borderRadius: 2, background: COLORES_ROPA[ficha.ropa2] }} />
    </div>
  );
}

const enlace = { all: "unset", cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: "#534AB7" } as const;
