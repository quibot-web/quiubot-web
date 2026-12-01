// El mundo del reel ilustrado en un cuadro dado (sin hooks de Remotion
// para el cuadro: lo recibe por props, así se puede probar con
// renderToStaticMarkup). Dibuja solo lo que la cámara ve (rendimiento).
import type { ComponentType } from "react";
import { Celular, Fondo, Moneda, SombraPiso } from "../Objetos";
import { rampa } from "./animacion";
import { CATALOGO, PANTALLA, type IdEscena, type IdIsla } from "./catalogo";
import { ALTO_PANTALLA, ANCHO_PANTALLA, seTocan, vistaDelMundo } from "./geometria";
import { disparosDeEscena } from "./plan";
import { PISO_Y } from "./recorrido";
import { camaraDelCuadro, nocheDelCuadro, type ReelPreparado } from "./preparar";
import { LienzoNoche } from "../kit/CapaNoche";
import { IslaBilletera, IslaGrafica, IslaMultitud, IslaOpciones, IslaRelojCliente, TAM_MONEDA } from "./escenas/Islas";
import { PantallaChat, PantallaFeed, PantallaPerfil, PantallaPublicacion } from "./escenas/Pantallas";
import type { MarcaIlustrada, PaletaIlustrada, PropsEscena } from "./escenas/tipos";
import type { TemaGuion } from "../../tema";
import { recursosSinGenerar, type RecursosGenerados } from "../imagenesGeneradas";
import { ENTORNO, EscenaKit, PuertaEnPantalla } from "../kit/EscenaKit";
import type { ImagenesKit } from "../kit/piezas";
import { CLAVE_FOTO } from "../kit/fotosEscenario";
import { MARGEN_PREGUNTA } from "../kit/pregunta";

const ISLAS_DEL_MUNDO: Partial<Record<IdIsla, ComponentType<PropsEscena>>> = {
  billetera: IslaBilletera,
  multitud: IslaMultitud,
  reloj_cliente: IslaRelojCliente,
  grafica: IslaGrafica,
  opciones: IslaOpciones,
};
const PANTALLAS: Partial<Record<IdEscena, ComponentType<PropsEscena>>> = {
  feed: PantallaFeed,
  chat: PantallaChat,
  perfil: PantallaPerfil,
  publicacion: PantallaPublicacion,
};
// Margen chico para decidir si una isla se ve; lo que se sale de su
// rectángulo lo declara cada isla (el cliente que se va camina 900 a la
// derecha; las monedas de la billetera saltan y caen por fuera).
const MARGEN_CULLING = 60;
const SE_SALE: Partial<Record<IdIsla, { izquierda: number; derecha: number; arriba: number; abajo: number }>> = {
  reloj_cliente: { izquierda: 0, derecha: 1000, arriba: 0, abajo: 0 },
  billetera: { izquierda: 200, derecha: 400, arriba: 600, abajo: 900 },
  multitud: { izquierda: 0, derecha: 0, arriba: 200, abajo: 0 },
  opciones: { izquierda: MARGEN_PREGUNTA.x, derecha: MARGEN_PREGUNTA.x, arriba: MARGEN_PREGUNTA.y, abajo: MARGEN_PREGUNTA.y },
};
// Composiciones del kit: el lugar continúa más allá de la isla (ENTORNO).
const SE_SALE_KIT = { izquierda: ENTORNO.izquierda, derecha: ENTORNO.derecha, arriba: ENTORNO.arriba, abajo: ENTORNO.abajo };
function rectVisible(id: string, r: { x: number; y: number; ancho: number; alto: number }, esKit = false) {
  const e = esKit ? SE_SALE_KIT : SE_SALE[id as IdIsla];
  if (!e) return r;
  return { x: r.x - e.izquierda, y: r.y - e.arriba, ancho: r.ancho + e.izquierda + e.derecha, alto: r.alto + e.arriba + e.abajo };
}
const FUNDIDO_PANTALLA = 8;

