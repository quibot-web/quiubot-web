"use client";

import { asegurarDuracionDelRender } from "./duracionDelRender";
import { OPCIONES_CODIFICACION_REEL, TAMANO_MAXIMO_VIDEO_BYTES } from "@/video/configRender";
import { erroresQCIlustrado, momentosControlIlustrado } from "@/app/lib/videoOrganico/controlCalidadIlustrado";
import { useNombreNavegador } from "@/app/lib/useNavegador";
import { useEffect, useRef, useState, useCallback } from "react";
import type { PublicacionOrganica } from "@/app/lib/contenido";
import type { Guion } from "@/video/guion.schema";
import type { MediosResueltos } from "@/video/escenas/tipos";
import {
  analizarConPlazo,
  PLAZO_ANALISIS_CALIDAD_MS,
  extraerCuadrosClave,
  audioEstaEnSilencio,
  encontrarSilenciosLargos,
  erroresDesdeQC,
  esSoloProblemaDePausas,
  ejecutarControlDeCalidadConReintentos,
  controlarVozDelVideo,
  type ClasificacionQC,
} from "@/app/lib/videoOrganico/controlCalidadCliente";


// Commit 4c del plan -- render en cola y subida. Vive en el calendario
// (no en la revisión): "apenas se aprueba una pieza, entra sola a la
// cola... mientras la marca sigue revisando las demás" -- el
// calendario es la única pantalla que ve "las demás" a la vez.
//
// Una pieza a la vez, nunca en paralelo (el spike del commit 1 ya
// confirmó que el render en sí sobrevive bien a que la pestaña se
// minimice/congele, pero igual solo un render corre por vez acá).

type FaseCola = "esperando" | "renderizando" | "control_calidad" | "subiendo" | "reintentar_subida" | "lista" | "error";

interface EstadoPiezaCola {
  fase: FaseCola;
  progreso: number; // 0-100, solo durante "renderizando"
  blobPendiente?: Blob;
  errorMsg?: string;
}

const LICENCIA_REMOTION = "free-license";


