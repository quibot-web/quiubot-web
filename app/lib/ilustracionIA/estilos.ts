// Estilos predefinidos de las ilustraciones por escena (la "carpeta de
// estilo" de cada marca). Descripciones genéricas por técnica, color y luz:
// nunca nombres de estudios, artistas ni obras.
export const IDS_ESTILO = ["plano", "acuarela", "3d_suave", "comic", "foto_calida"] as const;
export type IdEstilo = (typeof IDS_ESTILO)[number];

// Cada escena es UNA imagen (fondo + personajes juntos): medido el 30 nov,
// cuesta $0,047 contra $0,082 en capas separadas y se ve más natural.
export type Estilo = {
  id: IdEstilo;
  nombre: string;
  descripcion: string; // lo que ve el usuario al elegir
  prompt: string; // bloque fijo que va en TODAS las imágenes de la marca
};

const COMUN =
  "Vertical 2:3 illustration for a short social video. No text, no letters, no numbers, no logos, no watermarks, no signs with writing, no UI. Clean composition with a clear subject and readable silhouettes. Warm, friendly mood. Latin American everyday setting.";

export const ESTILOS: Record<IdEstilo, Estilo> = {
  plano: {
    id: "plano",
    nombre: "Plano",
    descripcion: "Ilustración plana, colores sólidos y formas simples.",
    prompt: `${COMUN} Style: flat vector illustration, solid color fills, simple geometric shapes, subtle soft shadows, no outlines or very thin outlines, limited harmonious palette, smooth gradients only in the sky or walls.`,
  },
  acuarela: {
    id: "acuarela",
    nombre: "Acuarela",
    descripcion: "Pinceladas suaves de acuarela sobre papel.",
    prompt: `${COMUN} Style: soft watercolor painting on textured paper, gentle color bleeds, loose brush edges, light pencil underdrawing, airy pastel palette with a few saturated accents.`,
  },
  "3d_suave": {
    id: "3d_suave",
    nombre: "3D suave",
    descripcion: "Figuras 3D redondeadas, como de juguete, con luz suave.",
    prompt: `${COMUN} Style: soft 3D render, rounded toy-like shapes, matte clay-like materials, soft studio lighting with gentle ambient occlusion, pastel and warm colors, shallow depth of field.`,
  },
  comic: {
    id: "comic",
    nombre: "Cómic",
    descripcion: "Trazo de tinta, color plano y sombras marcadas.",
    prompt: `${COMUN} Style: modern comic illustration, confident ink outlines, flat cel-shaded colors, bold shadows, slight halftone texture, expressive faces, dynamic but readable poses.`,
  },
  foto_calida: {
    id: "foto_calida",
    nombre: "Foto cálida",
    descripcion: "Fotografía realista con luz cálida y natural.",
    prompt: `${COMUN} Style: realistic lifestyle photograph, natural warm light, shallow depth of field, authentic candid moment, real small business environment, no stock-photo look.`,
  },
};

export const ESTILO_POR_DEFECTO: IdEstilo = "plano";

export function esIdEstilo(x: unknown): x is IdEstilo {
  return typeof x === "string" && (IDS_ESTILO as readonly string[]).includes(x);
}