// Lo que se ve en un cuadro (con lo que cada isla deja ver alrededor).
export function islasVisiblesEn(reel: ReelPreparado, frame: number): string[] {
  const vista = vistaDelMundo(camaraDelCuadro(reel, frame));
  return Object.keys(reel.recorrido).filter((id) => seTocan(rectVisible(id, reel.recorrido[id], !!reel.registro.composicion(id)), vista, MARGEN_CULLING));
}
// Una isla se monta PREMONTAJE cuadros antes de verse (staging 1 dic 2026,
// pieza 14242121: montada recién en el cuadro del corte, el render del
// navegador capturó antes de que cargaran sus imágenes y quedó la cara de
// la clienta flotando, sin cuerpo, sin horno ni repisas).
export const PREMONTAJE = 20;
const MONTADAS = new WeakMap<ReelPreparado, string[][]>();
export function islasMontadasPorCuadro(reel: ReelPreparado): string[][] {
  const hecho = MONTADAS.get(reel);
  if (hecho) return hecho;
  const r = calcularMontadas(reel);
  MONTADAS.set(reel, r);
  return r;
}
function calcularMontadas(reel: ReelPreparado): string[][] {
  const total = reel.linea.duracionCuadros;
  const visibles = Array.from({ length: total }, (_, f) => islasVisiblesEn(reel, f));
  return visibles.map((_, f) => {
    const s = new Set<string>();
    for (let g = f; g < Math.min(total, f + PREMONTAJE + 1); g++) for (const id of visibles[g]) s.add(id);
    return [...s];
  });
}

export type PropsMundo = {
  frame: number;
  fps: number;
  reel: ReelPreparado;
  paleta: PaletaIlustrada;
  tema: TemaGuion;
  marca: MarcaIlustrada;
  fotoUrl: string;
  // Foto apagada/clara y halo horneados (ReelIlustrado los genera al precargar).
  recursos?: RecursosGenerados;
  // Piezas del kit (personajes, fondos, objetos) ya en PNG.
  imagenesKit?: ImagenesKit;
};

