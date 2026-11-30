// Escenas "isla" del reel ilustrado: objetos del mundo con su propio
// lugar. Cada una dibuja en coordenadas de su isla (el motor la ubica) y
// reacciona a los cuadros de sus acciones (d). Sin texto.
import { spring } from "remotion";
import { Billetera, Grafica, Moneda, Persona, Reloj, SombraPiso } from "../../Objetos";
import { rampa, cuantas, latido, primero } from "../animacion";
import { BILLETERA_LOCAL, BOCA_BILLETERA_LOCAL, CARTEL_LOCAL, type IconoOpcion, CLIENTE_LOCAL, ELEGIDOS_MULTITUD, GRAFICA_LOCAL, ISLAS, PERSONAS_MULTITUD, RELOJ_LOCAL } from "../catalogo";
import { IconoBurbuja } from "../../../iconos";
import { colorTextoSobre } from "../../../tema";
import { quitarGlifosFueraDeFuentes } from "../../../glifos";
import type { PropsEscena } from "./tipos";
import { ImagenFija } from "../../imagenesFijas";
import { EscenaKit } from "../../kit/EscenaKit";
import { ESCALA_PREGUNTA, MARGEN_PREGUNTA, TOPE_CABEZA_PREGUNTA, vistaDeLaPregunta } from "../../kit/pregunta";

export const TAM_MONEDA = 260;

// ---------- Billetera ----------
export function IslaBilletera({ frame, fps, d }: PropsEscena) {
  const salidas = d.sale_moneda ?? [];
  const cierre = primero(d.se_cierra);
  const llena = primero(d.se_llena);
  const recibidas = cuantas(d.recibe_moneda, frame);
  const recibeAnim = (d.recibe_moneda ?? []).reduce((acc, c) => acc + rampa(frame, c + 14, 10), 0);
  const inflado = 1 - 0.2 * Math.min(3, cuantas(salidas, frame)) + 0.25 * Math.min(recibidas, recibeAnim) + 0.55 * rampa(frame, llena === undefined ? undefined : llena + 16, 16);
  const candado = cierre !== undefined && frame >= cierre ? spring({ frame: frame - cierre, fps, config: { damping: 11 } }) : 0;
  return (
    <>
      {/* Micro-acción: la billetera se mece un poco. */}
      <div style={{ position: "absolute", inset: 0, transformOrigin: `${BOCA_BILLETERA_LOCAL.x}px ${BILLETERA_LOCAL.y + BILLETERA_LOCAL.alto}px`, transform: `rotate(${4 * latido(frame, d.micro) * Math.sin((frame / 4) * Math.PI)}deg)` }}>
        <Billetera inflado={Math.max(0.2, Math.min(1.1, inflado))} rect={BILLETERA_LOCAL} />
      </div>
      {/* Monedas grandes que saltan de la billetera y caen */}
      {salidas.map((c, i) => {
        if (frame < c || frame > c + 50) return null;
        const t = (frame - c) / fps;
        return (
          <Moneda
            key={i}
            x={BOCA_BILLETERA_LOCAL.x + ((i % 3) - 1) * 140 + 160 * t}
            y={BOCA_BILLETERA_LOCAL.y - 900 * t + 1500 * t * t}
            tamano={TAM_MONEDA}
            rotacion={t * 320}
            opacidad={1 - rampa(frame, c + 38, 12)}
          />
        );
      })}
      {/* "Deja de irse": un candado dorado cierra la billetera */}
      {candado > 0 && (
        <ImagenFija nombre="candado" ancho={220} alto={220} estilo={{ position: "absolute", left: BOCA_BILLETERA_LOCAL.x - 110, top: BILLETERA_LOCAL.y + 40, transform: `scale(${candado})` }} />
      )}
      {/* "Se llena": lluvia de monedas grandes desde arriba */}
      {llena !== undefined &&
        Array.from({ length: 5 }, (_, i) => {
          const inicio = llena + i * 4;
          if (frame < inicio || frame > inicio + 26) return null;
          const t = rampa(frame, inicio, 20);
          const desdeX = BOCA_BILLETERA_LOCAL.x + (i - 2) * 150;
          const desdeY = -300;
          return <Moneda key={`v${i}`} x={desdeX + (BOCA_BILLETERA_LOCAL.x - desdeX) * t} y={desdeY + (BOCA_BILLETERA_LOCAL.y - desdeY) * t} tamano={200} rotacion={frame * 9 + i * 40} opacidad={1 - rampa(frame, inicio + 20, 6)} />;
        })}
    </>
  );
}

