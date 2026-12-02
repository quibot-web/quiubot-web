// Kit de escenas del reel ilustrado (etapa visuales-v2, tanda 1, 23 nov
// 2026). Listas CERRADAS: la IA solo compone con estos valores en JSON
// (composiciones del plan), nunca escribe código ni SVG. El kit crece por
// tandas: cada tanda suma valores acá y se aprueba con un video de muestra
// antes de que la IA pueda usarla.
//
// Puro: lo usan el dibujo, el motor, el validador y el control de calidad.
import { z } from "zod";

// ---------- Personajes ----------
// Tanda 2 (24 nov 2026): personajes de negocio y de familia.
// Tanda 4 (30 nov 2026): "influencer" (creadora de contenido, estilo propio).
export const TIPOS_PERSONAJE = ["profesora", "nino", "nina", "vendedor", "vendedora", "cliente", "emprendedor", "emprendedora", "mama", "papa", "abuela", "abuelo", "influencer"] as const;
export type TipoPersonaje = (typeof TIPOS_PERSONAJE)[number];
export const NOMBRE_PERSONAJE: Record<TipoPersonaje, string> = {
  profesora: "una profesora",
  nino: "un niño",
  nina: "una niña",
  vendedor: "un vendedor",
  vendedora: "una vendedora",
  cliente: "un cliente",
  emprendedor: "un emprendedor (dueño de su negocio)",
  emprendedora: "una emprendedora (dueña de su negocio)",
  mama: "una mamá",
  papa: "un papá",
  abuela: "una abuela",
  abuelo: "un abuelo",
  influencer: "una influencer (creadora de contenido: chaqueta corta, aretes grandes; graba con el celular o frente al aro de luz)",
};
export const esAdulto = (t: TipoPersonaje) => t !== "nino" && t !== "nina";
export const esMayor = (t: TipoPersonaje) => t === "abuela" || t === "abuelo";
// Cómo se viste cada uno (el dibujo del cuerpo).
export const ROPA_DE_TIPO: Record<TipoPersonaje, "falda" | "pantalon" | "vestido" | "pantaloneta"> = {
  profesora: "falda",
  mama: "falda",
  abuela: "falda",
  vendedor: "pantalon",
  vendedora: "falda",
  cliente: "pantalon",
  emprendedor: "pantalon",
  emprendedora: "pantalon",
  papa: "pantalon",
  abuelo: "pantalon",
  nina: "vestido",
  nino: "pantaloneta",
  influencer: "pantalon",
};

// "parado" es la pose base (sin acción). "ofrecer" (tender algo con la
// mano) no estaba en la lista de la tanda 1: la pide el prototipo (el
// niño que le trae dulces a la profesora).
// "apoyar_cabeza" (aburrido: la cabeza apoyada en la mano) e "inclinarse"
// (atento: el cuerpo hacia lo que pasa) son estados, no gestos: se quedan.
// Tanda 2: "saludar" (la mano en alto, moviéndose), "comer" (lo que tiene en
// la mano, a la boca y de vuelta) y "mirar_celular" (estado: mira el celular).
// Tanda 3 (30 nov 2026): "pensar" (la mano en el mentón, la otra cruzada):
// la protagonista frente a la pregunta final, mirando una opción y la otra.
export const POSES = ["parado", "senalar", "celebrar", "aplaudir", "ofrecer", "levantar_mano", "apoyar_cabeza", "inclinarse", "saludar", "comer", "mirar_celular", "acomodar", "pensar"] as const;
export type Pose = (typeof POSES)[number];
// "normal" es la expresión base.
export const EXPRESIONES = ["normal", "feliz", "triste", "sorprendido", "aburrido", "atento"] as const;
export type Expresion = (typeof EXPRESIONES)[number];

