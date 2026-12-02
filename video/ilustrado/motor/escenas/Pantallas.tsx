// Pantallas del celular del reel ilustrado (feed, chat, perfil). El
// celular es una sola isla; el motor decide qué pantalla se ve. Cada
// pantalla arma su animación desde los cuadros de sus acciones.
import { spring } from "remotion";
import { colorTextoSobre } from "../../../tema";
import { IconoCheck } from "../../../iconos";
import { ALTO_BARRA_FEED, ALTO_POST, BarraSuperiorFeed, Burbuja, Post, type TipoPost } from "../../Objetos";
import { IconoBolsa } from "../../Ilustraciones";
import { ImagenFija } from "../../imagenesFijas";
import { claves, latido, primero, rampa } from "../animacion";
import { PANTALLA } from "../catalogo";
import type { PropsEscena } from "./tipos";

// ---------- Feed ----------
const POSTS: TipoPost[] = ["comida", "anuncio", "paisaje", "mascota", "anuncio", "ropa", "anuncio", "comida", "paisaje", "anuncio", "mascota", "ropa", "anuncio", "comida"];
// La publicación "centrada" queda justo debajo de la barra de la app: la
// cámara ancla la pantalla debajo del subtítulo (catalogo.ts, ZONA_POST).
const centrar = (k: number) => k * ALTO_POST;
const siguienteAnuncio = (desde: number) => {
  const i = POSTS.findIndex((t, k) => k > desde && t === "anuncio");
  return i === -1 ? Math.min(POSTS.length - 1, Math.floor(desde) + 1) : i;
};
const ACCIONES_CON_MANO = new Set(["aparece_anuncio", "pasa_de_largo", "desliza", "se_detiene"]);
const ACCIONES_QUE_DESLIZAN = new Set(["aparece_anuncio", "pasa_de_largo", "desliza", "foto_apagada", "foto_se_aclara", "vuelve"]);

type EstadoFeed = {
  pares: [number, number][]; // [cuadro, posición en publicaciones]
  fotoApagada: number | null; // índice del anuncio con la foto apagada
  corazones: { post: number; cuadro: number }[];
  ojos: { post: number; cuadro: number; hasta: number }[];
  mano: { cuadro: number; accion: string }[];
};

// Puro: de la lista de acciones del feed (en orden) a la coreografía.
export function coreografiaFeed(acciones: { accion: string; cuadro: number }[]): EstadoFeed {
  const ordenadas = [...acciones].sort((a, b) => a.cuadro - b.cuadro);
  let pos = 0;
  const historial: number[] = [];
  const res: EstadoFeed = { pares: [], fotoApagada: null, corazones: [], ojos: [], mano: [] };
  let ultimoCuadro = 0;
  ordenadas.forEach((a, i) => {
    const desde = i === 0 ? 0 : Math.max(a.cuadro, ultimoCuadro);
    let destino = pos;
    switch (a.accion) {
      case "aparece_anuncio":
        destino = siguienteAnuncio(Math.round(pos));
        if (i === 0) pos = destino - 0.7;
        break;
      case "pasa_de_largo":
        destino = pos + 1.25;
        break;
      case "desliza":
        destino = Math.round(pos) + 1;
        break;
      case "foto_apagada":
        destino = siguienteAnuncio(Math.round(pos));
        res.fotoApagada = destino;
        break;
      case "foto_se_aclara":
        destino = res.fotoApagada ?? Math.round(pos);
        break;
      case "vuelve":
        destino = historial[historial.length - 1] ?? pos;
        break;
      case "se_detiene":
        destino = Math.round(pos);
        res.corazones.push({ post: destino, cuadro: a.cuadro });
        break;
      case "micro":
        // Se desliza un poco, sin cambiar de publicación.
        destino = Math.round(pos + 0.12) === Math.round(pos) ? pos + 0.12 : pos - 0.12;
        break;
      case "lo_miran":
        res.ojos.push({ post: Math.round(pos), cuadro: a.cuadro, hasta: ordenadas[i + 1]?.cuadro ?? Infinity });
        break;
    }
    if (i === 0) res.pares.push([0, pos]);
    if (ACCIONES_QUE_DESLIZAN.has(a.accion) || destino !== pos) {
      if (Math.round(pos) !== Math.round(destino)) historial.push(Math.round(pos));
      res.pares.push([desde, pos]);
      res.pares.push([desde + 14, destino]);
      ultimoCuadro = desde + 14;
      pos = destino;
    }
    if (ACCIONES_CON_MANO.has(a.accion)) res.mano.push({ cuadro: i === 0 ? 0 : a.cuadro, accion: a.accion });
  });
  if (res.pares.length === 0) res.pares.push([0, 0]);
  return res;
}

