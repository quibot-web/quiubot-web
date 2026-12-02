"use client";
// "Mi kit" (2 dic 2026, solo cuentas del reel ilustrado): el kit de los
// reels vestido con la marca. Rubro, lugar principal, colores (automáticos
// desde la paleta de la marca o elegidos) y dónde va el logo, con la vista
// previa en vivo (el mismo dibujo que en los reels). Los reels ya hechos no
// cambian: cada reel copia el kit al generarse.
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  ELEMENTOS_COLOR,
  KIT_VACIO,
  LUGAR_DE_RUBRO,
  LUGARES_PRINCIPALES,
  NOMBRE_ELEMENTO_COLOR,
  NOMBRE_RUBRO,
  NOMBRE_SITIO_LOGO,
  RUBROS_KIT,
  SITIOS_LOGO,
  coloresAutomaticos,
  vestidoDeMarca,
  type DatosMarcaKit,
  type KitMarca,
  type RubroKit,
} from "@/video/ilustrado/kit/vestidoMarca";

// La vista previa (con el dibujo del kit y el reproductor) se carga al abrir.
const VistaPreviaKit = dynamic(() => import("./VistaPreviaKit"), { ssr: false, loading: () => <div style={{ fontSize: 13, color: "#777" }}>Dibujando tu kit…</div> });

type Respuesta = { disponible: boolean; motivo?: string; aviso?: string; kit?: KitMarca; datos?: DatosMarcaKit; rubroSugerido?: RubroKit };
const NOMBRE_LUGAR: Record<(typeof LUGARES_PRINCIPALES)[number], string> = { joyeria: "Joyería", tienda_ropa: "Tienda de ropa", pasteleria: "Pastelería", tienda_belleza: "Tienda de belleza", tienda: "Tienda de barrio" };