export const PIELES = { clara: "#F5D0B5", triguena: "#E2AF86", media: "#C98E62", morena: "#9A6440", oscura: "#6B4128" } as const;
export const PELOS = { negro: "#2A2220", castano: "#5B3A26", castano_claro: "#8A5A36", rubio: "#D9A949", pelirrojo: "#B5532A", canoso: "#B9B4AE" } as const;
export const PEINADOS = ["corto", "largo", "colitas", "mono", "rizado"] as const;
export const COLORES_ROPA = {
  azul: "#3F6FD8",
  rojo: "#D9473F",
  verde: "#3FA66B",
  amarillo: "#F2C230",
  morado: "#7A55C7",
  naranja: "#EE8A35",
  rosado: "#E86A9A",
  turquesa: "#2FB3B0",
  gris: "#7C8494",
  blanco: "#F2F0EA",
} as const;
// "delantal" (tanda 3): de pastelera o cocinero, solo adultos.
export const ACCESORIOS = ["ninguno", "gafas", "bigote", "delantal"] as const;
export type Piel = keyof typeof PIELES;
export type ColorPelo = keyof typeof PELOS;
export type Peinado = (typeof PEINADOS)[number];
export type ColorRopa = keyof typeof COLORES_ROPA;
export type Accesorio = (typeof ACCESORIOS)[number];

// ---------- Lugares ----------
// Tanda 3 (30 nov 2026): pastelería y tienda de belleza.
// Paquete joyería (2 dic 2026): la joyería por dentro (lugar principal de las
// marcas de joyas).
export const FONDOS = ["salon", "tienda", "cocina", "calle", "tienda_ropa", "pasteleria", "tienda_belleza", "estudio", "joyeria"] as const;
export type Fondo = (typeof FONDOS)[number];
export const NOMBRE_FONDO: Record<Fondo, string> = {
  salon: "un salón de clases",
  tienda: "una tienda de barrio por dentro (estantes con productos, puerta de vidrio)",
  cocina: "una cocina de casa (mesón, estufa, nevera, ventana)",
  calle: "una calle con locales (fachadas con toldos y la puerta de una tienda) y un andén",
  tienda_ropa: "una tienda de ropa por dentro (ropa colgada en barras, maniquí, espejo, probador, puerta de vidrio)",
  pasteleria: "una pastelería por dentro (repisas con tortas y postres, horno, lámparas colgantes, puerta de vidrio)",
  tienda_belleza: "una tienda de belleza y cosméticos por dentro (estantería de cremas y frascos, tocador con espejo y luces, puerta de vidrio)",
  estudio: "un estudio de grabación (pared lisa con luz suave, fondo de papel, luces en sus pies, un aro de luz y un trípode)",
  joyeria: "una joyería por dentro (vitrinas de pared iluminadas con joyas, espejo ovalado, lámparas doradas, letrero de la marca, puerta de vidrio)",
};
// Luz del lugar: de día (por defecto) o de noche (ventanas oscuras, lámparas
// encendidas, luz cálida y sombras suaves). La pide la narración: "noche",
// "madrugada", "tarde-noche".
export const LUCES = ["dia", "noche"] as const;
export type Luz = (typeof LUCES)[number];
// Colores de pared que rotan entre reels (variedad, mismo estilo).
export const PAREDES = { crema: "#EFE3CC", menta: "#D4E8DA", celeste: "#D6E4F0", durazno: "#F2D9C4" } as const;
export type Pared = keyof typeof PAREDES;
// Kit vestido con la marca: la pared del negocio va en el tinte de la marca
// (un hex) en vez de uno de los cuatro de la variedad.
export type ColorPared = Pared | `#${string}`;
export const hexPared = (p: ColorPared): string => (p.startsWith("#") ? p : PAREDES[p as Pared]);

// Dónde va cada cosa dentro del lugar (la IA elige la casilla, no píxeles).
export const POSICIONES = ["izquierda", "centro_izquierda", "centro", "centro_derecha", "derecha"] as const;
export type Posicion = (typeof POSICIONES)[number];
export const LUGARES_PARED = ["pared_izquierda", "pared_centro", "pared_derecha"] as const;
export const LUGARES_PISO = ["piso_izquierda", "piso_centro_izquierda", "piso_centro", "piso_centro_derecha", "piso_derecha"] as const;
export type LugarObjeto = (typeof LUGARES_PARED)[number] | (typeof LUGARES_PISO)[number];

