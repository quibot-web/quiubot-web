// Prompt del plan ilustrado (fase 2): con la narración ya escrita y
// validada, la IA elige por cada frase qué escena del catálogo se ve y
// qué palabra dispara cada acción. Puro (lo prueba promptPlanIlustrado.test.ts).
import { catalogoKitTexto } from "./kit/promptKit";
import type { Fondo } from "./kit/catalogoKit";
import { textoVariedadParaPrompt, type HuellaVisual } from "./kit/variedad";
import { accionesDisponiblesTexto, MAX_PALABRAS_SIN_ACCION, MIN_PALABRAS_ENTRE_ISLAS, MIN_PALABRAS_POR_PANTALLA, type OpcionesDeHistoria } from "./motor/validarPlan";

// Conceptos frecuentes de un negocio -> la metáfora más cercana del
// catálogo actual (fase 2: solo las escenas del prototipo).
const METAFORAS = [
  "gastar plata, presupuesto, pérdidas, costo -> billetera (sale_moneda / se_cierra)",
  "ganancias, ventas que llegan, recuperar la inversión -> billetera (recibe_moneda / se_llena) o grafica (sube)",
  "público, a quién le hablas, segmentar, clientes ideales -> multitud (foco_barre, todos_tenues, se_iluminan)",
  "atención, scroll, que te vean o no, anuncios, contenido -> feed (aparece_anuncio, lo_miran, pasa_de_largo, desliza, se_detiene)",
  "calidad de la foto, mostrar el producto -> feed (foto_apagada -> foto_se_aclara)",
  "mensajes, atención al cliente, responder, cerrar ventas por chat -> chat (llega_mensaje, responde, se_vuelve_venta)",
  "esperar, demora, paciencia, clientes que se van -> reloj_cliente (reloj_acelera, cliente_se_va)",
  "crecimiento, resultados, mejora -> grafica (sube)",
  "seguir la cuenta, llamado a la acción -> perfil (aparece, toque_seguir)",
];

// Solo kit (30 nov 2026): los conceptos se cuentan con LUGARES del kit y su
// protagonista, nunca con objetos sueltos sobre fondo vacío.
const METAFORAS_KIT = [
  "gastar plata, presupuesto, pérdidas -> prota en su negocio, preocupado (triste o se_aburre), con billetes o monedas cerca",
  "guardar o ahorrar la plata -> billetes (en la mano de prota o sobre el mostrador) que <billetes>.se_guardan en la billetera (en_mano_de prota) o en la caja_registradora (sobre el mostrador)",
  "quedarse sin plata, no alcanza -> billetera.se_sacude (abierta y vacía) en la mano de prota, con prota triste",
  "plata o producto que se pierde, se bota, a la basura -> <torta|postre|billetes>.a_la_basura con una caneca en el lugar",
  "cobrar, vender en el local -> caja_registradora.se_abre (sobre el mostrador) y un cliente con su bolsa",
  "ventas, clientes que compran -> clientes que entran (entra) y se llevan algo (bolsa en_mano_de ellos con visible:false y <bolsa>.aparece)",
  "esperar, demora, clientes que se van -> un cliente que se_aburre y se_va mientras prota mira_el_celular",
  "hornear, preparar, producir -> horno.hornea en la pastelería o la cocina",
  "una influencer, grabar videos, seguidores -> el personaje tipo \"influencer\" en el \"estudio\" (o en el negocio) con aro_de_luz.se_enciende, tripode.graba y tripode.suben_corazones; si no hay aro ni trípode, ella lleva su celular en la mano",
  "un logro, algo que salió bien -> prota feliz o celebra (solo si la frase lo dice)",
  "dudar, pensar, decidir -> prota.piensa (la mano en el mentón)",
  "anuncios, publicaciones, likes, mensajes, WhatsApp -> el celular (feed, publicacion, chat), y si se puede antes prota sosteniéndolo (celular en_mano_de prota + prota.mira_el_celular)",
];

