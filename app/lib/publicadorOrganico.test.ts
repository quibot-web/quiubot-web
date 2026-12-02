// Publicador automático (paso 4) con Supabase y Meta mockeados -- nunca
// contra la base real ni contra Instagram. Supabase es una tabla en
// memoria con los filtros que usa el publicador; Meta es un fetch
// falso que responde según la URL.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { urlVideoCompatible } from "./cloudinaryUrl";

type Fila = Record<string, unknown>;
let tablas: Record<string, Fila[]> = {};
let rpcLlamadas: unknown[] = [];
let rpcFalla = false;

function crearConsulta(tabla: string) {
  const filtros: ((f: Fila) => boolean)[] = [];
  let operacion: { tipo: "select" } | { tipo: "update"; valores: Fila } | { tipo: "insert"; valores: Fila } = { tipo: "select" };
  let limite: number | null = null;
  // Igual que Postgres: un valor que no es uuid en un filtro sobre una
  // columna uuid hace fallar la consulta ENTERA (22P02).
  let uuidInvalido = false;

  const ejecutar = () => {
    if (uuidInvalido) return { data: null, error: { code: "22P02", message: "invalid input syntax for type uuid" } };
    const filas = (tablas[tabla] ??= []);
    if (operacion.tipo === "insert") {
      filas.push({ id: `auto-${filas.length + 1}`, ...operacion.valores });
      return { data: null, error: null };
    }
    let coincidentes = filas.filter((f) => filtros.every((fn) => fn(f)));
    if (limite !== null) coincidentes = coincidentes.slice(0, limite);
    if (operacion.tipo === "update") {
      const valores = operacion.valores;
      coincidentes.forEach((f) => Object.assign(f, valores));
    }
    return { data: coincidentes.map((f) => ({ ...f })), error: null };
  };

  const q = {
    select: () => q,
    update: (valores: Fila) => {
      operacion = { tipo: "update", valores };
      return q;
    },
    insert: (valores: Fila) => {
      operacion = { tipo: "insert", valores };
      return q;
    },
    eq: (c: string, v: unknown) => (filtros.push((f) => f[c] === v), q),
    in: (c: string, vs: unknown[]) => {
      if (tabla === "pistas_musicales" && c === "id" && vs.some((v) => !/^[0-9a-f-]{36}$/i.test(String(v)))) uuidInvalido = true;
      filtros.push((f) => vs.includes(f[c]));
      return q;
    },
    lt: (c: string, v: string) => (filtros.push((f) => String(f[c]) < v), q),
    lte: (c: string, v: string) => (filtros.push((f) => String(f[c]) <= v), q),
    not: (c: string) => (filtros.push((f) => f[c] !== null && f[c] !== undefined), q),
    order: () => q,
    limit: (n: number) => ((limite = n), q),
    then: (resolve: (v: { data: unknown; error: unknown }) => void) => resolve(ejecutar()),
  };
  return q;
}

// Imita la RPC con los filtros del SQL nuevo... salvo cuando un test
// quiere simular la RPC VIEJA (sin filtros) para probar la segunda barrera.
let rpcSinFiltros = false;
function rpcReclamar(args: { p_limite?: number; p_retraso_maximo_minutos?: number | null }) {
  const ahora = new Date().toISOString();
  // Igual que el SQL: sin ventana (null/ausente) no reclama nada.
  if (typeof args.p_retraso_maximo_minutos !== "number") return [];
  const desde = new Date(Date.now() - args.p_retraso_maximo_minutos * 60 * 1000).toISOString();
  const pistas = tablas.pistas_musicales ?? [];
  const elegibles = (tablas.publicaciones_organicas ?? []).filter((p) => {
    if (p.estado !== "lista" || String(p.programada_para) > ahora || String(p.programada_para) < desde) return false;
    if (rpcSinFiltros) return true;
    if (p.plataforma !== "instagram") return false;
    // Filtro 5 (docs/sql/contenido_organico_publicador_plan.sql): dueño con plan con Contenido al día.
    const u = (tablas.usuarios ?? []).find((x) => x.id === p.user_id);
    const vigente = !!u && (u.rol === "admin" || (["crecimiento", "escala"].includes(String(u.plan)) && ((u.en_trial === true && String(u.trial_termina_en) >= ahora) || (u.activo === true && String(u.fecha_vencimiento) >= ahora))));
    if (!vigente) return false;
    // Filtro 6: con Meta conectada.
    if (!u.meta_access_token || !u.meta_page_id) return false;
    const qc = p.control_calidad as { aprobado?: boolean; publicarIgual?: boolean } | null;
    if (qc && qc.aprobado === false && qc.publicarIgual !== true) return false;
    const pistaId = (p.guion as { musica?: { pista_id?: string } } | null)?.musica?.pista_id;
    if (pistaId) {
      const pista = pistas.find((m) => m.id === pistaId);
      if (!pista?.licencia_url || !(pista.plataformas_permitidas as string[] | null)?.includes("instagram")) return false;
    }
    return true;
  });
  elegibles.forEach((p) => Object.assign(p, { estado: "publicando", actualizado_en: ahora }));
  return elegibles.map((p) => ({ ...p }));
}

vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: {
    from: (tabla: string) => crearConsulta(tabla),
    rpc: async (nombre: string, args: unknown) => {
      rpcLlamadas.push({ nombre, args });
      if (rpcFalla) return { data: null, error: { message: "boom" } };
      return { data: rpcReclamar(args as { p_retraso_maximo_minutos?: number }), error: null };
    },
  },
}));

const registrarErrorMock = vi.fn();
vi.mock("@/lib/registrarError", () => ({ registrarError: (...args: unknown[]) => registrarErrorMock(...args) }));
// La versión para Instagram (versionInstagram.ts, con sus propias pruebas):
// acá, lista y del largo esperado, salvo que la prueba diga otra cosa.
const versionMock = vi.fn();
vi.mock("@/app/lib/versionInstagram", () => ({ prepararVersionInstagram: (...a: unknown[]) => versionMock(...a) }));
vi.mock("@/lib/crypto", () => ({ desencriptarSiHaceFalta: (x: string) => x }));

// Meta falso.
type RespuestaMeta = { status?: number; body: unknown } | (() => never);
let meta: {
  cuenta: RespuestaMeta;
  cupo: RespuestaMeta;
  crear: RespuestaMeta;
  estado: RespuestaMeta;
  publicar: RespuestaMeta;
  permalink: RespuestaMeta;
};
const llamadasMeta: { url: string; body?: unknown }[] = [];
// Respuestas en orden para crear contenedores (si está vacía, meta.crear).
let crearEnOrden: RespuestaMeta[] = [];

function responder(r: RespuestaMeta) {
  if (typeof r === "function") r();
  const { status = 200, body } = r as { status?: number; body: unknown };
  return new Response(JSON.stringify(body), { status });
}

const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  llamadasMeta.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
  if (url.includes("/content_publishing_limit")) return responder(meta.cupo);
  if (url.includes("/media_publish")) return responder(meta.publicar);
  if (url.includes("fields=status_code")) return responder(meta.estado);
  if (url.includes("fields=permalink")) return responder(meta.permalink);
  if (url.endsWith("/media")) return responder(crearEnOrden.shift() ?? meta.crear);
  if (url.includes("instagram_business_account")) return responder(meta.cuenta);
  if (url.includes("/me/accounts")) return responder({ body: { data: [] } });
  throw new Error(`fetch no mockeado: ${url}`);
});
vi.stubGlobal("fetch", fetchMock);

const {
  ejecutarPublicadorOrganico,
  motivoBloqueoPublicacion,
  captionParaInstagram,
  rescatarAtascadas,
  procesarContenedores,
  reclamarYCrearContenedores,
  vencerPiezasSinVideo,
  vencerListasAtrasadas,
  avisarListasBloqueadas,
  MAX_INTENTOS_TRANSITORIOS,
} = await import("./publicadorOrganico");

const haceMin = (m: number) => new Date(Date.now() - m * 60 * 1000).toISOString();
const enMin = (m: number) => new Date(Date.now() + m * 60 * 1000).toISOString();

function pieza(extra: Fila = {}): Fila {
  return {
    id: "p1",
    user_id: "u1",
    plataforma: "instagram",
    estado: "lista",
    programada_para: haceMin(1),
    guion: { musica: { pista_id: null, volumen: 0.2 } },
    caption: "Hola",
    hashtags: ["ventas", "#marketing"],
    url_video: "https://res.cloudinary.com/demo/video/upload/v1/reel.mp4",
    control_calidad: { aprobado: true },
    ig_container_id: null,
    ig_media_id: null,
    permalink: null,
    intentos: 0,
    actualizado_en: haceMin(1),
    ...extra,
  };
}

const piezaDb = (id = "p1") => tablas.publicaciones_organicas.find((p) => p.id === id)!;
const mensajes = () => tablas.mensajes_equipo ?? [];