// ---------- Objetos ----------
export const TIPOS_OBJETO = [
  "cartelera", "dibujo", "dulces", "pupitre", "torta", "helado", "caja", "bolsa", "celular", "moto", "carro", "mostrador", "vitrina", "mesa", "perchero", "mesa_ropa",
  // Tanda 3 (30 nov 2026): pastelería, belleza, influencer, dinero y caneca.
  "vitrina_postres", "horno", "postre", "crema", "labial", "tocador", "aro_de_luz", "tripode", "billetes", "monedas", "billetera", "caja_registradora", "caneca",
  // Tanda joyería (2 dic 2026).
  "anillo", "collar", "pulsera", "piedra_preciosa",
  // Paquete joyería (2 dic 2026). El certificado solo si la marca escribió
  // que lo entrega (lo revisa el validador del plan).
  "vitrina_joyas", "busto", "estuche", "estuche_vacio", "certificado",
] as const;
export type TipoObjeto = (typeof TIPOS_OBJETO)[number];
export const NOMBRE_OBJETO: Record<TipoObjeto, string> = {
  cartelera: "una cartelera de corcho llena de dibujos con un solo espacio vacío",
  dibujo: "un dibujo infantil",
  dulces: "una bolsa de dulces",
  pupitre: "un pupitre con su silla",
  torta: "una torta",
  helado: "un helado de cono",
  caja: "una caja de cartón (un producto o un pedido)",
  bolsa: "una bolsa de compras",
  celular: "un celular",
  moto: "una moto",
  carro: "un carro",
  mostrador: "un mostrador (el vendedor atiende detrás)",
  vitrina: "una vitrina de vidrio para exhibir",
  mesa: "una mesa con su silla",
  perchero: "un perchero con prendas colgadas (camisas, vestidos)",
  mesa_ropa: "una mesa con ropa doblada en pilas",
  vitrina_postres: "una vitrina de pastelería llena de tortas y postres",
  horno: "un horno de pastelería",
  postre: "un postre (un cupcake con crema)",
  crema: "un frasco de crema (cosmético)",
  labial: "un labial",
  tocador: "un tocador con espejo y bombillos alrededor",
  aro_de_luz: "un aro de luz para grabar videos",
  tripode: "un celular en un trípode, grabando",
  billetes: "un fajo de billetes (sin cifras)",
  monedas: "unas monedas sueltas",
  billetera: "una billetera abierta (vacía)",
  caja_registradora: "una caja registradora",
  caneca: "una caneca de basura",
  anillo: "un anillo de oro con una piedra",
  collar: "un collar de oro con un dije de esmeralda",
  pulsera: "una pulsera (manilla) de cuentas de colores",
  piedra_preciosa: "una piedra preciosa (esmeralda o diamante)",
  vitrina_joyas: "una vitrina mostrador de vidrio iluminada, con joyas sobre terciopelo (se atiende detrás)",
  busto: "un busto de terciopelo que luce un collar (va sobre la vitrina o el mostrador)",
  estuche: "un estuche de joya abierto con un anillo adentro (el empaque de la marca)",
  estuche_vacio: "un estuche de joya abierto y VACÍO (la joya no está: se perdió o se la llevaron)",
  certificado: "un certificado de garantía de la joya (papel con sello y cinta, sin texto)",
};
// Muebles: van en el piso; encima ("sobre") se pueden poner cosas, y en la
// mesa y el pupitre alguien se puede sentar.
export const MUEBLES = ["pupitre", "mostrador", "vitrina", "mesa", "vitrina_joyas"] as const satisfies readonly TipoObjeto[];
// Muebles con una superficie para poner cosas encima ("sobre").
export const CON_SUPERFICIE = ["mostrador", "vitrina", "mesa", "tocador", "vitrina_joyas"] as const satisfies readonly TipoObjeto[];
export const PARA_SENTARSE = ["pupitre", "mesa"] as const satisfies readonly TipoObjeto[];
// Lo que alguien puede tener en la mano o poner sobre un mueble.
export const DE_MANO = ["dibujo", "dulces", "torta", "helado", "caja", "bolsa", "celular", "postre", "crema", "labial", "billetes", "monedas", "billetera", "anillo", "collar", "pulsera", "piedra_preciosa", "estuche", "estuche_vacio", "certificado"] as const satisfies readonly TipoObjeto[];
// Van encima de un mueble, nunca en la mano (pesan o son fijos).
export const SOLO_SOBRE = ["caja_registradora", "busto"] as const satisfies readonly TipoObjeto[];
// De pie en el piso (no son muebles: nada va encima).
export const DE_PISO = ["horno", "vitrina_postres", "aro_de_luz", "tripode", "caneca"] as const satisfies readonly TipoObjeto[];
export const VEHICULOS = ["moto", "carro"] as const satisfies readonly TipoObjeto[];
// En qué lugares tiene sentido cada objeto (el validador se lo dice a la IA).
export const LUGARES_DE_OBJETO: Partial<Record<TipoObjeto, readonly Fondo[]>> = {
  cartelera: ["salon"],
  pupitre: ["salon"],
  moto: ["calle"],
  carro: ["calle"],
  mostrador: ["tienda", "cocina", "tienda_ropa", "pasteleria", "tienda_belleza", "joyeria"],
  vitrina: ["tienda", "cocina", "calle", "joyeria"],
  vitrina_joyas: ["joyeria"],
  busto: ["joyeria", "tienda_ropa", "tienda_belleza"],
  perchero: ["tienda_ropa"],
  mesa_ropa: ["tienda_ropa"],
  vitrina_postres: ["pasteleria"],
  horno: ["pasteleria", "cocina"],
  tocador: ["tienda_belleza"],
  aro_de_luz: ["tienda_belleza", "tienda_ropa", "pasteleria", "tienda", "cocina", "salon", "estudio", "joyeria"],
  tripode: ["tienda_belleza", "tienda_ropa", "pasteleria", "tienda", "cocina", "salon", "estudio", "joyeria"],
};
export const MOTIVOS_DIBUJO = ["sol_casa", "flor", "gato", "arcoiris", "arbol", "cohete", "pez", "corazon", "mariposa", "barco", "estrella", "perro"] as const;
export type MotivoDibujo = (typeof MOTIVOS_DIBUJO)[number];

