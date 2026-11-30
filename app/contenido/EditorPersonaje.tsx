"use client";
// Editor de un personaje de "Mis personajes": rasgos del kit y vista previa
// animada (el mismo dibujo de los reels). Se carga solo al abrirlo.
import { useMemo, useState } from "react";
import { Player } from "@remotion/player";
import { COLORES_ROPA, PELOS, PIELES, TIPOS_PERSONAJE, esAdulto, esMayor, type Accesorio, type ColorPelo, type ColorRopa, type Peinado, type Piel, type TipoPersonaje } from "@/video/ilustrado/kit/catalogoKit";
import { PEINADOS_POR_TIPO } from "@/video/ilustrado/kit/composicion";
import { FichaKitSchema, TIPO_PARA_USUARIO, fichaDistinta, type FichaKit } from "@/video/ilustrado/kit/elenco";
import { DURACION_PREVIEW, LADO_PREVIEW, PreviewPersonaje } from "@/video/ilustrado/kit/PreviewPersonaje";

const NOMBRE_PIEL: Record<Piel, string> = { clara: "Clara", triguena: "Trigueña", media: "Media", morena: "Morena", oscura: "Oscura" };
const NOMBRE_PELO: Record<ColorPelo, string> = { negro: "Negro", castano: "Castaño", castano_claro: "Castaño claro", rubio: "Rubio", pelirrojo: "Pelirrojo", canoso: "Canoso" };
const NOMBRE_PEINADO: Record<Peinado, string> = { corto: "Corto", largo: "Largo", colitas: "Colitas", mono: "Moño", rizado: "Rizado" };
const NOMBRE_ROPA: Record<ColorRopa, string> = { azul: "Azul", rojo: "Rojo", verde: "Verde", amarillo: "Amarillo", morado: "Morado", naranja: "Naranja", rosado: "Rosado", turquesa: "Turquesa", gris: "Gris", blanco: "Blanco" };
const NOMBRE_ACCESORIO: Record<Accesorio, string> = { ninguno: "Ninguno", gafas: "Gafas", bigote: "Bigote", delantal: "Delantal (pastelería, cocina)" };
const CON_BIGOTE: TipoPersonaje[] = ["papa", "vendedor", "emprendedor", "abuelo", "cliente"];
// Orden en que se ofrecen los tipos (lo más común en un negocio primero).
const ORDEN_TIPOS: TipoPersonaje[] = ["emprendedora", "emprendedor", "vendedora", "vendedor", "cliente", "influencer", "mama", "papa", "abuela", "abuelo", "profesora", "nina", "nino"];

// Ajusta lo que deja de valer al cambiar el tipo (peinado, canas, bigote).
export function ajustarATipo(f: FichaKit, tipo: TipoPersonaje): FichaKit {
  const peinados = PEINADOS_POR_TIPO[tipo];
  const pelo: ColorPelo = esMayor(tipo) ? "canoso" : f.pelo === "canoso" && tipo !== "profesora" ? "castano" : f.pelo;
  const sinAccesorio = (f.accesorio === "bigote" && !CON_BIGOTE.includes(tipo)) || (f.accesorio === "delantal" && !esAdulto(tipo));
  return { ...f, tipo, peinado: peinados.includes(f.peinado) ? f.peinado : peinados[0], pelo, accesorio: sinAccesorio ? "ninguno" : f.accesorio };
}

