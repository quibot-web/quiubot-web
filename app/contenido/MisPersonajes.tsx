"use client";
// "Mis personajes" (solo cuentas del reel ilustrado): el elenco de la marca
// con el kit. Crear, editar y borrar; cada uno con su vista previa.
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { TIPO_PARA_USUARIO, type FichaKit } from "@/video/ilustrado/kit/elenco";
import { svgRetrato } from "@/video/ilustrado/kit/dibujoPersonaje";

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

// Miniatura: la cara del personaje tal cual sale en los reels (el mismo
// dibujo del kit, como imagen SVG; sin cargar el reproductor).
const uriSvg = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
function Muestra({ ficha }: { ficha: FichaKit }) {
  const src = useMemo(() => uriSvg(svgRetrato({ tipo: ficha.tipo, piel: ficha.piel, pelo: ficha.pelo, peinado: ficha.peinado, ropa: ficha.ropa, ropa2: ficha.ropa2, accesorio: ficha.accesorio })), [ficha.tipo, ficha.piel, ficha.pelo, ficha.peinado, ficha.ropa, ficha.ropa2, ficha.accesorio]);
  // eslint-disable-next-line @next/next/no-img-element -- dibujo del kit generado en el navegador
  return <img src={src} alt="" aria-hidden width={64} height={64} style={{ width: 64, height: 64, flexShrink: 0, borderRadius: 12, background: "#EFE3CC" }} data-prueba="retrato" />;
}

const enlace = { all: "unset", cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: "#534AB7" } as const;