// ---------- Verbos (acciones amarradas a palabras) ----------
// Una acción del kit se escribe "elemento.verbo" (ej. "profesora.senala").
export const VERBOS_PERSONAJE = {
  senala: { pose: "senalar", descripcion: "señala" },
  celebra: { pose: "celebrar", descripcion: "celebra con los brazos arriba" },
  aplaude: { pose: "aplaudir", descripcion: "aplaude" },
  ofrece: { pose: "ofrecer", descripcion: "tiende lo que tiene en la mano" },
  levanta_la_mano: { pose: "levantar_mano", descripcion: "levanta la mano" },
  quieto: { pose: "parado", descripcion: "se queda quieto" },
  feliz: { expresion: "feliz", descripcion: "sonríe feliz" },
  triste: { expresion: "triste", descripcion: "se pone triste" },
  sorprendido: { expresion: "sorprendido", descripcion: "se sorprende" },
  // Aburrido y mirando para otro lado (no a lo que pasa).
  se_distrae: { pose: "apoyar_cabeza", expresion: "aburrido", descripcion: "se aburre y se distrae: apoya la cabeza en la mano, bosteza y mira por la ventana" },
  // Atento: se inclina hacia lo que pasa, con los ojos bien abiertos.
  presta_atencion: { pose: "inclinarse", expresion: "atento", descripcion: "presta atención: se inclina hacia adelante con los ojos bien abiertos" },
  // Tanda 2.
  saluda: { pose: "saludar", expresion: "feliz", descripcion: "saluda con la mano, sonriendo" },
  come: { pose: "comer", expresion: "feliz", descripcion: "come lo que tiene en la mano y lo disfruta" },
  mira_el_celular: { pose: "mirar_celular", descripcion: "mira el celular y no le presta atención a nadie" },
  // Acomoda la ropa del perchero o de la mesa (la dueña en su tienda): hacia el objetivo.
  acomoda: { pose: "acomodar", descripcion: "acomoda la ropa del perchero o de la mesa (con objetivo: el perchero o la mesa_ropa)" },
  // Tanda 3: piensa (la mano en el mentón), para decidir entre dos caminos.
  piensa: { pose: "pensar", expresion: "atento", descripcion: "piensa: la mano en el mentón, mirando hacia arriba, decidiendo" },
  // Se aburre de pie (sin apoyar la cabeza): quien espera y nadie lo atiende.
  se_aburre: { expresion: "aburrido", descripcion: "se aburre de esperar: cara de aburrido, mira para otro lado" },
  // Caminan entre su lugar y la puerta del lugar (aparece o desaparece en ella).
  entra: { descripcion: "entra por la puerta y camina hasta su lugar" },
  se_va: { descripcion: "camina hasta la puerta y se va" },
  // Cruza el cuadro de un lado al otro mirando al frente (no mira lo que hay):
  // la metáfora de "nadie lo mira", "no se vende solo".
  pasa_de_largo: { descripcion: "pasa de largo sin mirar: cruza de un lado al otro mirando al frente" },
} as const satisfies Record<string, { pose?: Pose; expresion?: Expresion; descripcion: string }>;
export type VerboPersonaje = keyof typeof VERBOS_PERSONAJE;