beforeEach(() => {
  versionMock.mockReset();
  versionMock.mockImplementation(async (p: { urlVideo: string; ancho: number }) => ({ ok: true, url: urlVideoCompatible(p.urlVideo, p.ancho), duracionS: 30 }));
  tablas = {
    usuarios: [{ id: "u1", email: "marca@quiubot.com", meta_page_id: "page1", meta_access_token: "tok", rol: "usuario", plan: "escala", activo: true, en_trial: false, trial_termina_en: null, fecha_vencimiento: enMin(60 * 24 * 20) }],
    publicaciones_organicas: [],
    pistas_musicales: [
      { id: "11111111-1111-4111-8111-111111111111", licencia_url: "https://licencia", plataformas_permitidas: ["instagram"] },
      { id: "22222222-2222-4222-8222-222222222222", licencia_url: null, plataformas_permitidas: null },
    ],
    mensajes_equipo: [],
  };
  rpcLlamadas = [];
  rpcFalla = false;
  rpcSinFiltros = false;
  llamadasMeta.length = 0;
  crearEnOrden = [];
  registrarErrorMock.mockClear();
  meta = {
    cuenta: { body: { instagram_business_account: { id: "ig1", username: "marca" } } },
    cupo: { body: { data: [{ quota_usage: 2, config: { quota_total: 50 } }] } },
    crear: { body: { id: "cont1" } },
    estado: { body: { status_code: "FINISHED" } },
    publicar: { body: { id: "media1" } },
    permalink: { body: { permalink: "https://www.instagram.com/reel/abc/" } },
  };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("reglas puras", () => {
  const conLicencia = new Set(["11111111-1111-4111-8111-111111111111"]);

  it("bloquea una pieza forzada sin 'Publicar de todos modos'", () => {
    expect(motivoBloqueoPublicacion({ plataforma: "instagram", guion: null, control_calidad: { aprobado: false, forzado: true } }, conLicencia)).toBe("requiere_confirmacion");
  });
  it("deja pasar la forzada con publicarIgual:true", () => {
    expect(motivoBloqueoPublicacion({ plataforma: "instagram", guion: null, control_calidad: { aprobado: false, forzado: true, publicarIgual: true } }, conLicencia)).toBeNull();
  });
  it("bloquea música sin licencia para Instagram, deja pasar la que sí tiene", () => {
    expect(motivoBloqueoPublicacion({ plataforma: "instagram", guion: { musica: { pista_id: "22222222-2222-4222-8222-222222222222" } }, control_calidad: null }, conLicencia)).toBe("musica_sin_licencia");
    expect(motivoBloqueoPublicacion({ plataforma: "instagram", guion: { musica: { pista_id: "11111111-1111-4111-8111-111111111111" } }, control_calidad: null }, conLicencia)).toBeNull();
  });
  it("valores raros en control_calidad: nunca se publica, nunca revienta", () => {
    const base = { plataforma: "instagram" as const, guion: null };
    const raros: unknown[] = [{ aprobado: "true" }, { aprobado: null }, { aprobado: 1 }, { aprobado: false, publicarIgual: "true" }, "texto", [true]];
    for (const control_calidad of raros) {
      expect(motivoBloqueoPublicacion({ ...base, control_calidad } as never, conLicencia)).toBe("requiere_confirmacion");
    }
    expect(motivoBloqueoPublicacion({ ...base, control_calidad: { crudo: {} } } as never, conLicencia)).toBeNull();
  });
  it("pista_id vacío = sin música; inválido o de otro tipo = música no verificable", () => {
    const conPista = (pista_id: unknown) => motivoBloqueoPublicacion({ plataforma: "instagram", control_calidad: null, guion: { musica: { pista_id } } }, conLicencia);
    expect(conPista("")).toBeNull();
    expect(conPista(null)).toBeNull();
    expect(conPista("no-es-uuid")).toBe("musica_sin_licencia");
    expect(conPista(123)).toBe("musica_sin_licencia");
    expect(conPista("11111111-1111-4111-8111-111111111111".toUpperCase())).toBeNull();
  });
  it("nunca publica una pieza de TikTok en Instagram", () => {
    expect(motivoBloqueoPublicacion({ plataforma: "tiktok", guion: null, control_calidad: null }, conLicencia)).toBe("no_es_instagram");
  });
  it("caption: texto + hashtags siempre con #, máximo 2.200", () => {
    expect(captionParaInstagram("Hola", ["ventas", "#marketing"])).toBe("Hola\n\n#ventas #marketing");
    expect(captionParaInstagram("x".repeat(3000), []).length).toBe(2200);
  });
});

describe("reclamar → contenedor", () => {
  it("pieza elegible: revisa el cupo, crea el contenedor REELS con urlVideoCompatible y pasa a procesando", async () => {
    tablas.publicaciones_organicas.push(pieza());
    const r = await reclamarYCrearContenedores();
    expect(r.contenedores).toBe(1);
    expect(piezaDb()).toMatchObject({ estado: "procesando", ig_container_id: "cont1" });
    expect(rpcLlamadas).toEqual([{ nombre: "reclamar_publicaciones_organicas_vencidas", args: { p_limite: 10, p_retraso_maximo_minutos: 120 } }]);

    const iCupo = llamadasMeta.findIndex((l) => l.url.includes("content_publishing_limit"));
    const iCrear = llamadasMeta.findIndex((l) => l.url.endsWith("/ig1/media"));
    expect(iCupo).toBeGreaterThanOrEqual(0);
    expect(iCupo).toBeLessThan(iCrear);
    expect(llamadasMeta[iCrear].body).toMatchObject({
      media_type: "REELS",
      share_to_feed: true,
      caption: "Hola\n\n#ventas #marketing",
      video_url: "https://res.cloudinary.com/demo/video/upload/f_mp4,vc_h264,ac_aac,q_auto,w_1080/v1/reel.mp4",
    });
  });

  it("la versión para Instagram más corta que el guion: NO se crea el contenedor, error 'video_incompleto' con el motivo", async () => {
    versionMock.mockResolvedValue({ ok: false, definitivo: true, motivo: "la versión para Instagram dura 20,0 s y debería durar 36,6 s" });
    tablas.publicaciones_organicas.push(pieza({ guion: { tiemposRender: [{ fin_s: 36.565 }] } }));
    const r = await reclamarYCrearContenedores();
    expect(r.conError).toBe(1);
    expect(llamadasMeta.some((l) => l.url.endsWith("/ig1/media"))).toBe(false);
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "video_incompleto", error: "No se publicó: la versión para Instagram dura 20,0 s y debería durar 36,6 s. Vuelve a renderizar el reel antes de programarlo." });
    expect(versionMock).toHaveBeenCalledWith(expect.objectContaining({ esperadoS: 36.565, ancho: 1080, credenciales: null }));
  });

  it("Cloudinary no pudo preparar la versión (pasajero): vuelve a 'lista' sumando un intento, sin tocar Instagram", async () => {
    versionMock.mockResolvedValue({ ok: false, definitivo: false, motivo: "Cloudinary no confirmó la duración de la versión para Instagram" });
    tablas.publicaciones_organicas.push(pieza());
    await reclamarYCrearContenedores();
    expect(piezaDb()).toMatchObject({ estado: "lista", intentos: 1 });
    expect(llamadasMeta.some((l) => l.url.endsWith("/ig1/media"))).toBe(false);
  });

  it("pieza programada en el futuro: no se toca", async () => {
    tablas.publicaciones_organicas.push(pieza({ programada_para: enMin(15) }));
    await reclamarYCrearContenedores();
    expect(piezaDb().estado).toBe("lista");
    expect(llamadasMeta).toHaveLength(0);
  });

  it("NO reclama una pieza forzada sin la marca explícita (ni llama a Meta)", async () => {
    tablas.publicaciones_organicas.push(pieza({ control_calidad: { aprobado: false, forzado: true } }));
    await reclamarYCrearContenedores();
    expect(piezaDb().estado).toBe("lista");
    expect(llamadasMeta).toHaveLength(0);
  });

  it("sí publica la forzada cuando el admin confirmó 'Publicar de todos modos'", async () => {
    tablas.publicaciones_organicas.push(pieza({ control_calidad: { aprobado: false, forzado: true, publicarIgual: true } }));
    await reclamarYCrearContenedores();
    expect(piezaDb().estado).toBe("procesando");
  });

  it("segunda barrera: aunque la RPC vieja (sin filtros) la reclame, una forzada / sin licencia / TikTok vuelve a 'lista' sin llamar a Meta", async () => {
    rpcSinFiltros = true;
    tablas.publicaciones_organicas.push(
      pieza({ id: "forzada", control_calidad: { aprobado: false, forzado: true } }),
      pieza({ id: "musica", guion: { musica: { pista_id: "22222222-2222-4222-8222-222222222222" } } }),
      pieza({ id: "tiktok", plataforma: "tiktok" })
    );
    const r = await reclamarYCrearContenedores();
    expect(r.devueltas).toBe(3);
    expect(["forzada", "musica", "tiktok"].map((id) => piezaDb(id).estado)).toEqual(["lista", "lista", "lista"]);
    expect(llamadasMeta.some((l) => l.url.includes("/media"))).toBe(false);
  });

  it("un pista_id inválido en una pieza no bloquea la música válida de las demás", async () => {
    rpcSinFiltros = true;
    tablas.publicaciones_organicas.push(
      pieza({ id: "rara", guion: { musica: { pista_id: "basura" } } }),
      pieza({ id: "buena", guion: { musica: { pista_id: "11111111-1111-4111-8111-111111111111" } } })
    );
    await reclamarYCrearContenedores();
    expect(piezaDb("rara").estado).toBe("lista");
    expect(piezaDb("buena").estado).toBe("procesando");
  });

  it("sin cupo: vuelve a 'lista' sin crear contenedor ni gastar intentos", async () => {
    meta.cupo = { body: { data: [{ quota_usage: 50, config: { quota_total: 50 } }] } };
    tablas.publicaciones_organicas.push(pieza());
    const r = await reclamarYCrearContenedores();
    expect(r.sinCupo).toBe(1);
    expect(piezaDb()).toMatchObject({ estado: "lista", intentos: 0 });
    expect(llamadasMeta.some((l) => l.url.endsWith("/media"))).toBe(false);
  });

  it("token vencido al crear el contenedor: error 'reconexion', sin reintento, aviso en el chat", async () => {
    meta.crear = { status: 400, body: { error: { code: 190, message: "Error validating access token: raw" } } };
    tablas.publicaciones_organicas.push(pieza());
    await reclamarYCrearContenedores();
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "reconexion" });
    expect(String(piezaDb().error)).not.toContain("raw");
    expect(mensajes()).toHaveLength(1);
    expect(mensajes()[0]).toMatchObject({ asistente: "publicador", tipo_evento: "reel_publicacion_error" });
  });

  it("permiso faltante (código 10): también pide reconectar", async () => {
    meta.crear = { status: 400, body: { error: { code: 10, message: "permission" } } };
    tablas.publicaciones_organicas.push(pieza());
    await reclamarYCrearContenedores();
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "reconexion" });
  });

  it("error pasajero: vuelve a 'lista' sumando un intento; al llegar al tope pasa a error", async () => {
    meta.crear = { status: 500, body: { error: { code: 2, is_transient: true } } };
    tablas.publicaciones_organicas.push(pieza());
    await reclamarYCrearContenedores();
    expect(piezaDb()).toMatchObject({ estado: "lista", intentos: 1 });

    piezaDb().intentos = MAX_INTENTOS_TRANSITORIOS - 1;
    await reclamarYCrearContenedores();
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "meta_rechazo" });
  });

  it("Meta rechaza el video: error sin mensaje crudo, registrarError con el detalle técnico", async () => {
    meta.crear = { status: 400, body: { error: { code: 100, message: "Invalid video_url RAW" } } };
    tablas.publicaciones_organicas.push(pieza());
    await reclamarYCrearContenedores();
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "meta_rechazo" });
    expect(String(piezaDb().error)).not.toContain("RAW");
    expect(registrarErrorMock).toHaveBeenCalledWith(expect.objectContaining({ origen: "publicador_organico", detalleTecnico: expect.stringContaining("RAW") }));
  });

  it("si la RPC falla, no toca nada y registra el error", async () => {
    rpcFalla = true;
    tablas.publicaciones_organicas.push(pieza());
    await reclamarYCrearContenedores();
    expect(piezaDb().estado).toBe("lista");
    expect(registrarErrorMock).toHaveBeenCalled();
  });
});

