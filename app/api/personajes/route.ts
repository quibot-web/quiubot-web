import { NextRequest, NextResponse } from "next/server";
import { accesoContenido } from "@/app/lib/accesoContenido";
import { reelIlustradoActivo } from "@/app/lib/reelIlustrado";
import { crearPersonaje, listarPersonajes, MENSAJE_FALTA_SQL_PERSONAJES } from "@/app/lib/personajesKit";
import { FichaKitSchema } from "@/video/ilustrado/kit/elenco";

// "Mis personajes": el elenco de la marca con el kit (solo cuentas del reel
// ilustrado). GET lista, POST crea.
export async function GET() {
  const acceso = await accesoContenido("", { soloLectura: true });
  if (acceso.error) return acceso.error;
  if (!reelIlustradoActivo(acceso.email)) return NextResponse.json({ disponible: false, personajes: [] });
  try {
    return NextResponse.json({ disponible: true, personajes: await listarPersonajes(acceso.usuario.id) });
  } catch (err) {
    const m = String(err);
    return NextResponse.json({ disponible: false, personajes: [], motivo: m.includes("personajes_kit.sql") ? MENSAJE_FALTA_SQL_PERSONAJES : "No se pudieron leer tus personajes." });
  }
}

export async function POST(req: NextRequest) {
  const acceso = await accesoContenido();
  if (acceso.error) return acceso.error;
  if (!reelIlustradoActivo(acceso.email)) return NextResponse.json({ error: "\"Mis personajes\" todavía no está disponible para tu cuenta." }, { status: 403 });
  const f = FichaKitSchema.safeParse(await req.json().catch(() => null));
  if (!f.success) return NextResponse.json({ error: f.error.issues[0]?.message ?? "Revisa los datos del personaje." }, { status: 400 });
  try {
    return NextResponse.json({ personaje: await crearPersonaje(acceso.usuario.id, f.data) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo crear el personaje." }, { status: 400 });
  }
}