export const VERBOS_OBJETO: Record<TipoObjeto, Record<string, string>> = {
  cartelera: { aparece: "aparece la cartelera", destaca: "la cartelera late", destaca_hueco: "el único espacio libre de la cartelera late" },
  dibujo: { aparece: "aparece el dibujo", destaca: "el dibujo brilla y salta", va_al_hueco: "el dibujo vuela al espacio libre de la cartelera" },
  dulces: { aparece: "aparecen los dulces", destaca: "los dulces brillan" },
  pupitre: {},
  helado: { aparece: "aparece el helado", destaca: "el helado brilla" },
  caja: { aparece: "aparece la caja", destaca: "la caja brilla" },
  bolsa: { aparece: "aparece la bolsa de la compra", destaca: "la bolsa brilla" },
  celular: { aparece: "aparece el celular", destaca: "el celular brilla", vibra: "el celular vibra" },
  moto: { llega: "la moto llega", se_va: "la moto se va", destaca: "la moto brilla" },
  carro: { llega: "el carro llega", se_va: "el carro se va", destaca: "el carro brilla" },
  mostrador: {},
  vitrina: { destaca: "la vitrina brilla" },
  mesa: {},
  perchero: { destaca: "el perchero brilla" },
  mesa_ropa: { destaca: "la ropa doblada brilla" },
  vitrina_postres: { destaca: "la vitrina de postres brilla" },
  horno: { hornea: "el horno se enciende: luz cálida adentro y vapor", destaca: "el horno brilla" },
  postre: { aparece: "aparece el postre", destaca: "el postre brilla", a_la_basura: "el postre vuela a la caneca de basura (tiene que haber una caneca)" },
  crema: { aparece: "aparece el frasco de crema", destaca: "la crema brilla" },
  labial: { aparece: "aparece el labial", destaca: "el labial brilla" },
  tocador: { destaca: "se encienden los bombillos del tocador" },
  aro_de_luz: { se_enciende: "el aro de luz se enciende", destaca: "el aro de luz brilla" },
  tripode: { graba: "el celular del trípode graba (punto rojo que titila)", suben_corazones: "suben corazones y seguidores flotando desde el celular" },
  billetes: { aparece: "aparecen los billetes", destaca: "los billetes brillan", se_guardan: "los billetes vuelan a la billetera o a la caja registradora de la composición (tiene que haber una)", a_la_basura: "los billetes vuelan a la caneca: plata que se pierde (tiene que haber una caneca)" },
  monedas: { aparece: "aparecen las monedas", caen: "las monedas caen rebotando", se_guardan: "las monedas vuelan a la billetera o a la caja registradora (tiene que haber una)" },
  billetera: { aparece: "aparece la billetera", destaca: "la billetera brilla", se_sacude: "la billetera se sacude: está vacía" },
  caja_registradora: { se_abre: "se abre el cajón de la caja registradora", destaca: "la caja registradora brilla" },
  caneca: { destaca: "la caneca de basura brilla" },
  anillo: { aparece: "aparece el anillo", destaca: "el anillo brilla" },
  collar: { aparece: "aparece el collar", destaca: "el collar brilla" },
  pulsera: { aparece: "aparece la pulsera", destaca: "la pulsera brilla" },
  piedra_preciosa: { aparece: "aparece la piedra preciosa", destaca: "la piedra preciosa brilla" },
  vitrina_joyas: { destaca: "las joyas de la vitrina brillan" },
  busto: { destaca: "el collar del busto brilla" },
  estuche: { aparece: "aparece el estuche", destaca: "el anillo del estuche brilla" },
  estuche_vacio: { aparece: "aparece el estuche vacío", destaca: "el estuche vacío se resalta (no tiene nada adentro)" },
  certificado: { aparece: "aparece el certificado", destaca: "el sello del certificado brilla" },
  torta: { aparece: "aparece la torta", destaca: "la torta brilla", a_la_basura: "la torta vuela a la caneca de basura (tiene que haber una caneca)" },
};