describe("procesando → publicada", () => {
  it("FINISHED: media_publish, guarda ig_media_id y permalink, avisa 'publicado' con el link", async () => {
    tablas.publicaciones_organicas.push(pieza({ estado: "procesando", ig_container_id: "cont1" }));
    const r = await procesarContenedores();
    expect(r.publicadas).toBe(1);
    expect(piezaDb()).toMatchObject({ estado: "publicada", ig_media_id: "media1", permalink: "https://www.instagram.com/reel/abc/" });
    const publish = llamadasMeta.find((l) => l.url.includes("/media_publish"));
    expect(publish?.body).toMatchObject({ creation_id: "cont1" });
    expect(mensajes()[0]).toMatchObject({ asistente: "publicador", tipo_evento: "reel_publicado" });
    expect(JSON.stringify(mensajes()[0].contenido)).toContain("https://www.instagram.com/reel/abc/");
  });

  it("IN_PROGRESS: espera sin tocar la pieza ni su actualizado_en", async () => {
    meta.estado = { body: { status_code: "IN_PROGRESS" } };
    const antes = haceMin(5);
    tablas.publicaciones_organicas.push(pieza({ estado: "procesando", ig_container_id: "cont1", actualizado_en: antes }));
    const r = await procesarContenedores();
    expect(r.esperando).toBe(1);
    expect(piezaDb()).toMatchObject({ estado: "procesando", actualizado_en: antes });
    expect(llamadasMeta.some((l) => l.url.includes("/media_publish"))).toBe(false);
  });

  it("ERROR/EXPIRED: pasa a error, nunca publica", async () => {
    meta.estado = { body: { status_code: "ERROR" } };
    tablas.publicaciones_organicas.push(pieza({ estado: "procesando", ig_container_id: "cont1" }));
    await procesarContenedores();
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "meta_rechazo" });
    expect(llamadasMeta.some((l) => l.url.includes("/media_publish"))).toBe(false);
  });

  it("falla de red en media_publish: error 'revisar_publicacion', sin reintento", async () => {
    meta.publicar = () => {
      throw new Error("socket hang up");
    };
    tablas.publicaciones_organicas.push(pieza({ estado: "procesando", ig_container_id: "cont1" }));
    await procesarContenedores();
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "revisar_publicacion" });
    await procesarContenedores();
    expect(llamadasMeta.filter((l) => l.url.includes("/media_publish"))).toHaveLength(1);
  });

  it("si el permalink falla después de publicar, igual queda publicada (nunca 'error')", async () => {
    meta.permalink = () => {
      throw new Error("timeout");
    };
    tablas.publicaciones_organicas.push(pieza({ estado: "procesando", ig_container_id: "cont1" }));
    await procesarContenedores();
    expect(piezaDb()).toMatchObject({ estado: "publicada", ig_media_id: "media1", permalink: null });
  });
});