export default function MiKit() {
  const [abierto, setAbierto] = useState(false);
  const [r, setR] = useState<Respuesta | null>(null);
  const [kit, setKit] = useState<KitMarca>(KIT_VACIO);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => {
    if (!abierto || r) return;
    fetch("/api/contenido/mi-kit")
      .then((x) => x.json())
      .then((d: Respuesta) => {
        setR(d);
        if (d.kit) setKit(d.kit);
      })
      .catch(() => setR({ disponible: false, motivo: "No se pudo leer tu kit." }));
  }, [abierto, r]);

  const datos = r?.datos;
  const rubro = kit.rubro ?? r?.rubroSugerido ?? "general";
  const vestido = useMemo(() => (datos ? vestidoDeMarca({ ...kit, rubro }, datos) : null), [kit, rubro, datos]);
  const auto = datos ? coloresAutomaticos(datos.colorPrimario, datos.colorSecundario) : null;

  async function guardar() {
    setGuardando(true);
    setMensaje(null);
    const res = await fetch("/api/contenido/mi-kit", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(kit) });
    const d = await res.json().catch(() => ({}));
    setGuardando(false);
    setMensaje(res.ok ? { ok: true, texto: "Kit guardado: tus próximos reels se verán así." } : { ok: false, texto: d.error ?? "No se pudo guardar tu kit." });
  }

  const logoTexto = !datos ? "" : datos.logoUrl ? "Se usa el logo de Mi marca." : datos.nombre ? `No tienes logo en Mi marca: se escribe "${datos.nombre}" con la fuente de tu marca.` : "No tienes logo ni nombre de marca en Mi marca: el letrero va liso hasta que los cargues.";

  return (
    <div style={caja} data-prueba="mi-kit">
      <button type="button" onClick={() => setAbierto(!abierto)} style={{ all: "unset", cursor: "pointer", display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 15, fontWeight: 800, color: "#222" }}>Mi kit</span>
        <span style={{ fontSize: 13, color: "#534AB7", fontWeight: 700 }}>{abierto ? "Ocultar" : "Ver y ajustar"}</span>
      </button>
      {abierto && (
        <div style={{ marginTop: 12 }}>
          <p style={{ fontSize: 13, color: "#555", margin: "0 0 12px" }}>Así se ve tu negocio en los reels ilustrados: tus colores, tu logo y tu lugar. Los reels que ya hiciste no cambian.</p>
          {!r && <p style={{ fontSize: 13, color: "#777" }}>Cargando…</p>}
          {r && !r.disponible && <p style={{ fontSize: 13, color: "#A32D2D" }}>{r.motivo ?? "\"Mi kit\" todavía no está disponible para tu cuenta."}</p>}
          {r?.disponible && datos && vestido && auto && (
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-start" }}>
              <div style={{ flex: "1 1 420px", minWidth: 280 }}>
                <VistaPreviaKit vestido={vestido} />
                <p style={{ fontSize: 12, color: "#777", margin: "6px 0 0" }}>{NOMBRE_LUGAR[vestido.lugar]}: así se ve en tus reels.</p>
              </div>
              <div style={{ flex: "1 1 260px", minWidth: 240 }}>
                {r.aviso && <p style={{ fontSize: 12, color: "#8A6416", background: "#FFF8E6", borderRadius: 8, padding: "6px 10px", margin: "0 0 10px" }}>{r.aviso}</p>}
                <label style={etiqueta}>Tipo de negocio</label>
                <select value={kit.rubro ?? ""} onChange={(e) => setKit({ ...kit, rubro: (e.target.value || null) as RubroKit | null, lugar_principal: null })} style={entrada}>
                  <option value="">Sugerido: {NOMBRE_RUBRO[r.rubroSugerido ?? "general"]}</option>
                  {RUBROS_KIT.map((x) => (
                    <option key={x} value={x}>
                      {NOMBRE_RUBRO[x]}
                    </option>
                  ))}
                </select>
                <label style={etiqueta}>Lugar principal de tus reels</label>
                <select value={kit.lugar_principal ?? ""} onChange={(e) => setKit({ ...kit, lugar_principal: (e.target.value || null) as KitMarca["lugar_principal"] })} style={entrada}>
                  <option value="">El de tu negocio: {NOMBRE_LUGAR[LUGAR_DE_RUBRO[rubro] as keyof typeof NOMBRE_LUGAR]}</option>
                  {LUGARES_PRINCIPALES.map((x) => (
                    <option key={x} value={x}>
                      {NOMBRE_LUGAR[x]}
                    </option>
                  ))}
                </select>
                <label style={etiqueta}>Colores</label>
                {ELEMENTOS_COLOR.map((el) => {
                  const propio = kit.colores[el];
                  return (
                    <div key={el} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <input type="color" value={propio ?? auto[el]} onChange={(e) => setKit({ ...kit, colores: { ...kit.colores, [el]: e.target.value.toUpperCase() } })} aria-label={NOMBRE_ELEMENTO_COLOR[el]} style={{ width: 34, height: 26, padding: 0, border: "1px solid #ddd", borderRadius: 6, background: "none" }} />
                      <span style={{ fontSize: 13, color: "#333", flex: 1 }}>{NOMBRE_ELEMENTO_COLOR[el]}</span>
                      {propio ? (
                        <button
                          type="button"
                          onClick={() => {
                            const resto = { ...kit.colores };
                            delete resto[el];
                            setKit({ ...kit, colores: resto });
                          }}
                          style={enlace}
                        >
                          Automático
                        </button>
                      ) : (
                        <span style={{ fontSize: 12, color: "#888" }}>Automático</span>
                      )}
                    </div>
                  );
                })}
                <label style={{ ...etiqueta, marginTop: 10 }}>Tu logo va en</label>
                {SITIOS_LOGO.map((sitio) => (
                  <label key={sitio} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#333", marginBottom: 4 }}>
                    <input type="checkbox" checked={kit.logo_en[sitio]} onChange={(e) => setKit({ ...kit, logo_en: { ...kit.logo_en, [sitio]: e.target.checked } })} />
                    {NOMBRE_SITIO_LOGO[sitio]}
                  </label>
                ))}
                <p style={{ fontSize: 12, color: "#777", margin: "4px 0 12px" }}>{logoTexto}</p>
                <button type="button" onClick={guardar} disabled={guardando} style={boton}>
                  {guardando ? "Guardando…" : "Guardar mi kit"}
                </button>
                {mensaje && <p style={{ fontSize: 12, color: mensaje.ok ? "#1F7A4D" : "#B91C1C", marginTop: 8 }}>{mensaje.texto}</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const caja = { background: "#fff", borderRadius: 14, border: "1px solid #e5e5e5", padding: 16, marginBottom: 16 } as const;
const etiqueta = { display: "block", fontSize: 12, fontWeight: 700, color: "#444", marginBottom: 6 } as const;
const entrada = { width: "100%", padding: 9, borderRadius: 8, border: "1px solid #ddd", fontSize: 13, fontFamily: "inherit", marginBottom: 10, background: "#fff" } as const;
const enlace = { all: "unset", cursor: "pointer", fontSize: 12, color: "#534AB7", fontWeight: 700 } as const;
const boton = { padding: "10px 16px", borderRadius: 8, border: "none", background: "#534AB7", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" } as const;