export default function ColaDeRender({
  piezasAprobadas,
  onPiezaLista,
}: {
  // Piezas con estado "aprobada" (todavía sin video) del calendario
  // actual -- el padre las filtra, este componente no vuelve a pedir
  // el calendario completo.
  piezasAprobadas: PublicacionOrganica[];
  onPiezaLista: () => void;
}) {
  const [estados, setEstados] = useState<Record<string, EstadoPiezaCola>>({});
  const [procesando, setProcesando] = useState(false);
  // Commit 4d (avisos): el spike del commit 1 ya midió que un render
  // real sobrevive congelado sin romperse (~2-4s de atraso, no los
  // 10s completos) -- esto solo AVISA en vivo cuando la pestaña
  // realmente pasó a segundo plano mientras se está procesando, en vez
  // de un texto fijo que no reacciona a lo que está pasando de verdad.
  const [pestanaOculta, setPestanaOculta] = useState(() => typeof document !== "undefined" && document.visibilityState === "hidden");
  // Medido con el primer render real de esta sesión -- nunca un número
  // fijo (pedido explícito del plan). Antes de tener una medición real
  // no se muestra ningún tiempo estimado.
  const [segundosPorSegundoDeVideo, setSegundosPorSegundoDeVideo] = useState<number | null>(null);
  // La pestaña (o la ventana, tapada o minimizada) estuvo oculta mientras se
  // preparaba un video: Chrome lo frena muchísimo (medido 30 nov 2026: a la
  // vista 2,4x; oculta, más de 60x). Se le explica al volver.
  const [estuvoOculta, setEstuvoOculta] = useState(false);
  // Qué navegador renderiza (Safari y Chrome rinden distinto).
  const navegador = useNombreNavegador() ?? "este navegador";
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const procesandoRef = useRef(false);

  const actualizarEstado = useCallback((id: string, parcial: Partial<EstadoPiezaCola>) => {
    setEstados((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { fase: "esperando", progreso: 0 }), ...parcial } }));
  }, []);

  async function subirBlob(id: string, blob: Blob): Promise<"ok" | "reintentable" | "error"> {
    const formData = new FormData();
    formData.set("archivo", blob, "reel.mp4");
    try {
      const res = await fetch(`/api/contenido/${id}/video-listo`, { method: "POST", body: formData });
      if (res.ok) return "ok";
      const data = await res.json().catch(() => ({}));
      return data?.reintentable ? "reintentable" : "error";
    } catch {
      return "reintentable";
    }
  }

  // Mismo control de calidad que el arnés admin (código + silencio
  // real del audio YA MEZCLADO -- el mismo blob que se sube al álbum,
  // voz+música, nunca solo la voz -- + visión). Esta función SOLO
  // corre el chequeo y clasifica: la recompactación y el re-render
  // viven en el loop de renderizarYSubir(), igual que el arnés admin.
  //
  // Bug real (ronda M, probado en staging): antes esta función
  // recompactaba UNA vez acá adentro y nunca volvía a revisar el
  // resultado -- un silencio de 0.78s en la unión marca->CTA pasó
  // igual al álbum porque "recompactado" se trataba como aprobado sin
  // verificarlo. El arnés admin SIEMPRE vuelve a correr el control de
  // calidad después de recompactar (hasta MAX_REINTENTOS_QC veces) --
  // acá ahora es igual.
  // duracionS: la duración REAL del video recién renderizado (antes se
  // usaba la suma estimada por la IA -- 16 s en un reel de 23,7 s: la
  // "mitad" y el "final" no eran ni la mitad ni el final).
  // ilustrado: el render fue el reel ilustrado -> control propio.
  async function correrControlDeCalidad(blob: Blob, guionActual: Guion, duracionS: number, ilustrado: boolean, piezaId: string): Promise<ClasificacionQC> {
    // La voz primero: si un arranque llegó cortado o corrido, se vuelve a renderizar.
    const voz = await controlarVozDelVideo({ blob, guion: guionActual, piezaId });
    if (voz.errorCuenta) return { tipo: "rechazado", hallazgos: [voz.errorCuenta] };
    if (voz.hallazgos.length > 0) return { tipo: "voz", hallazgos: voz.hallazgos };
    const momentos: { etiqueta: string; segundo: number; esperado?: string }[] =
      ilustrado && guionActual.ilustrado && guionActual.tiemposRender && guionActual.palabrasPorEscena && guionActual.segmentosAudio
        ? momentosControlIlustrado({ tiemposRender: guionActual.tiemposRender, palabrasPorEscena: guionActual.palabrasPorEscena, segmentosAudio: guionActual.segmentosAudio }, guionActual.ilustrado, guionActual.fps)
        : [
            { etiqueta: "inicio", segundo: 0.1 },
            { etiqueta: "mitad", segundo: duracionS / 2 },
            { etiqueta: "final", segundo: Math.max(duracionS - 0.2, 0) },
          ];
    const esIlustrado = momentos.some((m) => m.esperado !== undefined);
    const cuadros = await extraerCuadrosClave(blob, duracionS, momentos, () => {});
    const cuadrosConImagen = cuadros
      .filter((c): c is { etiqueta: string; dataUrl: string } => typeof c.dataUrl === "string")
      .map((c) => ({ ...c, esperado: momentos.find((m) => m.etiqueta === c.etiqueta)?.esperado }));

    const [silencio, silenciosLargos, visionRes] = await Promise.all([
      audioEstaEnSilencio(blob),
      encontrarSilenciosLargos(blob),
      cuadrosConImagen.length > 0
        ? fetch(`/api/contenido/${piezaId}/control-calidad`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(esIlustrado ? { tipo: "ilustrado", cuadros: cuadrosConImagen } : { cuadros: cuadrosConImagen }),
          })
            .then(async (r) => {
              if (r.ok) return r.json();
              const d = await r.json().catch(() => ({}));
              // Sin créditos / llave inválida: aviso claro al cliente.
              return { hallazgos: [], errorCuenta: typeof d?.codigo === "string" && d.codigo.startsWith("openai_") ? (d.error as string) : undefined };
            })
            .catch(() => ({ hallazgos: [] }))
        : Promise.resolve({ hallazgos: [] }),
    ]);
    if (visionRes.errorCuenta) return { tipo: "rechazado", hallazgos: [visionRes.errorCuenta] };
    if (esIlustrado) {
      // Estricto: si la visión no respondió, cada cuadro cuenta como no revisado.
      const erroresVision = erroresQCIlustrado(visionRes.hallazgos, cuadrosConImagen.map((c) => c.etiqueta));
      const erroresAudio = erroresDesdeQC([], silencio, silenciosLargos);
      if (erroresVision.length === 0 && erroresAudio.length === 0) return { tipo: "aprobado" };
      if (erroresVision.length === 0 && esSoloProblemaDePausas([], silencio, silenciosLargos)) return { tipo: "pausas" };
      return { tipo: "rechazado", hallazgos: [...erroresVision, ...erroresAudio] };
    }
    const hallazgos = (visionRes.hallazgos ?? []) as Parameters<typeof erroresDesdeQC>[0];

    const errores = erroresDesdeQC(hallazgos, silencio, silenciosLargos);
    if (errores.length === 0) return { tipo: "aprobado" };
    if (esSoloProblemaDePausas(hallazgos, silencio, silenciosLargos)) return { tipo: "pausas" };
    return { tipo: "rechazado", hallazgos: errores };
  }

  const renderizarYSubir = useCallback(
    async (pieza: PublicacionOrganica) => {
      // Claim atómico -- si otra pestaña ya la tomó, se salta sin error.
      const claim = await fetch(`/api/contenido/${pieza.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "iniciar_render" }),
      });
      if (!claim.ok) return;

      actualizarEstado(pieza.id, { fase: "renderizando", progreso: 0 });

      try {
        const detalleRes = await fetch(`/api/contenido/${pieza.id}`);
        const detalle = await detalleRes.json();
        let guion = detalle.pieza.guion as Guion;
        const medios = (detalle.medios ?? {}) as MediosResueltos;
        // Causa real de un reel publicado en silencio total: acá
        // siempre se mandaba null, sin importar qué pista_id tuviera
        // el guion -- GET /api/contenido/[id] ya resuelve la URL real.
        const pistaUrl = (detalle.pistaUrl ?? null) as string | null;
        const esPiezaConVoz = !!guion.vozUrl;
        const controlCalidadActual = detalle.pieza.control_calidad as { crudo?: unknown; forzarSinCalidad?: boolean } | null;

        const { canRenderMediaOnWeb, renderMediaOnWeb } = await import("@remotion/web-renderer");

        const check = await canRenderMediaOnWeb({ width: 1080, height: 1920, container: "mp4", videoCodec: "h264", audioCodec: "aac", videoBitrate: OPCIONES_CODIFICACION_REEL.videoBitrate });
        if (!check.canRender) {
          actualizarEstado(pieza.id, { fase: "error", errorMsg: "Este navegador no puede preparar videos acá. Abre Quiubot desde un computador con Chrome." });
          return;
        }

        // Respaldo del reel ilustrado (staging 23 nov 2026): si falla en el
        // navegador, esta pieza se renderiza con su estilo de siempre
        // (Noche / Color pleno / Foto) y el motivo queda en errores. Una
        // vez que falló, los re-renders del control de calidad de esta
        // misma pasada ya no lo intentan. La pieza nunca queda trabada.
        let ilustradoDesactivado = false;
        // Del último render: duración REAL del video y si fue el ilustrado
        // (el control de calidad muestrea con esto).
        let ultimaDuracionS = 0;
        let ultimoFueIlustrado = false;

        async function renderizar(component: React.ComponentType<Record<string, unknown>>, durationInFrames: number, defaultProps: Record<string, unknown>, fps: number): Promise<Blob> {
          const resultado = await renderMediaOnWeb({
            composition: { id: `cola-${pieza.id}`, component, durationInFrames, fps, width: 1080, height: 1920, defaultProps },
            inputProps: defaultProps,
            container: "mp4",
            videoCodec: "h264",
            audioCodec: "aac",
            ...OPCIONES_CODIFICACION_REEL,
            licenseKey: LICENCIA_REMOTION,
            onProgress: (p: { progress: number }) => actualizarEstado(pieza.id, { progreso: Math.round((p.progress ?? 0) * 100) }),
          });
          return resultado.getBlob();
        }

        async function renderizarConGuion(guionARenderizar: Guion): Promise<{ blob: Blob; duracionS: number }> {
          const inicio = performance.now();
          const medir = (blob: Blob, duracionS: number, ilustrado = false) => {
            setSegundosPorSegundoDeVideo((performance.now() - inicio) / 1000 / Math.max(duracionS, 1));
            ultimaDuracionS = duracionS;
            ultimoFueIlustrado = ilustrado;
            return { blob, duracionS };
          };
          // Reel ilustrado (fase 2): solo si el guion trae plan (cuentas de
          // REELS_ILUSTRADOS_EMAILS); si no, el reel con estilo de siempre.
          const { propsReelIlustradoDesdeGuion } = await import("@/video/ilustrado/desdeGuion");
          const propsIlustrado = esPiezaConVoz && !ilustradoDesactivado ? propsReelIlustradoDesdeGuion(guionARenderizar, medios, pistaUrl) : null;
          if (propsIlustrado) {
            const { ReelIlustrado, duracionReelIlustrado } = await import("@/video/ilustrado/ReelIlustrado");
            const durationInFrames = duracionReelIlustrado(propsIlustrado);
            try {
              const blob = await renderizar(ReelIlustrado as unknown as React.ComponentType<Record<string, unknown>>, durationInFrames, propsIlustrado as unknown as Record<string, unknown>, guionARenderizar.fps);
              return medir(blob, durationInFrames / guionARenderizar.fps, true);
            } catch (err) {
              ilustradoDesactivado = true;
              const motivo = err instanceof Error ? err.message : String(err);
              await fetch(`/api/contenido/${pieza.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ accion: "registrar_respaldo_ilustrado", motivo, navegador: navigator.userAgent }),
              }).catch(() => undefined);
              actualizarEstado(pieza.id, { progreso: 0 });
            }
          }
          if (esPiezaConVoz) {
            const { ReelAutomatico, duracionReelAutomaticoEnCuadros } = await import("@/video/visuales/ReelAutomatico");
            const defaultProps = { guion: guionARenderizar, medios, pistaMusicaUrl: pistaUrl, mostrarZonaSegura: false };
            const cuadros = duracionReelAutomaticoEnCuadros(guionARenderizar);
            const blob = await renderizar(ReelAutomatico as unknown as React.ComponentType<Record<string, unknown>>, cuadros, defaultProps, guionARenderizar.fps);
            return medir(blob, cuadros / guionARenderizar.fps);
          }
          const { Composicion, duracionEnCuadros } = await import("@/video/Composicion");
          const defaultProps = { guion: guionARenderizar, medios, pistaUrl, mostrarZonaSegura: false };
          const cuadros = duracionEnCuadros(guionARenderizar);
          const blob = await renderizar(Composicion as unknown as React.ComponentType<Record<string, unknown>>, cuadros, defaultProps, guionARenderizar.fps);
          return medir(blob, cuadros / guionARenderizar.fps);
        }

        let { blob } = await renderizarConGuion(guion);

        // Paso 3 del plan de integración: mismo control de calidad
        // (código + silencio real + visión) que ya prueba el arnés
        // admin, antes de subir al álbum. "forzarSinCalidad" (ver
        // PATCH "forzar_sin_calidad") salta este gate a propósito --
        // nunca se trata como una aprobación real, control_calidad
        // queda con aprobado:false de todos modos.
        if (esPiezaConVoz && !controlCalidadActual?.forzarSinCalidad) {
          actualizarEstado(pieza.id, { fase: "control_calidad" });

          // ejecutarControlDeCalidadConReintentos() es el MISMO loop
          // que el arnés admin ya probó en staging: cada recompactación
          // vuelve a renderizar Y a correr el control de calidad de
          // nuevo antes de aceptar el resultado -- ver el comentario en
          // controlCalidadCliente.ts sobre el bug real de esta ronda.
          // El plazo es solo para cada análisis (con un reintento con más
          // plazo); los re-renders del ciclo tienen su propia barra.
          const resultadoLoop = await ejecutarControlDeCalidadConReintentos<Guion, Blob>({
              blobInicial: blob,
              guionInicial: guion,
              crudo: controlCalidadActual?.crudo,
              correrQC: (b, g) => analizarConPlazo(() => correrControlDeCalidad(b, g, ultimaDuracionS, ultimoFueIlustrado, pieza.id), PLAZO_ANALISIS_CALIDAD_MS, () => actualizarEstado(pieza.id, { fase: "control_calidad" })),
              recompactar: async (g, crudo, limites) => {
                const resRecompactar = await fetch(`/api/contenido/${pieza.id}/recompactar`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ guion: g, crudo, ...limites }),
                }).catch(() => null);
                if (!resRecompactar?.ok) return null;
                const data = await resRecompactar.json();
                const guionRecompactado = data.guion as Guion;
                await fetch(`/api/contenido/${pieza.id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ accion: "guardar_calidad", guion: guionRecompactado }),
                });
                return guionRecompactado;
              },
              rerenderizar: async (g) => {
                actualizarEstado(pieza.id, { fase: "renderizando", progreso: 0 });
                const nuevo = (await renderizarConGuion(g)).blob;
                actualizarEstado(pieza.id, { fase: "control_calidad" });
                return nuevo;
              },
            });

          guion = resultadoLoop.guion;
          blob = resultadoLoop.blob;

          if (!resultadoLoop.aprobado) {
            await fetch(`/api/contenido/${pieza.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ accion: "guardar_calidad", estado: "error", control_calidad: { aprobado: false, forzado: false, hallazgos: resultadoLoop.hallazgos } }),
            });
            actualizarEstado(pieza.id, { fase: "error", errorMsg: `El control de calidad rechazó este reel: ${resultadoLoop.hallazgos[0] ?? "revísalo en la pieza."}` });
            return;
          }

          await fetch(`/api/contenido/${pieza.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accion: "guardar_calidad", control_calidad: { aprobado: true } }),
          });
        } else if (esPiezaConVoz) {
          await fetch(`/api/contenido/${pieza.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accion: "guardar_calidad", control_calidad: { ...controlCalidadActual, aprobado: false, forzado: true } }),
          });
        }

        // Portada automática (reel ilustrado, cuentas de la lista): se
        // dibuja con el mismo kit y se sube ANTES del video (así el
        // publicador nunca toma la pieza sin ella). Si falla, el reel sigue
        // y se publica con la portada por defecto de Instagram.
        if (ultimoFueIlustrado) {
          const { generarYSubirPortada } = await import("./portadaCliente");
          const portada = await generarYSubirPortada(pieza.id, guion);
          if (!portada.ok) console.warn("Portada automática:", portada.error);
        }

        // La imagen y el audio miden lo del guion (±0,3 s) antes de subir:
        // si no, otro render; si vuelve a fallar, error claro.
        const duracion = await asegurarDuracionDelRender(blob, ultimaDuracionS, async () => {
          actualizarEstado(pieza.id, { fase: "renderizando", progreso: 0 });
          return (await renderizarConGuion(guion)).blob;
        });
        if (!duracion.ok) {
          actualizarEstado(pieza.id, { fase: "error", errorMsg: duracion.motivo });
          return;
        }
        blob = duracion.blob;

        actualizarEstado(pieza.id, { fase: "subiendo", progreso: 100 });
        // Por encima del límite de next.config (proxyClientMaxBodySize 25mb)
        // Next.js no rechaza: TRUNCA el video en silencio. Mejor no subirlo
        // y decir por qué.
        if (blob.size > TAMANO_MAXIMO_VIDEO_BYTES) {
          actualizarEstado(pieza.id, { fase: "error", errorMsg: `El video pesa ${(blob.size / 1048576).toFixed(1)} MB y el máximo para subirlo es ${TAMANO_MAXIMO_VIDEO_BYTES / 1048576} MB. Acorta la idea del reel y vuelve a generarlo.` });
          return;
        }
        const resultadoSubida = await subirBlob(pieza.id, blob);

        if (resultadoSubida === "ok") {
          actualizarEstado(pieza.id, { fase: "lista" });
          onPiezaLista();
        } else if (resultadoSubida === "reintentable") {
          // El blob se queda en memoria -- "Reintentar subida" lo
          // reenvía sin volver a renderizar.
          actualizarEstado(pieza.id, { fase: "reintentar_subida", blobPendiente: blob });
        } else {
          actualizarEstado(pieza.id, { fase: "error", errorMsg: "No se pudo subir el video después de reintentar." });
        }
      } catch (err) {
        actualizarEstado(pieza.id, { fase: "error", errorMsg: err instanceof Error ? err.message : "No se pudo renderizar este video." });
      }
    },
    [actualizarEstado, onPiezaLista]
  );

  const procesarCola = useCallback(
    async (pendientes: PublicacionOrganica[]) => {
      if (procesandoRef.current || pendientes.length === 0) return;
      procesandoRef.current = true;
      setProcesando(true);

      wakeLockRef.current = await navigator.wakeLock?.request("screen").catch(() => null) ?? null;
      const avisoAlCerrar = (e: BeforeUnloadEvent) => {
        e.preventDefault();
        e.returnValue = "";
      };
      window.addEventListener("beforeunload", avisoAlCerrar);

      try {
        // Una a la vez, nunca en paralelo.
        for (const pieza of pendientes) {
          await renderizarYSubir(pieza);
        }
      } finally {
        window.removeEventListener("beforeunload", avisoAlCerrar);
        await wakeLockRef.current?.release().catch(() => {});
        wakeLockRef.current = null;
        procesandoRef.current = false;
        setProcesando(false);
      }
    },
    [renderizarYSubir]
  );

  useEffect(() => {
    const alCambiarVisibilidad = () => {
      const oculta = document.visibilityState === "hidden";
      setPestanaOculta(oculta);
      if (oculta && procesandoRef.current) setEstuvoOculta(true);
    };
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    return () => document.removeEventListener("visibilitychange", alCambiarVisibilidad);
  }, []);

  // Apenas aparece una pieza "aprobada" sin procesar, arranca sola --
  // tanto la primera vez (justo después de aprobar, en el calendario)
  // como al volver a abrir la pestaña (retoma lo que quedó a medias).
  useEffect(() => {
    const pendientes = piezasAprobadas.filter((p) => {
      const estado = estados[p.id]?.fase;
      return !estado || estado === "esperando";
    });
    procesarCola(pendientes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piezasAprobadas]);

  async function reintentarSubida(pieza: PublicacionOrganica) {
    const estado = estados[pieza.id];
    if (!estado?.blobPendiente) return;
    actualizarEstado(pieza.id, { fase: "subiendo" });
    const resultado = await subirBlob(pieza.id, estado.blobPendiente);
    if (resultado === "ok") {
      actualizarEstado(pieza.id, { fase: "lista", blobPendiente: undefined });
      onPiezaLista();
    } else {
      // El servidor ya cuenta 2 intentos en total -- este reintento
      // manual es el segundo, así que si falla de nuevo ya queda en
      // "error" del lado del servidor.
      actualizarEstado(pieza.id, { fase: "error", blobPendiente: undefined, errorMsg: "No se pudo subir el video después de reintentar." });
    }
  }

  const entradas = Object.entries(estados).filter(([, e]) => e.fase !== "lista");
  if (entradas.length === 0 && !procesando) return null;

  return (
    <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e5e5e5", padding: 16, marginBottom: 20 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: "#1a1a1a", marginBottom: 10 }}>
        Preparando videos{" "}
        {segundosPorSegundoDeVideo
          ? `(~${Math.round(segundosPorSegundoDeVideo)}x la duración real por pieza, medido en esta sesión en ${navegador})`
          : `(calculando tiempo… en ${navegador})`}
      </div>
      {/* Safari arma los videos más lento que Chrome (medido: reel ilustrado
          con voz 5,48 s por segundo de video en Safari vs. 2,23 en Chrome,
          staging 23 nov 2026) y más todavía si la pestaña no está al frente. */}
      {navegador.startsWith("Safari") && (
        <div style={{ fontSize: 12, color: "#7A4D00", background: "#FFF4D1", borderRadius: 8, padding: "6px 10px", marginBottom: 10 }}>En Chrome tu video se arma más rápido.</div>
      )}
      {entradas.map(([id, estado]) => {
        const pieza = piezasAprobadas.find((p) => p.id === id);
        return (
          <div key={id} style={{ marginBottom: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#666", marginBottom: 4 }}>
              <span>{pieza ? pieza.receta_organica : id}</span>
              <span>
                {estado.fase === "renderizando" && `Renderizando… ${estado.progreso}%`}
                {estado.fase === "control_calidad" && "Control de calidad…"}
                {estado.fase === "subiendo" && "Subiendo…"}
                {estado.fase === "reintentar_subida" && "No se pudo subir"}
                {estado.fase === "error" && (estado.errorMsg || "Error")}
                {estado.fase === "esperando" && "En fila…"}
              </span>
            </div>
            {estado.fase === "renderizando" && (
              <div style={{ height: 6, borderRadius: 999, background: "#eee", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${estado.progreso}%`, background: "#534AB7" }} />
              </div>
            )}
            {estado.fase === "reintentar_subida" && pieza && (
              <button
                type="button"
                onClick={() => reintentarSubida(pieza)}
                style={{ marginTop: 4, padding: "6px 12px", borderRadius: 8, border: "1px solid #534AB7", background: "#F3F2FE", color: "#534AB7", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
              >
                Reintentar subida
              </button>
            )}
          </div>
        );
      })}
      {procesando && pestanaOculta ? (
        <p style={{ fontSize: 12, color: "#8A6416", background: "#FEF6E7", border: "1px solid #F0C36D", borderRadius: 8, padding: "8px 10px", marginTop: 8 }}>
          Esta pestaña está en segundo plano: Chrome casi detiene el video mientras no la miras. Vuelve aquí para que termine.
        </p>
      ) : procesando && estuvoOculta ? (
        <p style={{ fontSize: 12, color: "#8A6416", background: "#FEF6E7", border: "1px solid #F0C36D", borderRadius: 8, padding: "8px 10px", marginTop: 8 }}>
          Mientras esta pestaña estuvo oculta (otra pestaña, otra ventana encima o Chrome minimizado), el video casi no avanzó. Déjala a la vista hasta que termine.
        </p>
      ) : (
        <p style={{ fontSize: 11, color: "#888", marginTop: 8 }}>
          Deja esta pestaña abierta y a la vista hasta que termine: si cambias de pestaña, pones otra ventana encima o minimizas Chrome, el navegador frena el video y puede tardar muchas veces más.
        </p>
      )}
    </div>
  );
}