describe("atascadas y vencidas", () => {
  it("publicando/procesando > 30 min → error 'revisar_publicacion' sin reintento; renderizando > 30 min → aprobada", async () => {
    tablas.publicaciones_organicas.push(
      pieza({ id: "pub", estado: "publicando", actualizado_en: haceMin(31) }),
      pieza({ id: "proc", estado: "procesando", ig_container_id: "c", actualizado_en: haceMin(31) }),
      pieza({ id: "rend", estado: "renderizando", actualizado_en: haceMin(31), programada_para: enMin(60) }),
      pieza({ id: "reciente", estado: "procesando", ig_container_id: "c2", actualizado_en: haceMin(10) })
    );
    const r = await rescatarAtascadas();
    expect(r).toEqual({ renderizandoDevueltas: 1, publicacionesARevisar: 2 });
    expect(piezaDb("pub")).toMatchObject({ estado: "error", tipo_error: "revisar_publicacion" });
    expect(piezaDb("proc")).toMatchObject({ estado: "error", tipo_error: "revisar_publicacion" });
    expect(piezaDb("rend").estado).toBe("aprobada");
    expect(piezaDb("reciente").estado).toBe("procesando");
    expect(mensajes().filter((m) => m.tipo_evento === "reel_publicacion_error")).toHaveLength(2);
  });

  it("pieza sin video a la que se le pasó la hora: vencida + aviso 'vencido' una sola vez", async () => {
    tablas.publicaciones_organicas.push(pieza({ estado: "aprobada", url_video: null }));
    expect(await vencerPiezasSinVideo()).toBe(1);
    expect(piezaDb()).toMatchObject({ estado: "vencida", estado_antes_de_vencer: "aprobada" });
    expect(mensajes()).toHaveLength(1);
    expect(mensajes()[0]).toMatchObject({ asistente: "publicador", tipo_evento: "reel_vencido" });
  });

  it("'lista' bloqueada (forzada sin confirmar): avisa una sola vez aunque el cron corra varias veces, y sigue en 'lista'", async () => {
    tablas.publicaciones_organicas.push(pieza({ control_calidad: { aprobado: false, forzado: true } }));
    await avisarListasBloqueadas();
    await avisarListasBloqueadas();
    expect(mensajes()).toHaveLength(1);
    expect(mensajes()[0]).toMatchObject({ tipo_evento: "reel_vencido" });
    expect(piezaDb().estado).toBe("lista");
  });
});