// ---------- Multitud ----------
export function IslaMultitud({ frame, d, recursos }: PropsEscena) {
  const inicioBarrido = primero(d.foco_barre) ?? primero(d.todos_tenues);
  const tenues = primero(d.todos_tenues);
  const iluminan = primero(d.se_iluminan);
  const miran = primero(d.miran_arriba);
  const barrido = inicioBarrido !== undefined && frame >= inicioBarrido ? ((frame - inicioBarrido) / 40) % 1 : -1;
  const ancho = ISLAS.multitud.ancho;
  const centroFoco = 150 + barrido * (ancho - 300);
  const todosTenue = rampa(frame, tenues, 10) * (1 - rampa(frame, iluminan, 8));
  const elegidos = rampa(frame, iluminan, 10);
  const anchoCono = 620 + 1500 * todosTenue;
  const intensidad = 0.34 * (1 - elegidos);
  return (
    <>
      {barrido >= 0 && intensidad > 0.01 && (
        <>
          {/* Cono (imagen fija 1000 x 1300): se mueve y se ensancha desde su
              contenedor. Polígono SVG dentro de la imagen,
              SVG, no clip-path CSS. */}
          <div style={{ position: "absolute", left: centroFoco - 500, top: -150, width: 1000, height: 1300, opacity: intensidad / 0.34, transform: `scaleX(${anchoCono / 1000})` }}>
            <ImagenFija nombre="cono" ancho={1000} alto={1300} />
          </div>
          <ImagenFija nombre="brillo-blanco" ancho={anchoCono} alto={300} estilo={{ position: "absolute", left: centroFoco - anchoCono / 2, top: 1030, opacity: intensidad / 0.34 }} />
        </>
      )}
      {PERSONAS_MULTITUD.map((p, i) => {
        const elegido = ELEGIDOS_MULTITUD.has(p.id);
        const bajoElFoco = barrido >= 0 && Math.abs(p.x - centroFoco) < 280 + 750 * todosTenue && (iluminan === undefined || frame < iluminan) ? 0.5 : 0;
        const luz = elegido ? Math.max(elegidos, todosTenue * 0.3, bajoElFoco) : Math.max(todosTenue * 0.3, bajoElFoco) * (1 - elegidos);
        const opacidad = elegido ? 1 : 1 - 0.5 * elegidos;
        // Micro-acción: la gente se balancea (cada uno con su fase).
        const balanceo = latido(frame, d.micro, 30) * Math.sin(frame / 3 + i) * 14;
        return (
          <div key={p.id} style={{ position: "absolute", left: 0, top: 0, transform: `translateY(${balanceo}px)` }}>
            <Persona brilloUrl={recursos.brilloLuz} x={p.x} pies={p.pies} escala={p.escala} luz={luz} mirarArriba={elegido ? rampa(frame, miran, 10) : 0} opacidad={opacidad} variante={i * 3 + p.fila} />
          </div>
        );
      })}
    </>
  );
}