export type ElencoParaPrompt = { prota?: { tipo: string; nombre: string }; secundarios?: { tipo: string; nombre: string }[] };

// conKit (visuales-v2, solo cuentas de REELS_ILUSTRADOS_EMAILS): la IA
// también puede armar lugares con el kit de escenas.
// historial: huellas de los últimos reels de la cuenta (variedad).
// opcionesDeHistoria: en una historia narrada, las frases de la opción A y
// de la opción B (cada una con su propia escena, ver validarPlan).
// marca: el lugar principal de la marca (kit vestido); entregaCertificado:
// la marca escribió que entrega certificado (si no, el certificado no va).
export type MarcaParaPrompt = { lugar: Fondo | null; entregaCertificado: boolean } | null;
export function construirPromptPlanIlustrado(escenas: { id: string; narracion: string }[], erroresPrevios?: string[], opciones: { conKit?: boolean; soloKit?: boolean; elenco?: ElencoParaPrompt; historial?: HuellaVisual[]; opcionesDeHistoria?: OpcionesDeHistoria; marca?: MarcaParaPrompt } = {}): string {
  if (opciones.soloKit) return construirPromptSoloKit(escenas, erroresPrevios, opciones);
  const variedad = textoVariedadParaPrompt(opciones.historial ?? []);
  const frases = escenas
    .map((e) => {
      const palabras = e.narracion.trim().split(/\s+/).filter(Boolean);
      return `${e.id}: ${palabras.map((p, i) => `[${i}]${p}`).join(" ")}`;
    })
    .join("\n");
  return `Eres director de animación de reels ilustrados. La voz ya está escrita; tu trabajo es decidir QUÉ SE VE mientras se escucha cada frase, usando SOLO las escenas y acciones de este catálogo. Lo que se ve son objetos animados (un celular con su feed o su chat, una billetera, una multitud, un reloj con un cliente, una gráfica), nunca texto: el único texto en pantalla es el subtítulo, que ya existe.

CATÁLOGO (escena: acciones)
${accionesDisponiblesTexto()}

${opciones.conKit ? `${catalogoKitTexto()}

` : ""}${variedad ? `${variedad}

` : ""}METÁFORAS: si la frase habla de un concepto que no está literal en el catálogo, elige la metáfora más cercana y explícala en "metafora" (una línea, no se muestra):
${METAFORAS.map((m) => `- ${m}`).join("\n")}

NARRACIÓN (cada palabra con su número entre corchetes, por frase):
${frases}

EMOCIÓN: cada frase lleva "emocion", una de: tension (algo está por pasar, un plazo, una espera), tristeza (pérdida, decepción), golpe (sorpresa o mala noticia de repente), angustia (miedo, no alcanza, desesperación), alivio (se resuelve, respira), alegria (celebra, vende, logra algo), neutra (cuenta sin emoción fuerte). Elige la que siente quien escucha en ESA frase; ante la duda, neutra. Solo marcas la emoción: los efectos los pone el código.\nPORTADA: agrega "portada": {"titulo": "...", "subtitulo": "..."}. titulo: 3 a 5 palabras con el nombre de la historia (si es una serie, el nombre de la serie, igual en todas las partes), sin "Parte". subtitulo: 3 a 5 palabras de intriga de ESTE capítulo, sin contar el final (ej. "El anillo de la abuela"). Sin emojis ni signos raros.

REGLAS
1. Una entrada por frase, en el mismo orden, con su "escena_id".
2. Cada acción va amarrada a la palabra que la nombra o la provoca ("palabra" = el número entre corchetes de ESA frase). Ejemplo: en "se te va una moneda", sale_moneda va en "moneda".
3. La primera acción del reel va en la palabra 0 o 1 de la primera frase (movimiento desde el inicio).
4. Nunca más de ${MAX_PALABRAS_SIN_ACCION} palabras seguidas sin una acción (contando entre frases).
5. Dos acciones seguidas en lugares distintos (por ejemplo feed y billetera, o chat y reloj_cliente) van separadas al menos ${MIN_PALABRAS_ENTRE_ISLAS} palabras: la cámara viaja entre ellas. feed, publicacion, chat y perfil son el MISMO lugar (el celular).
6. Usa pocas escenas distintas (2 a 5 en todo el reel) y vuelve a las mismas: es un solo mundo con una cámara continua.
7. De 1 a 4 acciones por frase.
8. El celular muestra UNA pantalla a la vez (feed, publicacion, chat o perfil). Cuando cambias de pantalla, la nueva se queda al menos ${MIN_PALABRAS_POR_PANTALLA} palabras; no saltes entre pantallas a cada rato.
9. El perfil (aparece, toque_seguir) va SOLO en la última frase, que es el cierre, y después de toque_seguir no va ninguna otra acción.
10. Cada acción en su propia palabra: nunca dos acciones en la misma palabra.
11. Nunca inventes datos: las escenas no muestran precios, descuentos, reseñas, horarios ni promesas, y tú no escribes ningún texto para la pantalla. Solo eliges escena, acción y palabra.${
    opciones.opcionesDeHistoria
      ? `
12. DOS OPCIONES: la frase ${opciones.opcionesDeHistoria.a} es la opción A y la frase ${opciones.opcionesDeHistoria.b} es la opción B. Son dos caminos distintos y se tienen que VER distintos: cada una con su propia escena, sin repetir ninguna escena ni composición entre las dos. Que lo que se ve explique la diferencia. Por ejemplo: promocionar una publicación que ya existe = publicacion (aparece, suben_likes, toca_promocionar), sin chat (nadie escribe); un anuncio nuevo para que te escriban = feed.aparece_anuncio y después chat.llega_mensaje varias veces (el chat se llena).`
      : ""
  }

RESPONDE SOLO este JSON:
${
    opciones.conKit
      ? `{"composiciones":[ /* opcional: solo si usas el kit */ ],"frases":[{"escena_id":"e1","acciones":[{"escena":"feed","accion":"aparece_anuncio","palabra":1},{"escena":"k_salon","accion":"profesora.senala","palabra":6,"objetivo":"dibujo_nina"}],"emocion":"neutra","metafora":"opcional"}],"portada":{"titulo":"Los ahorros de mamá","subtitulo":"El anillo de la abuela"}}`
      : `{"frases":[{"escena_id":"e1","acciones":[{"escena":"feed","accion":"aparece_anuncio","palabra":1}],"emocion":"neutra","metafora":"opcional"}],"portada":{"titulo":"Los ahorros de mamá","subtitulo":"El anillo de la abuela"}}`
  }${
    erroresPrevios && erroresPrevios.length > 0 ? `\n\nTU RESPUESTA ANTERIOR TUVO ESTOS PROBLEMAS, CORRÍGELOS:\n${erroresPrevios.map((e) => `- ${e}`).join("\n")}` : ""
  }`;
}