describe("protección contra publicar piezas viejas (ventana de 2 h)", () => {
  it("pieza con 1 h de retraso: se publica normal", async () => {
    tablas.publicaciones_organicas.push(pieza({ programada_para: haceMin(60) }));
    await ejecutarPublicadorOrganico();
    expect(piezaDb().estado).toBe("procesando");
  });

  it("pieza con 3 h de retraso: pasa a vencida (estado previo 'lista'), sin llamar a Meta, con aviso 'Publicar ahora'", async () => {
    tablas.publicaciones_organicas.push(pieza({ programada_para: haceMin(180) }));
    const r = await ejecutarPublicadorOrganico();
    expect(r.atrasadas).toBe(1);
    expect(piezaDb()).toMatchObject({ estado: "vencida", estado_antes_de_vencer: "lista" });
    expect(llamadasMeta).toHaveLength(0);
    expect(mensajes()).toHaveLength(1);
    expect(mensajes()[0]).toMatchObject({ asistente: "publicador", tipo_evento: "reel_vencido" });
    expect(JSON.stringify(mensajes()[0].contenido)).toContain("/contenido/p1");
  });

  it("primera activación (caso real de staging): piezas en 'lista' de días anteriores nunca crean contenedores", async () => {
    tablas.publicaciones_organicas.push(
      pieza({ id: "nov15", programada_para: haceMin(3 * 24 * 60) }),
      pieza({ id: "nov16", programada_para: haceMin(2 * 24 * 60) })
    );
    await ejecutarPublicadorOrganico();
    expect(["nov15", "nov16"].map((id) => piezaDb(id).estado)).toEqual(["vencida", "vencida"]);
    expect(llamadasMeta.some((l) => l.url.endsWith("/media"))).toBe(false);
  });

  it("respaldo: aunque el paso de vencer no corra, la RPC nunca reclama fuera de la ventana", async () => {
    tablas.publicaciones_organicas.push(pieza({ programada_para: haceMin(180) }));
    const r = await reclamarYCrearContenedores();
    expect(r.reclamadas).toBe(0);
    expect(piezaDb().estado).toBe("lista");
  });

  it("TikTok atrasada: se vence igual, pero sin aviso del Publicador de Instagram", async () => {
    tablas.publicaciones_organicas.push(pieza({ plataforma: "tiktok", programada_para: haceMin(180) }));
    expect(await vencerListasAtrasadas()).toBe(1);
    expect(piezaDb().estado).toBe("vencida");
    expect(mensajes()).toHaveLength(0);
  });
});

