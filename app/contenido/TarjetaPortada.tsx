"use client";
// Portada automática del reel (2 dic 2026, solo cuentas del reel
// ilustrado): vista previa en vivo (mismo dibujo que se sube), título o
// nombre de la serie, subtítulo de intriga del capítulo, personaje y
// "Regenerar portada". La portada se genera sola al preparar el video;
// acá se ajusta y se vuelve a generar.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Guion } from "@/video/guion.schema";
import { datosPortada } from "@/video/ilustrado/portada/portada";
import { entradaDesdeGuion, generarYSubirPortada, leerContextoPortada, lienzoDePortada, personajesDeGuion, type ContextoPortada } from "./portadaCliente";

export default function TarjetaPortada({ piezaId, guion }: { piezaId: string; guion: Guion }) {
  const [ctx, setCtx] = useState<ContextoPortada | null>(null);
  const [titulo, setTitulo] = useState("");
  const [subtitulo, setSubtitulo] = useState("");
  const [personaje, setPersonaje] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const personajes = useMemo(() => personajesDeGuion(guion), [guion]);

  useEffect(() => {
    let vigente = true;
    leerContextoPortada(piezaId).then((c) => {
      if (!vigente || !c) return;
      setCtx(c);
      setTitulo(c.serie && !c.serie.esPrimera ? "" : (c.portada.titulo ?? ""));
      setSubtitulo(c.portada.subtitulo ?? "");
      // El protagonista es la opción por defecto ("").
      setPersonaje(c.portada.personaje && c.portada.personaje !== personajes[0]?.id ? c.portada.personaje : "");
    });
    return () => {
      vigente = false;
    };
  }, [piezaId, personajes]);

  const serie = ctx?.serie ?? null;
  const propuesta = guion.ilustrado?.portada;
  const campos = { titulo: titulo.trim() || null, subtitulo: subtitulo.trim() || null, personaje: personaje || null };

  // Vista previa en vivo (el mismo dibujo que se sube).
  useEffect(() => {
    if (!ctx || !lienzo.current) return;
    const entrada = entradaDesdeGuion(guion, { serie: ctx.serie, ...campos });
    const datos = entrada && datosPortada(entrada);
    if (datos) lienzoDePortada(datos, lienzo.current).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, guion, titulo, subtitulo, personaje]);

  if (!ctx || !guion.ilustrado || personajes.length === 0) return null;

  async function regenerar() {
    setSubiendo(true);
    setAviso(null);
    const r = await generarYSubirPortada(piezaId, guion, campos);
    setSubiendo(false);
    if (r.ok) {
      setCtx((c) => (c ? { ...c, portada: { ...c.portada, url: r.url, omitida: false } } : c));
      setAviso({ ok: true, texto: "Portada lista: Instagram la usará al publicar." });
    } else setAviso({ ok: false, texto: r.error });
  }

  const estado = ctx.portada.omitida
    ? "Instagram no aceptó la portada anterior: ese reel salió con la portada por defecto."
    : ctx.portada.url
      ? "Portada guardada en tu Cloudinary."
      : "La portada se genera sola al preparar el video.";

  return (
    <div style={caja}>
      <div style={tituloCaja}>Portada del reel</div>
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
        <canvas ref={lienzo} width={1080} height={1920} aria-label="Vista previa de la portada" style={{ width: 162, height: 288, borderRadius: 10, border: "1px solid #e5e5e5", flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 220 }}>
          {serie ? (
            <>
              {serie.esPrimera ? (
                <Campo etiqueta="Nombre de la serie (lo heredan las demás partes)" valor={titulo} onCambio={setTitulo} sugerido={propuesta?.titulo ?? serie.nombre} deshabilitado={!ctx.editable} />
              ) : (
                <p style={{ fontSize: 12, color: "#666", margin: "0 0 10px" }}>
                  Serie: <b>{serie.nombre}</b> · Parte {serie.parte} de {serie.total}. El nombre se cambia en la parte 1.
                </p>
              )}
              <Campo etiqueta="Subtítulo de este capítulo (3 a 5 palabras)" valor={subtitulo} onCambio={setSubtitulo} sugerido={propuesta?.subtitulo ?? ""} deshabilitado={!ctx.editable} />
            </>
          ) : (
            <Campo etiqueta="Título de la portada (3 a 5 palabras)" valor={titulo} onCambio={setTitulo} sugerido={propuesta?.titulo ?? ""} deshabilitado={!ctx.editable} />
          )}
          <label style={etiqueta}>Personaje de la portada</label>
          <select value={personaje} onChange={(e) => setPersonaje(e.target.value)} disabled={!ctx.editable} style={entrada}>
            {personajes.map((p, i) => (
              <option key={p.id} value={i === 0 ? "" : p.id}>
                {p.etiqueta}
              </option>
            ))}
          </select>
          <p style={{ fontSize: 12, color: ctx.portada.omitida ? "#8A6416" : "#777", margin: "4px 0 10px" }}>{estado}</p>
          <button type="button" onClick={regenerar} disabled={subiendo || !ctx.editable} style={botonPrimario}>
            {subiendo ? "Generando…" : "Regenerar portada"}
          </button>
          {aviso && <p style={{ fontSize: 12, color: aviso.ok ? "#1F7A4D" : "#B91C1C", marginTop: 8 }}>{aviso.texto}</p>}
        </div>
      </div>
    </div>
  );
}

function Campo({ etiqueta: texto, valor, onCambio, sugerido, deshabilitado }: { etiqueta: string; valor: string; onCambio: (v: string) => void; sugerido: string; deshabilitado: boolean }) {
  return (
    <>
      <label style={etiqueta}>{texto}</label>
      <input value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={sugerido || undefined} maxLength={60} disabled={deshabilitado} style={entrada} />
    </>
  );
}

const caja = { background: "#fff", borderRadius: 14, border: "1px solid #e5e5e5", padding: 16, marginTop: 10 } as const;
const tituloCaja = { fontSize: 14, fontWeight: 800, color: "#222", marginBottom: 10 } as const;
const etiqueta = { display: "block", fontSize: 12, fontWeight: 700, color: "#444", marginBottom: 6 } as const;
const entrada = { width: "100%", padding: 10, borderRadius: 8, border: "1px solid #ddd", fontSize: 13, fontFamily: "inherit", marginBottom: 10 } as const;
const botonPrimario = { padding: "10px 16px", borderRadius: 8, border: "none", background: "#534AB7", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" } as const;