// Modo solo kit: cada frase es un LUGAR del kit con su protagonista (o el
// celular cuando la frase habla de la pantalla). Sin objetos sueltos.
function construirPromptSoloKit(escenas: { id: string; narracion: string }[], erroresPrevios: string[] | undefined, opciones: { elenco?: ElencoParaPrompt; historial?: HuellaVisual[]; opcionesDeHistoria?: OpcionesDeHistoria; marca?: MarcaParaPrompt }): string {
  const variedad = textoVariedadParaPrompt(opciones.historial ?? []);
  const frases = escenas.map((e) => `${e.id}: ${e.narracion.trim().split(/\s+/).filter(Boolean).map((p, i) => `[${i}]${p}`).join(" ")}`).join("\n");
  const prota = opciones.elenco?.prota;
  const secundarios = opciones.elenco?.secundarios ?? [];
  return `Eres director de animación de reels ilustrados con un kit de personajes y lugares dibujados. La voz ya está escrita; decides QUÉ SE VE en cada frase. Todo es el kit: lugares (tienda, cocina, calle, salón, tienda de ropa, pastelería, tienda de belleza) con personajes y objetos, y un celular SOLO cuando la frase habla de la pantalla. Nunca texto: el único texto es el subtítulo.

CELULAR (solo cuando la frase nombra la pantalla: publicación, anuncio, chat, mensajes, likes, WhatsApp, Instagram):
${accionesDisponiblesTexto(["feed", "publicacion", "chat", "perfil"])}
${catalogoKitTexto({ soloKit: true })}
${variedad ? `${variedad}\n` : ""}PROTAGONISTA
- El "tú" de la historia (el dueño o la dueña del negocio) es SIEMPRE el personaje con id "prota" en las composiciones.${prota ? ` Es ${prota.nombre}, tipo "${prota.tipo}": usa ese tipo y NO le pongas piel, pelo, peinado, ropa ni accesorio (los pone el código).` : " Elige su tipo según la historia (dueña: emprendedora; dueño: emprendedor) y no le pongas piel, pelo, ropa ni accesorio (los pone el código)."}${secundarios.length ? `\n- Secundarios fijos: ${secundarios.map((x, i) => `id "sec${i + 1}" = ${x.nombre} (tipo "${x.tipo}")`).join("; ")}. Úsalos cuando la historia los necesite, con esos ids y tipos.` : ""}
- Que aparezca en casi todas las escenas: es la historia de esa persona.

METÁFORAS CON EL KIT (si la frase habla de algo que no se puede mostrar literal):
${METAFORAS_KIT.map((m) => `- ${m}`).join("\n")}

NARRACIÓN (cada palabra con su número entre corchetes, por frase):
${frases}

EMOCIÓN: cada frase lleva "emocion", una de: tension (algo está por pasar, un plazo, una espera), tristeza (pérdida, decepción), golpe (sorpresa o mala noticia de repente), angustia (miedo, no alcanza, desesperación), alivio (se resuelve, respira), alegria (celebra, vende, logra algo), neutra (cuenta sin emoción fuerte). Elige la que siente quien escucha en ESA frase; ante la duda, neutra. Solo marcas la emoción: los efectos los pone el código.\nPORTADA: agrega "portada": {"titulo": "...", "subtitulo": "..."}. titulo: 3 a 5 palabras con el nombre de la historia (si es una serie, el nombre de la serie, igual en todas las partes), sin "Parte". subtitulo: 3 a 5 palabras de intriga de ESTE capítulo, sin contar el final (ej. "El anillo de la abuela"). Sin emojis ni signos raros.

REGLAS
1. Una entrada por frase, en el mismo orden, con su "escena_id".
2. CADA FRASE CON SU ESCENA COMPLETA: una composición del kit (un lugar con el personaje y/o el objeto de la frase) o el celular si la frase habla de la pantalla. Nunca una escena vacía ni un objeto suelto.
3. Que se vea lo que se narra: el lugar, la acción y los objetos que nombra la frase. Si nombra algo que el kit NO tiene (por ejemplo una maleta, una cámara de fotos, un perro, una bicicleta), usa lo más cercano del kit y anótalo en "faltantes": [{"escena_id":"e2","elemento":"cremas"}]. Solo cosas CONCRETAS que se podrían dibujar (objetos, muebles, lugares, animales), en una o dos palabras; el dinero en efectivo se anota como "dinero". NO anotes ideas abstractas (arriendo, cuentas, presupuesto, ventas, impulso).
4. Cada acción va amarrada a la palabra que la nombra o la provoca ("palabra" = el número entre corchetes de ESA frase). La primera acción del reel va en la palabra 0 o 1.
5. Nunca más de ${MAX_PALABRAS_SIN_ACCION} palabras seguidas sin una acción: cambia de pose, de expresión o de objeto a menudo (ningún plano quieto).
6. Dos acciones seguidas en lugares distintos van separadas al menos ${MIN_PALABRAS_ENTRE_ISLAS} palabras. feed, publicacion, chat y perfil son el MISMO lugar (el celular). Una pantalla del celular se queda al menos ${MIN_PALABRAS_POR_PANTALLA} palabras.
7. Antes de mostrar la pantalla del celular, si se puede, una acción de prota con el celular en la mano (objeto celular en_mano_de prota y prota.mira_el_celular).
8. La publicación o el anuncio del que habla la voz es SIEMPRE de la marca (el código pone su nombre y su producto); no inventes cuentas.
9. De 1 a 4 acciones por frase; cada acción en su propia palabra. El perfil (aparece, toque_seguir) solo en la última frase.
10. Nunca inventes datos ni escribas texto para la pantalla.
12. DE NOCHE: si la frase dice noche, madrugada o tarde-noche, la composición de esa frase lleva "luz": "noche"; la historia sigue de noche en las frases siguientes hasta que la voz cambie de momento (usa otra composición, con la misma gente, para el día).
13. EL LUGAR DEL NEGOCIO es el de su rubro: ropa = tienda_ropa; tortas o postres = pasteleria; cremas, cosméticos o belleza = tienda_belleza; joyas = joyeria. Nunca la "tienda" de frascos para esos negocios.${opciones.marca?.lugar ? `
14. EL NEGOCIO DE LA MARCA: cuando la historia pasa en el negocio, es el de la marca y va en "fondo": "${opciones.marca.lugar}" (su lugar principal, ya vestido con sus colores y su logo), salvo que la voz nombre otro negocio. Prefiere sus objetos propios${opciones.marca.lugar === "joyeria" ? ' (vitrina_joyas para atender, busto, estuche para entregar la joya)' : ""}.` : ""}
15. CERTIFICADO: ${opciones.marca?.entregaCertificado ? 'la marca entrega certificado: puedes usar el objeto "certificado" cuando la voz lo nombre.' : 'la marca NO escribió que entrega certificado: nunca uses el objeto "certificado".'}${
    opciones.opcionesDeHistoria
      ? `
11. DOS OPCIONES: la frase ${opciones.opcionesDeHistoria.a} es la opción A y la frase ${opciones.opcionesDeHistoria.b} es la opción B. Cada una se ilustra con SU PROPIA escena del kit: prota HACIENDO esa opción (una acción "prota.<verbo>" en una composición de esa frase), sin repetir composición ni escena entre las dos, y que se vean distintas. Ejemplo: "Opción A: guardar la plata" = composición con prota, la billetera en su mano y billetes sobre el mostrador: billetes.se_guardan en "guardar" y prota.feliz; "Opción B: un anuncio para que te escriban" = OTRA composición con prota y el celular en la mano (prota.mira_el_celular), luego la escena "feed" con la acción "aparece_anuncio" y la escena "chat" con "llega_mensaje" varias veces (el chat se llena). El cartel con A y B lo pone el código después, en la pregunta: no lo pongas tú.`
      : ""
  }

RESPONDE SOLO este JSON:
{"composiciones":[{"id":"k_tienda","fondo":"tienda","personajes":[{"id":"prota","tipo":"emprendedora","posicion":"centro","pose":"parado","expresion":"normal"}],"objetos":[]}],"frases":[{"escena_id":"e1","acciones":[{"escena":"k_tienda","accion":"prota.acomoda","palabra":1}],"emocion":"tension"}],"portada":{"titulo":"La tienda vacía","subtitulo":"Nadie entra hoy"},"faltantes":[]}${
    erroresPrevios && erroresPrevios.length > 0 ? `\n\nTU RESPUESTA ANTERIOR TUVO ESTOS PROBLEMAS, CORRÍGELOS:\n${erroresPrevios.map((e) => `- ${e}`).join("\n")}` : ""
  }`;
}