describe("una vuelta completa en dos corridas", () => {
  it("corrida 1 crea el contenedor, corrida 2 publica -- y una tercera no vuelve a publicar", async () => {
    tablas.publicaciones_organicas.push(pieza());
    await ejecutarPublicadorOrganico();
    expect(piezaDb().estado).toBe("procesando");
    await ejecutarPublicadorOrganico();
    expect(piezaDb().estado).toBe("publicada");
    await ejecutarPublicadorOrganico();
    expect(llamadasMeta.filter((l) => l.url.includes("/media_publish"))).toHaveLength(1);
    expect(llamadasMeta.filter((l) => l.url.endsWith("/ig1/media"))).toHaveLength(1);
  });
});

describe("cliente que baja a Arranque con reels programados: quedan en pausa", () => {
  const bajarAArranque = () => Object.assign(tablas.usuarios[0], { plan: "arranque", fecha_vencimiento: null });

  it("no se publica nada ni se toca Meta; la pieza sigue en 'lista' y llega UN aviso por cliente (aunque tenga 2 reels)", async () => {
    bajarAArranque();
    tablas.publicaciones_organicas.push(pieza({ id: "p1" }), pieza({ id: "p2", programada_para: haceMin(3) }));
    await ejecutarPublicadorOrganico();
    expect(piezaDb("p1").estado).toBe("lista");
    expect(piezaDb("p2").estado).toBe("lista");
    expect(llamadasMeta).toEqual([]);
    const avisos = mensajes().filter((m) => String((m.contenido as { texto?: string }).texto).startsWith("Tus reels programados están en pausa"));
    expect(avisos).toHaveLength(1);
    expect((avisos[0].contenido as { texto: string }).texto).toMatch(/Contenido está incluido en Crecimiento y Escala/);
    // La siguiente vuelta no repite el aviso el mismo día.
    await ejecutarPublicadorOrganico();
    expect(mensajes().filter((m) => String((m.contenido as { texto?: string }).texto).startsWith("Tus reels programados"))).toHaveLength(1);
  });

  it("aunque la base todavía tenga la RPC vieja (sin el filtro de plan), el código la devuelve a 'lista' sin tocar Meta", async () => {
    bajarAArranque();
    rpcSinFiltros = true;
    tablas.publicaciones_organicas.push(pieza());
    const r = await reclamarYCrearContenedores();
    expect(r.enPausaPorPlan).toBe(1);
    expect(piezaDb("p1").estado).toBe("lista");
    expect(llamadasMeta).toEqual([]);
  });

  it("se reanuda sola si vuelve a subir de plan (dentro de las 2 h): la siguiente vuelta la publica", async () => {
    bajarAArranque();
    tablas.publicaciones_organicas.push(pieza());
    await ejecutarPublicadorOrganico();
    expect(piezaDb("p1").estado).toBe("lista");
    Object.assign(tablas.usuarios[0], { plan: "crecimiento", fecha_vencimiento: enMin(60 * 24 * 30) });
    await ejecutarPublicadorOrganico(); // crea el contenedor
    await ejecutarPublicadorOrganico(); // FINISHED -> publica
    expect(piezaDb("p1").estado).toBe("publicada");
  });

  it("plan vencido (Escala con fecha pasada) también pausa; prueba gratis vigente publica", async () => {
    Object.assign(tablas.usuarios[0], { fecha_vencimiento: haceMin(60) });
    tablas.publicaciones_organicas.push(pieza());
    await ejecutarPublicadorOrganico();
    expect(piezaDb("p1").estado).toBe("lista");
    expect(llamadasMeta).toEqual([]);
    Object.assign(tablas.usuarios[0], { activo: false, en_trial: true, trial_termina_en: enMin(60 * 24 * 5) });
    await ejecutarPublicadorOrganico();
    expect(piezaDb("p1").estado).not.toBe("lista");
  });

  it("si su hora ya pasó más de 2 h, queda vencida como siempre (no se publica al volver a subir de plan)", async () => {
    bajarAArranque();
    tablas.publicaciones_organicas.push(pieza({ programada_para: haceMin(3 * 60) }));
    await ejecutarPublicadorOrganico();
    expect(piezaDb("p1").estado).toBe("vencida");
    expect(llamadasMeta).toEqual([]);
  });
});

describe("cliente sin Meta conectada (nunca la conectó o usó 'Desconectar Meta'): reels en pausa", () => {
  const desconectar = () => Object.assign(tablas.usuarios[0], { meta_access_token: null, meta_page_id: null });

  it("no se publica ni se toca Meta; queda en 'lista' con un aviso para conectar Meta; al reconectar se publica sola", async () => {
    desconectar();
    tablas.publicaciones_organicas.push(pieza());
    await ejecutarPublicadorOrganico();
    expect(piezaDb("p1").estado).toBe("lista");
    expect(llamadasMeta).toEqual([]);
    const avisos = mensajes().filter((m) => String((m.contenido as { texto?: string }).texto).includes("tu cuenta de Meta no está conectada"));
    expect(avisos).toHaveLength(1);
    Object.assign(tablas.usuarios[0], { meta_access_token: "tok", meta_page_id: "page1" });
    await ejecutarPublicadorOrganico();
    await ejecutarPublicadorOrganico();
    expect(piezaDb("p1").estado).toBe("publicada");
  });

  it("con la RPC vieja, el código la devuelve a 'lista' (antes la marcaba como error de reconexión)", async () => {
    desconectar();
    rpcSinFiltros = true;
    tablas.publicaciones_organicas.push(pieza());
    const r = await reclamarYCrearContenedores();
    expect(r.enPausaPorMeta).toBe(1);
    expect(piezaDb("p1").estado).toBe("lista");
    expect(llamadasMeta).toEqual([]);
  });
});