// ---------- Reloj + cliente ----------
export function IslaRelojCliente({ frame, d, recursos }: PropsEscena) {
  const acelera = primero(d.reloj_acelera);
  const seVa = primero(d.cliente_se_va);
  const velocidad = acelera !== undefined && frame >= acelera ? 30 : 6;
  const angulo = frame * 6 + (acelera !== undefined && frame >= acelera ? (frame - acelera) * (velocidad - 6) : 0);
  // Primero se impacienta (~0,35 s, la cámara alcanza a llegar) y
  // después se va caminando.
  const arranca = seVa === undefined ? undefined : seVa + 10;
  const salida = rampa(frame, arranca, 36);
  const impaciente = seVa !== undefined && frame >= seVa && salida === 0 ? Math.abs(Math.sin((frame - seVa) / 2)) * 14 : 0;
  // Micro-acción: el cliente se mueve inquieto.
  const inquieto = latido(frame, d.micro, 24) * Math.abs(Math.sin(frame / 2.5)) * 18;
  const pasos = (arranca !== undefined ? Math.abs(Math.sin((frame - arranca) / 3)) * 30 * Math.min(1, salida * 4) + impaciente : 0) + inquieto;
  return (
    <>
      <Reloj cx={RELOJ_LOCAL.cx} cy={RELOJ_LOCAL.cy} tamano={RELOJ_LOCAL.tamano} angulo={angulo} aparicion={1} />
      <SombraPiso cx={CLIENTE_LOCAL.x + 900 * salida} y={CLIENTE_LOCAL.pies} ancho={140 * CLIENTE_LOCAL.escala * 1.1} />
      <div style={{ position: "absolute", left: 0, top: 0, transform: `translate(${900 * salida}px, ${-pasos}px)` }}>
        <Persona brilloUrl={recursos.brilloLuz} x={CLIENTE_LOCAL.x} pies={CLIENTE_LOCAL.pies} escala={CLIENTE_LOCAL.escala} luz={0.9} variante={3} conCelular opacidad={1 - rampa(frame, arranca === undefined ? undefined : arranca + 28, 10)} />
      </div>
    </>
  );
}

// ---------- Gráfica ----------
export function IslaGrafica({ frame, d, paleta }: PropsEscena) {
  return <Grafica avance={rampa(frame, primero(d.sube), 26)} color={paleta.luz} rect={GRAFICA_LOCAL} />;
}

// ---------- Cartel de opciones (Historia narrada) ----------
// La pregunta final: A y B con su letra, la miniatura animada de la escena
// que ilustró cada una y la invitación a comentar. Es el único texto
// grande del reel ilustrado (lo pone el código, no la IA). Nunca quieto:
// mientras la voz no nombra una opción, el foco va de A a B y vuelve
// (cada ~1,2 s) y la miniatura de la que tiene el foco se anima.
export const CUADROS_ALTERNAR = 36;
export function focoDelCartel(frame: number, aparece: number, resaltaA?: number, resaltaB?: number): { a: number; b: number } {
  const t = (c: number | undefined, dur = 8) => rampa(frame, c, dur);
  // La voz nombra A y luego B: ese resaltado manda ~1 s.
  const nombrada = [resaltaA !== undefined && frame >= resaltaA && frame < resaltaA + 30 ? "a" : null, resaltaB !== undefined && frame >= resaltaB && frame < resaltaB + 30 ? "b" : null].filter(Boolean).pop();
  if (nombrada === "a") return { a: t(resaltaA), b: 0 };
  if (nombrada === "b") return { a: 0, b: t(resaltaB) };
  // Si no: alterna con un fundido suave entre una y otra. Tras un
  // resaltado, arranca por la OTRA opción (nunca dos tramos seguidos iguales).
  let desde = aparece;
  let primera: "a" | "b" = "a";
  if (resaltaB !== undefined && frame >= resaltaB + 30) [desde, primera] = [resaltaB + 30, "a"];
  else if (resaltaA !== undefined && frame >= resaltaA + 30) [desde, primera] = [resaltaA + 30, "b"];
  const k = (frame - desde) / CUADROS_ALTERNAR;
  const fase = Math.floor(k);
  const suave = Math.min(1, (k - fase) / 0.25);
  const letra = (fase % 2 === 0) === (primera === "a") ? "a" : "b";
  return letra === "a" ? { a: suave, b: 0 } : { a: 0, b: suave };
}