export function PantallaFeed({ frame, fps, d, marca, fotoUrl, recursos, escenario }: PropsEscena) {
  const acciones = Object.entries(d).flatMap(([accion, cuadros]) => cuadros.map((cuadro) => ({ accion, cuadro })));
  const c = coreografiaFeed(acciones);
  const pos = claves(c.pares, frame);
  const scroll = centrar(pos);
  const aclara = primero(d.foto_se_aclara);
  // Solo se dibujan las publicaciones que se ven (rendimiento).
  const visibles = POSTS.map((tipo, i) => ({ tipo, i })).filter(({ i }) => (i + 1) * ALTO_POST > scroll && i * ALTO_POST < scroll + PANTALLA.alto);
  const mano = [...c.mano].reverse().find((m) => frame >= m.cuadro - 10) ?? null;
  // La mano aparece para el gesto y se va al terminarlo (no tapa lo que sigue).
  const manoVisible = mano !== null && frame <= mano.cuadro + 26;
  const opacidadMano = mano ? 1 - rampa(frame, mano.cuadro + 18, 8) : 0;
  const tocando = mano?.accion === "se_detiene";
  const progresoMano = mano ? rampa(frame, mano.cuadro, 14) : 0;
  // El toque cae sobre la foto de la publicación (debajo de la barra).
  const manoY = tocando ? 500 : 1150 - 650 * progresoMano;
  const manoEscala = tocando && mano ? 1 - 0.18 * Math.sin(Math.min(1, Math.max(0, (frame - (mano.cuadro - 6)) / 16)) * Math.PI) : 1;
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: ALTO_BARRA_FEED, bottom: 0, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: -scroll, height: POSTS.length * ALTO_POST }}>
          {visibles.map(({ tipo, i }) => {
            const corazon = c.corazones.find((h) => h.post === i && frame >= h.cuadro);
            return (
              <Post
                key={i}
                tipo={i === c.fotoApagada ? "anuncio_apagado" : tipo}
                indice={i}
                fotoUrl={fotoUrl}
                fotoApagadaUrl={recursos.fotoApagada}
                fotoClaraUrl={recursos.fotoClara}
                brillo={rampa(frame, aclara, 12)}
                colorMarca={marca.colorMarca}
                nombreTienda={marca.nombreTienda}
                textoCta={escenario?.mensajes ? "Enviar mensaje" : "Comprar ahora"}
                corazon={corazon ? spring({ frame: frame - corazon.cuadro, fps, config: { damping: 9, stiffness: 160 } }) : 0}
              />
            );
          })}
        </div>
        {/* Ojos sobre la publicación: "la gente ve tu anuncio" */}
        {c.ojos.flatMap((o) =>
          [0, 1, 2].map((k) => {
            const v = (frame >= o.cuadro + k * 4 ? spring({ frame: frame - o.cuadro - k * 4, fps, config: { damping: 12 } }) : 0) * (1 - rampa(frame, o.hasta, 8));
            if (v <= 0.01) return null;
            return (
              <div key={`${o.cuadro}-${k}`} style={{ position: "absolute", left: 70 + k * 190, top: o.post * ALTO_POST - scroll + 180 + (k % 2) * 90, width: 170, height: 170, transform: `scale(${v})`, opacity: v }}>
<ImagenFija nombre="ojo" ancho={170} alto={170} />
              </div>
            );
          })
        )}
      </div>
      <BarraSuperiorFeed />
      {manoVisible && <Mano x={420} y={manoY} escala={manoEscala} opacidad={opacidadMano} />}
    </>
  );
}