export function MundoIlustrado({ frame, fps, reel, paleta, tema, marca, fotoUrl, recursos = recursosSinGenerar(fotoUrl), imagenesKit = {} }: PropsMundo) {
  const cam = camaraDelCuadro(reel, frame);
  const objetivosKit = (escena: string) => reel.disparos.filter((x) => x.escena === escena && x.objetivo).map((x) => ({ accion: x.accion, cuadro: x.cuadro, objetivo: x.objetivo! }));
  const vista = vistaDelMundo(cam);
  const noche = nocheDelCuadro(reel, cam);
  const pisoEnPantalla = ALTO_PANTALLA / 2 + (PISO_Y - cam.y) * cam.zoom;
  const fotoPrendas = imagenesKit[CLAVE_FOTO.prendas]?.url;
  const props = (escena: string): PropsEscena => ({ frame, fps, d: disparosDeEscena(reel.disparos, escena), paleta, tema, marca, fotoUrl, recursos, opciones: reel.opciones, escenario: reel.escenario, fotoPrendas, pregunta: reel.pregunta, imagenesKit });

  // Islas montadas: las que se ven y las que se verán pronto (PREMONTAJE).
  const montadas = islasMontadasPorCuadro(reel);
  const islas = montadas[frame] ?? islasVisiblesEn(reel, frame);

  // Pantallas del celular: la actual y, durante el fundido, la anterior.
  const iActual = reel.pantallas.reduce((acc, p, i) => (frame >= p.cuadro ? i : acc), 0);
  const actual = reel.pantallas[iActual];
  // La primera pantalla está completa desde el cuadro 0 (sin fundido de entrada).
  const mezcla = actual && iActual > 0 ? rampa(frame, actual.cuadro, FUNDIDO_PANTALLA) : 1;
  const anterior = iActual > 0 && mezcla < 1 ? reel.pantallas[iActual - 1] : null;

  return (
    <>
      <Fondo camX={cam.x} horizonte={pisoEnPantalla - 240 * cam.zoom} fondo={paleta.fondo} profundo={paleta.fondoProfundo} luz={paleta.luz} brilloUrl={recursos.brilloLuz} />
      <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO_PANTALLA, height: ALTO_PANTALLA, transformOrigin: "0 0", transform: `translate(${540 - cam.x * cam.zoom}px, ${960 - cam.y * cam.zoom}px) scale(${cam.zoom})` }}>
        {islas.map((id) => {
          const r = reel.recorrido[id]!;
          if (id === "celular") {
            return (
              <div key={id} style={{ position: "absolute", left: r.x, top: r.y, width: r.ancho, height: r.alto }}>
                <SombraPiso cx={r.ancho / 2} y={r.alto + 10} ancho={r.ancho * 1.25} />
                <Celular>
                  {anterior && <CapaPantalla Componente={PANTALLAS[anterior.pantalla]} props={{ ...props(anterior.pantalla), desdePantalla: anterior.cuadro }} opacidad={1} />}
                  {actual && <CapaPantalla Componente={PANTALLAS[actual.pantalla]} props={{ ...props(actual.pantalla), desdePantalla: actual.cuadro }} opacidad={mezcla} />}
                  {/* Puerta al lugar del kit: el feed se transforma en la cartelera (y al revés al volver). */}
                  {(reel.puertas ?? []).map((pu) => {
                    const cu = reel.registro.composicion(pu.kit);
                    if (!cu) return null;
                    const opacidad = pu.desde === "celular" ? rampa(frame, pu.cuadro - 16, 12) * (frame < pu.cuadro ? 1 : 0) : frame >= pu.cuadro ? 1 - rampa(frame, pu.cuadro + 4, 12) : 0;
                    const isla = reel.recorrido[pu.kit]!;
                    return (
                      <PuertaEnPantalla
                        key={pu.cuadro}
                        cu={cu}
                        frame={frame}
                        fps={fps}
                        d={disparosDeEscena(reel.disparos, pu.kit)}
                        imagenes={imagenesKit}
                        objetivos={objetivosKit(pu.kit)}
                        ancho={PANTALLA.ancho}
                        alto={PANTALLA.alto}
                        opacidad={opacidad}
                        centro={{ x: pu.enLugar.x - isla.x, y: pu.enLugar.y - isla.y }}
                        escala={pu.enLugar.zoom / pu.zoomPantalla}
                      />
                    );
                  })}
                </Celular>
              </div>
            );
          }
          const cu = reel.registro.composicion(id);
          if (cu) {
            return (
              <div key={id} style={{ position: "absolute", left: r.x, top: r.y, width: r.ancho, height: r.alto }}>
                <EscenaKit
                  cu={cu}
                  frame={frame}
                  fps={fps}
                  d={disparosDeEscena(reel.disparos, id)}
                  imagenes={imagenesKit}
                  objetivos={objetivosKit(id)}
                  vista={{ x: vista.x - r.x, y: vista.y - r.y, ancho: vista.ancho, alto: vista.alto }}
                  sinNoche
                />
              </div>
            );
          }
          const Isla = ISLAS_DEL_MUNDO[id as IdIsla];
          const escena = (Object.keys(CATALOGO) as IdEscena[]).find((e) => CATALOGO[e].isla === id)!;
          return Isla ? (
            <div key={id} style={{ position: "absolute", left: r.x, top: r.y, width: r.ancho, height: r.alto }}>
              <Isla {...props(escena)} />
            </div>
          ) : null;
        })}
        {reel.viajes.map((v, i) => {
          if (frame < v.cuadro || frame > v.cuadro + v.duracion + 4) return null;
          const t = rampa(frame, v.cuadro, v.duracion);
          return (
            <Moneda
              key={i}
              x={v.desde.x + (v.hacia.x - v.desde.x) * t}
              y={v.desde.y + (v.hacia.y - v.desde.y) * t - Math.sin(t * Math.PI) * 300}
              tamano={TAM_MONEDA}
              rotacion={frame * 8}
              opacidad={1 - rampa(frame, v.cuadro + v.duracion, 4)}
            />
          );
        })}
      </div>
      {/* La noche, en coordenadas de pantalla: cubre siempre el cuadro completo (nocheEnPantalla.ts). */}
      <LienzoNoche x={0} y={0} ancho={ANCHO_PANTALLA} alto={ALTO_PANTALLA} nivel={noche.nivel} luces={noche.luces} />
    </>
  );
}

function CapaPantalla({ Componente, props, opacidad }: { Componente: ComponentType<PropsEscena> | undefined; props: PropsEscena; opacidad: number }) {
  if (!Componente) return null;
  return (
    <div style={{ position: "absolute", inset: 0, opacity: opacidad, background: "#fff" }}>
      <Componente {...props} />
    </div>
  );
}