// ---------- Composición (lo que escribe la IA) ----------
const IdElemento = z.string().regex(/^[a-z][a-z0-9_]{0,20}$/);
export const PersonajeKitSchema = z
  .object({
    id: IdElemento,
    tipo: z.enum(TIPOS_PERSONAJE),
    posicion: z.enum(POSICIONES),
    plano: z.enum(["frente", "fondo"]).default("frente"),
    mira: z.enum(["izquierda", "derecha"]).default("derecha"),
    pose: z.enum(POSES).default("parado"),
    expresion: z.enum(EXPRESIONES).default("normal"),
    // Opcionales: si faltan, salen de la semilla del reel (los personajes
    // varían entre reels, siempre en el mismo estilo).
    ropa: z.enum(Object.keys(COLORES_ROPA) as [ColorRopa, ...ColorRopa[]]).optional(),
    ropa2: z.enum(Object.keys(COLORES_ROPA) as [ColorRopa, ...ColorRopa[]]).optional(),
    piel: z.enum(Object.keys(PIELES) as [Piel, ...Piel[]]).optional(),
    pelo: z.enum(Object.keys(PELOS) as [ColorPelo, ...ColorPelo[]]).optional(),
    peinado: z.enum(PEINADOS).optional(),
    accesorio: z.enum(ACCESORIOS).optional(),
    // Sentado detrás de un pupitre de la composición (id del pupitre).
    sentado_en: IdElemento.optional(),
    // Hacia dónde mira cuando no pasa nada (id de otro elemento).
    mira_a: IdElemento.optional(),
  })
  .strict();
export const ObjetoKitSchema = z
  .object({
    id: IdElemento,
    tipo: z.enum(TIPOS_OBJETO),
    // En la pared o el piso, o en la mano de un personaje.
    lugar: z.enum([...LUGARES_PARED, ...LUGARES_PISO]).optional(),
    en_mano_de: IdElemento.optional(),
    // Encima de un mueble de la composición (mostrador, vitrina o mesa).
    sobre: IdElemento.optional(),
    motivo: z.enum(MOTIVOS_DIBUJO).optional(),
    // En el piso: adelante o atrás (filas con profundidad).
    plano: z.enum(["frente", "fondo"]).default("frente"),
    // false: no se ve hasta su acción "aparece".
    visible: z.boolean().default(true),
  })
  .strict()
  .refine((o) => (o.lugar ? 1 : 0) + (o.en_mano_de ? 1 : 0) + (o.sobre ? 1 : 0) === 1, { message: "cada objeto va en un lugar, en la mano de un personaje o sobre un mueble (uno solo de los tres)" });
export const ComposicionKitSchema = z
  .object({
    id: z.string().regex(/^k_[a-z0-9_]{1,24}$/),
    fondo: z.enum(FONDOS),
    pared: z.enum(Object.keys(PAREDES) as [Pared, ...Pared[]]).optional(),
    personajes: z.array(PersonajeKitSchema).max(5),
    objetos: z.array(ObjetoKitSchema).max(10),
    luz: z.enum(LUCES).optional(),
  })
  .strict();
export type PersonajeKit = z.output<typeof PersonajeKitSchema>;
export type ObjetoKit = z.output<typeof ObjetoKitSchema>;
export type ComposicionKit = z.output<typeof ComposicionKitSchema>;
export type ComposicionKitEntrada = z.input<typeof ComposicionKitSchema>;

export function esIdComposicion(escena: string): boolean {
  return /^k_[a-z0-9_]{1,24}$/.test(escena);
}