function Mano({ x, y, escala, opacidad = 1 }: { x: number; y: number; escala: number; opacidad?: number }) {
  return (
    <div style={{ position: "absolute", left: x, top: y, opacity: opacidad, transform: `scale(${escala}) rotate(-12deg)`, transformOrigin: "30% 10%" }}>
      <ImagenFija nombre="mano" ancho={240} alto={240} />
    </div>
  );
}

// ---------- Chat ----------
const VERDE_RESPUESTA = "#0F7A3C";
const HORAS = ["10:42", "10:42", "10:43", "10:43", "10:44", "10:44"];

// Si el primer mensaje llega poco después de abrir el chat, ya se ve al
// abrirlo: el chat nunca arranca vacío (QC de staging, 23 nov 2026).
const ADELANTAR_PRIMER_MENSAJE = 45; // cuadros (1,5 s)

// Lo que escribe la clienta según el rubro de la historia (sin precios ni datos).
const MENSAJES_RUBRO: Record<string, string[]> = { ropa: ["Hola", "¿Precio?", "¿Hay talla M?"], pasteleria: ["Hola", "¿Te quedan tortas?", "¿Hacen domicilio?"], belleza: ["Hola", "¿Precio?", "¿Sirve para piel seca?"] };

export function PantallaChat({ frame, fps, d, marca, desdePantalla, escenario }: PropsEscena) {
  const mensajesCliente = (escenario?.rubro && MENSAJES_RUBRO[escenario.rubro]) || marca.chat.cliente;
  const aparece = (desde: number) => (frame >= desde ? spring({ frame: frame - desde, fps, config: { damping: 13 } }) : 0);
  // Si la historia habla de mensajes, el chat se llena: desde el primero,
  // los mensajes del rubro llegan seguidos (cada ~0,27 s), así se ven todos
  // aunque la voz nombre el chat al final de la frase.
  const primeraLlegada = d.llega_mensaje?.[0];
  const llegadas = escenario?.mensajes && primeraLlegada !== undefined ? mensajesCliente.map((_, k) => primeraLlegada + k * 8) : [...(d.llega_mensaje ?? [])];
  const items = [
    ...llegadas.map((cuadro, k) => {
      // El primero, si llega poco después de abrir el chat, ya está al abrirlo (sin animación).
      const inmediato = k === 0 && desdePantalla !== undefined && cuadro - desdePantalla <= ADELANTAR_PRIMER_MENSAJE;
      return { tipo: "cliente" as const, cuadro: inmediato ? Math.min(cuadro, desdePantalla!) : cuadro, inmediato, texto: mensajesCliente[k % mensajesCliente.length] };
    }),
    ...(d.responde ?? []).slice(0, 1).map((cuadro) => ({ tipo: "tienda" as const, cuadro, inmediato: false, texto: marca.chat.respuesta })),
  ].sort((a, b) => a.cuadro - b.cuadro);
  const venta = primero(d.se_vuelve_venta);
  const indiceBolsa = venta === undefined ? -1 : items.map((it, i) => ({ it, i })).filter(({ it }) => it.tipo === "cliente" && it.cuadro <= venta).pop()?.i ?? -1;
  const aBolsa = rampa(frame, venta, 8);
  // Micro-acción del chat: la cliente aparece "escribiendo" un momento.
  const escribiendo = (d.micro ?? []).some((c) => frame >= c && frame <= c + 36);
  return (
    <div style={{ position: "absolute", inset: 0, background: "#F7F7FA", display: "flex", flexDirection: "column", fontFamily: "Poppins, sans-serif" }}>
      <div style={{ height: ALTO_BARRA_FEED + 30, background: "#fff", borderBottom: "2px solid #eee", display: "flex", alignItems: "flex-end", gap: 18, padding: "0 26px 22px" }}>
        <ImagenFija nombre="ico-atras" ancho={46} alto={46} />
        <div style={{ width: 72, height: 72, borderRadius: "50%", background: "#D65DB1", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 34, fontWeight: 800 }}>C</div>
        <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
          <span style={{ fontSize: 32, fontWeight: 700, color: "#1c1c22" }}>Camila</span>
          <span style={{ fontSize: 22, color: "#2B7A3F", display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 12, height: 12, borderRadius: 6, background: "#2BB24C", display: "inline-block" }} />
            {escribiendo ? "escribiendo" : "En línea"}
          </span>
        </div>
      </div>
      {/* Lugar de cada mensaje reservado desde el inicio: nada se corre cuando llega otro. */}
      <div style={{ display: "flex", flexDirection: "column", gap: 22, padding: "30px 30px 0" }}>
        <div style={{ alignSelf: "center", padding: "6px 18px", borderRadius: 16, background: "#E6E6EC", color: "#4b4b55", fontSize: 22, fontWeight: 600 }}>Hoy</div>
        {items.map((it, i) => {
          const a = it.inmediato ? (frame >= it.cuadro ? 1 : 0) : aparece(it.cuadro);
          if (it.tipo === "tienda") {
            return (
              <div key={i} style={{ alignSelf: "flex-end", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10, opacity: a }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 20, background: "#FFF4D1", color: "#7A4D00", fontSize: 24, fontWeight: 700 }}>
                  <ImagenFija nombre="ico-rayo" ancho={28} alto={28} />
                  Al instante
                </div>
                <Burbuja propia aparicion={a} color={VERDE_RESPUESTA} hora={HORAS[i] ?? "10:44"} leido={frame >= it.cuadro + 20}>
                  {it.texto}
                </Burbuja>
              </div>
            );
          }
          const esBolsa = i === indiceBolsa;
          return (
            <div key={i} style={{ position: "relative", alignSelf: "flex-start" }}>
              <div style={{ opacity: esBolsa ? 1 - aBolsa : 1, transform: esBolsa ? `scale(${1 - 0.6 * aBolsa})` : undefined, transformOrigin: "0% 50%" }}>
                <Burbuja aparicion={a} hora={HORAS[i] ?? "10:44"}>
                  {it.texto}
                  {/^hola/i.test(it.texto) && <ImagenFija nombre="ico-saludo" ancho={46} alto={46} />}
                </Burbuja>
              </div>
              {esBolsa && aBolsa > 0 && <IconoBolsa tamano={190} color={marca.colorMarca} estilo={{ position: "absolute", left: 40, top: -40, transform: `scale(${aBolsa})` }} />}
            </div>
          );
        })}
      </div>
      {/* Barra para escribir, como en cualquier app de chat. */}
      <div style={{ position: "absolute", left: 24, right: 24, bottom: 40, height: 96, borderRadius: 48, background: "#fff", border: "2px solid #E2E2E8", display: "flex", alignItems: "center", padding: "0 30px", gap: 18 }}>
        <span style={{ flex: 1, fontSize: 30, color: "#8a8a96" }}>Escribe un mensaje</span>
        <div style={{ width: 64, height: 64, borderRadius: 32, background: marca.colorMarca }} />
      </div>
    </div>
  );
}