export default function EditorPersonaje({ inicial, onGuardar, onCancelar }: { inicial?: FichaKit; onGuardar: (f: FichaKit) => Promise<string | null>; onCancelar: () => void }) {
  const [f, setF] = useState<FichaKit>(() => inicial ?? fichaDistinta("emprendedora", [], String(Date.now()), ""));
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const validacion = FichaKitSchema.safeParse(f);
  // Solo los rasgos (no el nombre): el preview se redibuja al cambiar uno.
  const clave = JSON.stringify([f.tipo, f.piel, f.pelo, f.peinado, f.ropa, f.ropa2, f.accesorio]);
  const inputProps = useMemo(() => {
    const [tipo, piel, pelo, peinado, ropa, ropa2, accesorio] = JSON.parse(clave);
    return { ficha: { tipo, piel, pelo, peinado, ropa, ropa2, accesorio } };
  }, [clave]);

  async function guardar() {
    if (!validacion.success) {
      setError(validacion.error.issues[0]?.path[0] === "nombre" ? "Ponle un nombre al personaje." : validacion.error.issues[0]?.message ?? "Revisa los datos.");
      return;
    }
    setGuardando(true);
    setError(await onGuardar(validacion.data));
    setGuardando(false);
  }

  const muestras = <K extends string>(opciones: readonly K[], colores: Record<K, string>, nombres: Record<K, string>, valor: K, cambiar: (v: K) => void, prueba: string) => (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }} data-prueba={prueba}>
      {opciones.map((o) => (
        <button key={o} type="button" title={nombres[o]} aria-label={nombres[o]} aria-pressed={valor === o} onClick={() => cambiar(o)} style={{ width: 30, height: 30, borderRadius: "50%", background: colores[o], border: valor === o ? "3px solid #534AB7" : "1px solid #ccc", cursor: "pointer", boxShadow: valor === o ? "0 0 0 2px #fff inset" : "none" }} />
      ))}
    </div>
  );
  const pelos = (Object.keys(PELOS) as ColorPelo[]).filter((c) => (esMayor(f.tipo) ? c === "canoso" : c !== "canoso" || f.tipo === "profesora"));
  const accesorios = (["ninguno", "gafas", "bigote", "delantal"] as Accesorio[]).filter((a) => (a !== "bigote" || CON_BIGOTE.includes(f.tipo)) && (a !== "delantal" || esAdulto(f.tipo)));

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 300px) 1fr", gap: 20, alignItems: "start" }}>
      <div style={{ borderRadius: 14, overflow: "hidden", border: "1px solid #e5e5e5", background: "#EFE3CC" }}>
        <Player component={PreviewPersonaje} inputProps={inputProps} durationInFrames={DURACION_PREVIEW} fps={30} compositionWidth={LADO_PREVIEW} compositionHeight={LADO_PREVIEW} style={{ width: "100%", aspectRatio: "1 / 1" }} autoPlay loop />
        <div style={{ padding: "8px 12px", fontSize: 12.5, color: "#555", background: "#fff" }}>Así se ve en tus reels.</div>
      </div>
      <div>
        <label style={etiqueta}>Nombre</label>
        <input value={f.nombre} maxLength={40} placeholder="Ej: Daniela" onChange={(e) => setF({ ...f, nombre: e.target.value })} style={campo} />
        <label style={etiqueta}>¿Quién es?</label>
        <select value={f.tipo} onChange={(e) => setF(ajustarATipo(f, e.target.value as TipoPersonaje))} style={campo}>
          {ORDEN_TIPOS.filter((t) => TIPOS_PERSONAJE.includes(t)).map((t) => (
            <option key={t} value={t}>{TIPO_PARA_USUARIO[t]}</option>
          ))}
        </select>
        <label style={etiqueta}>Piel: {NOMBRE_PIEL[f.piel]}</label>
        {muestras(Object.keys(PIELES) as Piel[], PIELES, NOMBRE_PIEL, f.piel, (piel) => setF({ ...f, piel }), "piel")}
        <label style={etiqueta}>Peinado</label>
        <select value={f.peinado} onChange={(e) => setF({ ...f, peinado: e.target.value as Peinado })} style={campo}>
          {PEINADOS_POR_TIPO[f.tipo].map((p) => (
            <option key={p} value={p}>{NOMBRE_PEINADO[p]}</option>
          ))}
        </select>
        <label style={etiqueta}>Color de pelo: {NOMBRE_PELO[f.pelo]}</label>
        {muestras(pelos, PELOS, NOMBRE_PELO, f.pelo, (pelo) => setF({ ...f, pelo }), "pelo")}
        <label style={etiqueta}>Ropa (arriba): {NOMBRE_ROPA[f.ropa]}</label>
        {muestras(Object.keys(COLORES_ROPA) as ColorRopa[], COLORES_ROPA, NOMBRE_ROPA, f.ropa, (ropa) => setF({ ...f, ropa }), "ropa")}
        <label style={etiqueta}>Ropa (abajo): {NOMBRE_ROPA[f.ropa2]}</label>
        {muestras(Object.keys(COLORES_ROPA) as ColorRopa[], COLORES_ROPA, NOMBRE_ROPA, f.ropa2, (ropa2) => setF({ ...f, ropa2 }), "ropa2")}
        <label style={etiqueta}>Accesorio</label>
        <select value={f.accesorio} onChange={(e) => setF({ ...f, accesorio: e.target.value as Accesorio })} style={campo}>
          {accesorios.map((a) => (
            <option key={a} value={a}>{NOMBRE_ACCESORIO[a]}</option>
          ))}
        </select>
        {error && <div style={{ color: "#A32D2D", fontSize: 13, marginBottom: 10 }}>{error}</div>}
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={guardar} disabled={guardando} style={botonPrimario}>{guardando ? "Guardando…" : "Guardar personaje"}</button>
          <button type="button" onClick={onCancelar} disabled={guardando} style={botonSecundario}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

const etiqueta = { display: "block", fontSize: 12, fontWeight: 700, color: "#444", marginBottom: 6 } as const;
const campo = { width: "100%", boxSizing: "border-box", padding: 9, borderRadius: 8, border: "1px solid #ddd", fontSize: 13, fontFamily: "inherit", marginBottom: 12, background: "#fff" } as const;
const botonPrimario = { padding: "10px 16px", borderRadius: 8, border: "none", background: "#534AB7", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" } as const;
const botonSecundario = { padding: "10px 16px", borderRadius: 8, border: "1px solid #ddd", background: "#fff", color: "#444", fontSize: 13, fontWeight: 700, cursor: "pointer" } as const;