function Miniatura({ icono, color, t, activa }: { icono?: IconoOpcion; color: string; t: number; activa: boolean }) {
  if (!icono) return null;
  const caja = { position: "relative" as const, width: 130, height: 130, flexShrink: 0, borderRadius: 30, background: "#FFFFFF", overflow: "hidden" as const };
  if (icono === "likes") {
    return (
      <div style={caja}>
        <ImagenFija nombre="corazon-grande" ancho={86} alto={86} estilo={{ position: "absolute", left: 22, top: 26, transform: `scale(${1 + (activa ? 0.12 * Math.abs(Math.sin(t / 5)) : 0)})` }} />
        {activa &&
          [0, 1, 2].map((i) => {
            const q = ((t + i * 12) % 36) / 36;
            return <ImagenFija key={i} nombre="corazon-grande" ancho={34} alto={34} estilo={{ position: "absolute", left: 20 + i * 34, top: 100 - 90 * q, opacity: 1 - q }} />;
          })}
      </div>
    );
  }
  if (icono === "mensajes") {
    const n = activa ? 1 + (Math.floor(t / 12) % 3) : 3;
    return (
      <div style={{ ...caja, display: "flex", flexDirection: "column", justifyContent: "center", gap: 10, padding: "0 16px" }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ alignSelf: i === 1 ? "flex-end" : "flex-start", width: i === 1 ? 60 : 80, height: 26, borderRadius: 13, background: i === 1 ? "#0F7A3C" : color, opacity: i < n ? 1 : 0.15 }} />
        ))}
      </div>
    );
  }
  // Monedas: una que sube y baja.
  return (
    <div style={caja}>
      <ImagenFija nombre="moneda" ancho={80} alto={80} estilo={{ position: "absolute", left: 25, top: 26 - (activa ? 18 * Math.abs(Math.sin(t / 6)) : 0) }} />
    </div>
  );
}