describe("portada propia del reel (cover_url)", () => {
  const PORTADA = "https://res.cloudinary.com/demo/image/upload/v1/quiubot_portadas/portada_p1.jpg";
  const creaciones = () => llamadasMeta.filter((l) => l.url.endsWith("/media")).map((l) => l.body as Record<string, unknown>);

  it("con portada: el contenedor REELS lleva cover_url; sin portada, no lleva el parámetro", async () => {
    tablas.publicaciones_organicas.push(pieza({ portada_url: PORTADA }), pieza({ id: "p2" }));
    await reclamarYCrearContenedores();
    const [conPortada, sinPortada] = creaciones();
    expect(conPortada).toMatchObject({ media_type: "REELS", cover_url: PORTADA });
    expect(sinPortada).not.toHaveProperty("cover_url");
    expect(sinPortada).not.toHaveProperty("thumb_offset");
  });

  it("Instagram rechaza el contenedor con portada: se crea otro sin portada, la pieza sigue y queda marcada", async () => {
    crearEnOrden = [{ status: 400, body: { error: { code: 100, message: "Invalid cover_url" } } }, { body: { id: "cont2" } }];
    tablas.publicaciones_organicas.push(pieza({ portada_url: PORTADA }));
    const r = await reclamarYCrearContenedores();
    expect(r.contenedores).toBe(1);
    const [primero, segundo] = creaciones();
    expect(primero).toHaveProperty("cover_url", PORTADA);
    expect(segundo).not.toHaveProperty("cover_url");
    expect(piezaDb()).toMatchObject({ estado: "procesando", ig_container_id: "cont2", portada_omitida: true });
    expect(registrarErrorMock).toHaveBeenCalledWith(expect.objectContaining({ paso: "portada_rechazada", detalleTecnico: expect.stringContaining("cover_url") }));
  });

  it("si sin portada también falla, es el error de siempre (el video es el problema)", async () => {
    crearEnOrden = [{ status: 400, body: { error: { code: 100, message: "uno" } } }, { status: 400, body: { error: { code: 100, message: "dos" } } }];
    tablas.publicaciones_organicas.push(pieza({ portada_url: PORTADA }));
    await reclamarYCrearContenedores();
    expect(creaciones()).toHaveLength(2);
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "meta_rechazo" });
  });

  it("error pasajero o de permisos: no se quita la portada (no es culpa de ella)", async () => {
    meta.crear = { status: 500, body: { error: { code: 2, message: "temporal" } } };
    tablas.publicaciones_organicas.push(pieza({ portada_url: PORTADA }));
    await reclamarYCrearContenedores();
    expect(creaciones()).toHaveLength(1);
    expect(piezaDb()).toMatchObject({ estado: "lista" });
    expect(piezaDb().portada_omitida).toBeUndefined();
  });

  it("una portada ya rechazada no se vuelve a mandar", async () => {
    tablas.publicaciones_organicas.push(pieza({ portada_url: PORTADA, portada_omitida: true }));
    await reclamarYCrearContenedores();
    expect(creaciones()[0]).not.toHaveProperty("cover_url");
  });

  it("el contenedor con portada queda en ERROR: se rehace sin portada y se publica en la vuelta siguiente; si vuelve a fallar, error", async () => {
    meta.estado = { body: { status_code: "ERROR" } };
    meta.crear = { body: { id: "cont2" } };
    tablas.publicaciones_organicas.push(pieza({ estado: "procesando", ig_container_id: "cont1", portada_url: PORTADA }));
    const r = await procesarContenedores();
    expect(r.esperando).toBe(1);
    expect(creaciones()[0]).not.toHaveProperty("cover_url");
    expect(piezaDb()).toMatchObject({ estado: "procesando", ig_container_id: "cont2", portada_omitida: true });
    expect(llamadasMeta.some((l) => l.url.includes("/media_publish"))).toBe(false);
    // Vuelta siguiente: el nuevo también falla -> error de siempre (sin tercer intento).
    await procesarContenedores();
    expect(piezaDb()).toMatchObject({ estado: "error", tipo_error: "meta_rechazo" });
    expect(creaciones()).toHaveLength(1);
    // Y si en cambio queda listo, se publica normal.
    tablas.publicaciones_organicas.push(pieza({ id: "p3", estado: "procesando", ig_container_id: "cont3", portada_url: PORTADA, portada_omitida: true }));
    meta.estado = { body: { status_code: "FINISHED" } };
    expect((await procesarContenedores()).publicadas).toBe(1);
  });
});
