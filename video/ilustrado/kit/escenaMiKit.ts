// La escena de la vista previa de "Mi kit" (pura: la usan la vista previa
// y las pruebas): el lugar principal de la marca con quien atiende y una
// clienta con la bolsa.
import { ComposicionKitSchema, type ComposicionKit } from "./catalogoKit";
import type { VestidoMarca } from "./vestidoMarca";

// El lugar principal con lo propio de cada negocio.
export function composicionPreviewKit(v: VestidoMarca): ComposicionKit {
  const joyeria = v.lugar === "joyeria";
  const mueble = joyeria ? { id: "vitrina", tipo: "vitrina_joyas", lugar: "piso_centro_derecha", plano: "frente" } : { id: "vitrina", tipo: "mostrador", lugar: "piso_centro_derecha", plano: "frente" };
  // Quien atiende va detrás del mueble: encima, nada que le tape la cara o el uniforme.
  const encima = joyeria ? [] : [{ id: "caja", tipo: "caja", sobre: "vitrina" }];
  return ComposicionKitSchema.parse({
    id: "k_mi_kit",
    fondo: v.lugar,
    personajes: [
      { id: "atiende", tipo: "vendedora", posicion: "centro_derecha", plano: "fondo", mira: "izquierda", mira_a: "clienta", ropa: "blanco", ropa2: "gris", piel: "triguena", pelo: "castano", peinado: "mono", accesorio: "ninguno" },
      { id: "clienta", tipo: "cliente", posicion: "centro_izquierda", plano: "frente", mira: "derecha", mira_a: "atiende", ropa: "rosado", ropa2: "azul", piel: "media", pelo: "negro", peinado: "largo", accesorio: "ninguno" },
    ],
    objetos: [mueble, ...encima, { id: "bolsa", tipo: "bolsa", en_mano_de: "clienta" }],
  });
}