export function IslaOpciones(props: PropsEscena) {
  const { frame, fps, d, tema, opciones, pregunta, imagenesKit } = props;
  if (!opciones) return null;
  // Sin protagonista (planes viejos): el cartel de siempre, solo.
  if (!pregunta || !imagenesKit) return <CartelSolo {...props} />;
  const aparece = primero(d.aparece);
  const foco = aparece !== undefined && frame >= aparece ? focoDelCartel(frame, aparece, primero(d.resalta_a), primero(d.resalta_b)) : { a: 0, b: 0 };
  const entrada = aparece !== undefined && frame >= aparece ? spring({ frame: frame - aparece, fps, config: { damping: 13 } }) : 0;
  const comenta = primero(d.comenta);
  const burbuja = comenta !== undefined && frame >= comenta ? spring({ frame: frame - comenta, fps, config: { damping: 11 } }) : 0;
  const lateBurbuja = burbuja >= 1 ? 1 + 0.04 * Math.sin((frame - (comenta ?? 0)) / 6) : 1;
  const t = aparece !== undefined ? frame - aparece : 0;
  const colorB = tema.color_secundario === "#FFFFFF" ? tema.color_primario : oscurecerSiClaro(tema.color_secundario);
  const { ancho } = ISLAS.opciones;
  const { vista } = vistaDeLaPregunta(pregunta, ancho);
  // La protagonista mira la opción que tiene el foco (A a la izquierda, B a la derecha).
  const mira = foco.a > 0.2 ? -0.95 : foco.b > 0.2 ? 0.95 : 0;
  const tarjeta = (letra: "A" | "B", texto: string, color: string, enfoque: number, otra: number, icono: IconoOpcion | undefined, x: number) => (
    <div style={{ position: "absolute", left: x, top: TARJETAS.y, width: TARJETAS.ancho, height: TARJETAS.alto, borderRadius: 36, background: enfoque > 0 ? mezclar("#FFFFFF", color, 0.14 * enfoque) : "#FFFFFF", border: `${6 + 4 * enfoque}px solid ${enfoque > 0 ? color : "#E2DEEC"}`, display: "flex", flexDirection: "column", gap: 14, padding: 24, boxSizing: "border-box", opacity: (1 - 0.3 * otra) * Math.min(1, entrada * 1.4), transformOrigin: "50% 100%", transform: `scale(${(0.8 + 0.2 * entrada) * (1 + 0.05 * enfoque)})` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ width: 96, height: 96, borderRadius: "50%", background: color, color: colorTextoSobre(color), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 64, fontWeight: 900 }}>{letra}</div>
        <div style={{ transform: "scale(0.8)", transformOrigin: "100% 50%" }}>
          <Miniatura icono={icono} color={color} t={t} activa={enfoque > 0.5} />
        </div>
      </div>
      <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 1.12, color: "#1E1B2E" }}>{quitarGlifosFueraDeFuentes(texto)}</div>
    </div>
  );
  // Burbujas de pensamiento de la cabeza a la opción que mira.
  const cabeza = { x: ancho / 2, y: TOPE_CABEZA_PREGUNTA - 10 };
  const destino = foco.a > foco.b ? { x: TARJETAS.xA + TARJETAS.ancho / 2, y: TARJETAS.y + TARJETAS.alto + 14 } : { x: TARJETAS.xB + TARJETAS.ancho / 2, y: TARJETAS.y + TARJETAS.alto + 14 };
  const pensando = Math.max(foco.a, foco.b) * Math.min(1, entrada * 1.4) * (1 - burbuja);
  return (
    <>
      {/* El lugar de la protagonista, que continúa alrededor de la isla. */}
      <div style={{ position: "absolute", left: -MARGEN_PREGUNTA.x, top: -MARGEN_PREGUNTA.y, width: ancho + 2 * MARGEN_PREGUNTA.x, height: ISLAS.opciones.alto + 2 * MARGEN_PREGUNTA.y, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transformOrigin: "0 0", transform: `scale(${ESCALA_PREGUNTA}) translate(${-vista.x}px, ${-vista.y}px)` }}>
          <EscenaKit cu={pregunta} frame={frame} fps={fps} d={SIN_DISPAROS} imagenes={imagenesKit} vista={vista} mirada={(id) => (id === pregunta.personajes[0].per.id ? mira : undefined)} />
        </div>
      </div>
      {[0.3, 0.55, 0.8].map((k, i) => (
        <div key={i} style={{ position: "absolute", left: cabeza.x + (destino.x - cabeza.x) * k - (10 + i * 6), top: cabeza.y + (destino.y - cabeza.y) * k - (10 + i * 6), width: 20 + i * 12, height: 20 + i * 12, borderRadius: "50%", background: "#FFFFFF", border: "4px solid #E2DEEC", opacity: pensando }} />
      ))}
      {aparece !== undefined && frame >= aparece && (
        <>
          {tarjeta("A", opciones.a, tema.color_primario, foco.a, foco.b, opciones.iconoA, TARJETAS.xA)}
          {tarjeta("B", opciones.b, colorB, foco.b, foco.a, opciones.iconoB, TARJETAS.xB)}
        </>
      )}
      {/* Invitación a comentar. */}
      <div style={{ position: "absolute", left: 110, width: ancho - 220, top: TARJETAS.y + TARJETAS.alto + 30, height: 150, borderRadius: 75, background: tema.color_primario, color: colorTextoSobre(tema.color_primario), display: "flex", alignItems: "center", justifyContent: "center", gap: 24, fontSize: 54, fontWeight: 900, opacity: Math.min(1, burbuja * 1.5), transform: `scale(${(0.6 + 0.4 * burbuja) * lateBurbuja})` }}>
        <IconoBurbuja tamano={70} />
        <span>Comenta A o B</span>
      </div>
    </>
  );
}
// Las dos tarjetas, lado a lado arriba de la cabeza (debajo del subtítulo).
const TARJETAS = { y: 30, alto: 400, ancho: 410, xA: 25, xB: 465 } as const;
const SIN_DISPAROS = {};