// ---------- Perfil ----------
// Sin contadores (publicaciones, seguidores): nunca se inventan.
export function PantallaPerfil({ frame, d, marca, fotoUrl }: PropsEscena) {
  const toque = primero(d.toque_seguir);
  const siguiendo = toque !== undefined && frame >= toque + 3;
  const manoVisible = toque !== undefined && frame >= toque - 24 && frame <= toque + 40;
  const manoEscala = toque !== undefined ? 1 - 0.18 * Math.sin(Math.min(1, Math.max(0, (frame - (toque - 6)) / 16)) * Math.PI) : 1;
  return (
    <div style={{ position: "absolute", inset: 0, background: "#fff", fontFamily: "Poppins, sans-serif", color: "#1c1c22" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 30, padding: `${ALTO_BARRA_FEED + 40}px 36px 30px` }}>
        <div style={{ width: 200, height: 200, borderRadius: "50%", flexShrink: 0, background: marca.logoUrl ? "#fff" : `linear-gradient(145deg, ${marca.colorMarca}, ${marca.colorSecundario})`, border: marca.logoUrl ? `6px solid ${marca.colorMarca}` : undefined, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", color: colorTextoSobre(marca.colorMarca), fontSize: 100, fontWeight: 900 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- dibujo del video; precargada en ReelIlustrado */}
          {marca.logoUrl ? <img src={marca.logoUrl} alt="" crossOrigin="anonymous" style={{ width: "78%", height: "78%", objectFit: "contain" }} /> : marca.inicial}
        </div>
        <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.25, minWidth: 0 }}>
          <span style={{ fontSize: 36, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden" }}>{marca.nombreTienda}</span>
          {marca.descripcionPerfil && <span style={{ fontSize: 26, color: "#3b3b45" }}>{marca.descripcionPerfil}</span>}
        </div>
      </div>
      <div style={{ margin: "40px 36px 36px", height: 110, borderRadius: 24, background: siguiendo ? "#0F7A3C" : marca.colorMarca, color: siguiendo ? "#fff" : colorTextoSobre(marca.colorMarca), display: "flex", alignItems: "center", justifyContent: "center", gap: 14, fontSize: 48, fontWeight: 800, transform: `scale(${(siguiendo && toque !== undefined ? 1 + 0.05 * (1 - rampa(frame, toque + 3, 8)) : 1) * (1 + 0.04 * latido(frame, d.micro))})` }}>
        {siguiendo ? "Siguiendo" : "Seguir"}
        {siguiendo && <IconoCheck tamano={48} color="#fff" />}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, padding: "0 6px" }}>
        {(["foto", "comida", "paisaje", "mascota", "ropa", "foto"] as const).map((t, i) => (
          <div key={i} style={{ height: 230, overflow: "hidden" }}>
            {/* <img>, no background url(): el renderizador del navegador no dibuja fondos con imagen. */}
            {t === "foto" ? (
              // eslint-disable-next-line @next/next/no-img-element -- dibujo del video; precargada en ReelIlustrado
              <img src={fotoUrl} alt="" decoding="sync" crossOrigin="anonymous" style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <ImagenFija nombre={`ilu-${t}`} ancho="100%" alto="100%" estilo={{ objectFit: "cover" }} />
            )}
          </div>
        ))}
      </div>
      {manoVisible && <Mano x={330} y={470} escala={manoEscala} />}
    </div>
  );
}

