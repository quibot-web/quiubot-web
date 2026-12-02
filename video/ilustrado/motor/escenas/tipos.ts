import type { TemaGuion } from "../../../tema";
import type { DisparosEscena, EscenarioPlan } from "../plan";
import type { OpcionesCartel } from "../catalogo";
import type { RecursosGenerados } from "../../imagenesGeneradas";
import type { ComposicionUbicada } from "../../kit/composicion";
import type { ImagenesKit } from "../../kit/piezas";

export type PaletaIlustrada = { fondo: string; fondoProfundo: string; luz: string };

// Lo que el reel muestra de la tienda. Fase 1: valores fijos del
// prototipo; fase 3 los llena con los datos reales de la marca (nunca
// inventados: sin contadores, sin promesas que la marca no ofrece).
export type MarcaIlustrada = {
  nombreTienda: string; // nombre de la cuenta en el anuncio y el perfil
  colorMarca: string;
  colorSecundario: string;
  inicial: string;
  // "Mi kit": el logo de la marca (local, ya precargado) en el perfil y la
  // publicación; sin logo, la inicial.
  logoUrl?: string | null;
  descripcionPerfil: string | null;
  chat: { cliente: string[]; respuesta: string };
};

export type PropsEscena = {
  frame: number;
  fps: number;
  d: DisparosEscena;
  paleta: PaletaIlustrada;
  tema: TemaGuion;
  marca: MarcaIlustrada;
  fotoUrl: string;
  // Foto apagada/clara y halo de luz horneados al precargar.
  recursos: RecursosGenerados;
  // Solo pantallas del celular: cuadro en que esta pantalla se vuelve visible.
  desdePantalla?: number;
  // Historia narrada: los textos del cartel de opciones.
  opciones?: OpcionesCartel;
  // Lo que se sabe por la narración (rubro, mensajes) y sus fotos ilustradas.
  escenario?: EscenarioPlan;
  fotoPrendas?: string;
  // Cartel de opciones: la protagonista pensando en su lugar, y las piezas del kit.
  pregunta?: ComposicionUbicada;
  imagenesKit?: ImagenesKit;
};