// El cartel solo (sin protagonista): A y B y la invitación a comentar.
function CartelSolo({ frame, fps, d, tema, opciones }: PropsEscena) {
  if (!opciones) return null;
  const aparece = primero(d.aparece);
  if (aparece === undefined || frame < aparece) return null;
  const entrada = spring({ frame: frame - aparece, fps, config: { damping: 13 } });
  const foco = focoDelCartel(frame, aparece, primero(d.resalta_a), primero(d.resalta_b));
  const comenta = primero(d.comenta);
  const burbuja = comenta !== undefined && frame >= comenta ? spring({ frame: frame - comenta, fps, config: { damping: 11 } }) : 0;
  // La invitación a comentar late suave mientras está en pantalla.
  const lateBurbuja = burbuja >= 1 ? 1 + 0.04 * Math.sin((frame - (comenta ?? 0)) / 6) : 1;
  const late = 1 + 0.02 * latido(frame, d.micro);
  const { x, y, ancho, alto } = CARTEL_LOCAL;
  const t = frame - aparece;
  const colorB = tema.color_secundario === "#FFFFFF" ? tema.color_primario : oscurecerSiClaro(tema.color_secundario);
  const fila = (letra: "A" | "B", texto: string, color: string, enfoque: number, otra: number, icono: IconoOpcion | undefined, top: number) => (
    <div style={{ position: "absolute", left: 40, right: 40, top, height: 330, borderRadius: 40, background: enfoque > 0 ? mezclar("#F3F1F8", color, 0.18 * enfoque) : "#F3F1F8", border: `${6 + 4 * enfoque}px solid ${enfoque > 0 ? color : "#E2DEEC"}`, display: "flex", alignItems: "center", gap: 26, padding: "0 30px", opacity: 1 - 0.4 * otra, transform: `scale(${1 + 0.05 * enfoque})` }}>
      <div style={{ width: 130, height: 130, flexShrink: 0, borderRadius: "50%", background: color, color: colorTextoSobre(color), display: "flex", alignItems: "center", justifyContent: "center", fontSize: 84, fontWeight: 900 }}>{letra}</div>
      <div style={{ flex: 1, fontSize: 56, fontWeight: 800, lineHeight: 1.12, color: "#1E1B2E" }}>{quitarGlifosFueraDeFuentes(texto)}</div>
      <Miniatura icono={icono} color={color} t={t} activa={enfoque > 0.5} />
    </div>
  );
  return (
    <div style={{ position: "absolute", inset: 0, opacity: Math.min(1, entrada * 1.4), transformOrigin: "50% 50%", transform: `scale(${(0.85 + 0.15 * entrada) * late})` }}>
      {/* Sombra (sin box-shadow: el render del navegador no la dibuja). */}
      <div style={{ position: "absolute", left: x + 14, top: y + 26, width: ancho, height: alto, borderRadius: 64, background: "rgba(20,16,40,0.22)" }} />
      <div style={{ position: "absolute", left: x, top: y, width: ancho, height: alto, borderRadius: 64, background: "#FFFFFF" }}>
        {fila("A", opciones.a, tema.color_primario, foco.a, foco.b, opciones.iconoA, 90)}
        {fila("B", opciones.b, colorB, foco.b, foco.a, opciones.iconoB, 470)}
        {/* Invitación a comentar. */}
        <div style={{ position: "absolute", left: 90, right: 90, top: 880, height: 190, borderRadius: 95, background: tema.color_primario, color: colorTextoSobre(tema.color_primario), display: "flex", alignItems: "center", justifyContent: "center", gap: 28, fontSize: 64, fontWeight: 900, opacity: Math.min(1, burbuja * 1.5), transform: `scale(${(0.6 + 0.4 * burbuja) * lateBurbuja})` }}>
          <IconoBurbuja tamano={84} />
          <span>Comenta A o B</span>
        </div>
      </div>
    </div>
  );
}
function mezclar(a: string, b: string, k: number): string {
  const n = (h: string) => parseInt(h.slice(1), 16);
  const [x, y] = [n(a), n(b)];
  const c = (s: number) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, "0")}`;
}
// Un secundario muy claro (casi blanco) no se ve sobre el cartel blanco.
function oscurecerSiClaro(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const luz = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return luz > 0.6 ? mezclar(hex, "#1E1B2E", 0.45) : hex;
}