// ---------- Publicación propia (con "Promocionar") ----------
// La publicación de la MARCA (su cuenta, sin "Patrocinado"): los Me gusta
// suben con corazones y el dedo toca "Promocionar". Historia narrada: la
// opción "promocionar la publicación con más likes".
const ALTO_FOTO_PUBLICACION = 600;
const AZUL_PROMOCIONAR = "#0A84FF";
const formatoMiles = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export function PantallaPublicacion({ frame, fps, d, marca, fotoUrl, fotoPrendas }: PropsEscena) {
  const suben = primero(d.suben_likes);
  const toque = primero(d.toca_promocionar);
  const k = rampa(frame, suben, 45);
  const meGusta = 96 + (1204 - 96) * (1 - (1 - k) * (1 - k));
  const lleno = suben !== undefined && frame >= suben;
  const presion = toque !== undefined ? Math.sin(Math.min(1, Math.max(0, (frame - toque) / 10)) * Math.PI) : 0;
  const promocionado = toque !== undefined && frame >= toque + 6;
  const yFoto = ALTO_BARRA_FEED + 96;
  const yBoton = yFoto + ALTO_FOTO_PUBLICACION + 84 + 56 + 12;
  // La mano baja hasta el botón para tocarlo y se va.
  const manoVisible = toque !== undefined && frame >= toque - 12 && frame <= toque + 26;
  const manoY = toque !== undefined ? yBoton - 30 + 200 * (1 - rampa(frame, toque - 12, 12)) : 0;
  return (
    <div style={{ position: "absolute", inset: 0, background: "#fff", fontFamily: "Poppins, sans-serif", color: "#1c1c22" }}>
      <div style={{ height: ALTO_BARRA_FEED, display: "flex", alignItems: "flex-end", gap: 18, padding: "0 26px 22px", borderBottom: "2px solid #eee" }}>
        <ImagenFija nombre="ico-atras" ancho={46} alto={46} />
        <span style={{ fontSize: 32, fontWeight: 700 }}>Publicaciones</span>
      </div>
      <div style={{ height: 96, display: "flex", alignItems: "center", gap: 18, padding: "0 26px" }}>
        <div style={{ width: 64, height: 64, borderRadius: "50%", background: marca.logoUrl ? "#fff" : marca.colorMarca, border: marca.logoUrl ? `3px solid ${marca.colorMarca}` : undefined, overflow: "hidden", color: colorTextoSobre(marca.colorMarca), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 800 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- dibujo del video; precargada en ReelIlustrado */}
          {marca.logoUrl ? <img src={marca.logoUrl} alt="" crossOrigin="anonymous" style={{ width: "80%", height: "80%", objectFit: "contain" }} /> : marca.inicial}
        </div>
        <span style={{ fontSize: 28, fontWeight: 700 }}>{marca.nombreTienda}</span>
      </div>
      <div style={{ position: "relative", height: ALTO_FOTO_PUBLICACION, overflow: "hidden", background: "#eee" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- dibujo del video; precargada en ReelIlustrado */}
        <img alt="" decoding="sync" crossOrigin="anonymous" src={fotoPrendas ?? fotoUrl} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        {/* Corazones que suben mientras crecen los Me gusta. */}
        {suben !== undefined &&
          [0, 1, 2, 3, 4, 5].map((i) => {
            const t = frame - suben - i * 7;
            if (t < 0 || t > 40) return null;
            const q = t / 40;
            return (
              <div key={i} style={{ position: "absolute", left: 470 + ((i * 53) % 150), top: ALTO_FOTO_PUBLICACION - 140 - 380 * q, width: 110, height: 110, opacity: 1 - q, transform: `scale(${0.6 + 0.5 * Math.sin(q * Math.PI)})` }}>
                <ImagenFija nombre="corazon-grande" ancho={110} alto={110} />
              </div>
            );
          })}
      </div>
      <div style={{ height: 84, display: "flex", alignItems: "center", gap: 28, padding: "0 26px" }}>
        <ImagenFija nombre={lleno ? "ico-corazon-lleno" : "ico-corazon"} ancho={50} alto={50} estilo={{ transform: `scale(${1 + 0.25 * latido(frame, d.suben_likes, 12)})` }} />
        <ImagenFija nombre="ico-comentario" ancho={48} alto={48} />
        <ImagenFija nombre="ico-compartir" ancho={48} alto={48} />
      </div>
      <div style={{ height: 56, padding: "0 26px", fontSize: 30, fontWeight: 800 }}>{formatoMiles(meGusta)} Me gusta</div>
      <div style={{ position: "absolute", left: 26, right: 26, top: yBoton, height: 92, borderRadius: 18, background: promocionado ? "#0062CC" : AZUL_PROMOCIONAR, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", gap: 14, fontSize: 34, fontWeight: 800, transform: `scale(${1 - 0.05 * presion})` }}>
        {promocionado && <IconoCheck tamano={40} />}
        {promocionado ? "Promocionando" : "Promocionar"}
      </div>
      {manoVisible && <Mano x={330} y={manoY} escala={1 - 0.15 * presion} opacidad={1 - rampa(frame, (toque ?? 0) + 18, 8)} />}
    </div>
  );
}

