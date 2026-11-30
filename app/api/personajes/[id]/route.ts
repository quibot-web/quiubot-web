import { NextRequest, NextResponse } from "next/server";
import { accesoContenido } from "@/app/lib/accesoContenido";
import { reelIlustradoActivo } from "@/app/lib/reelIlustrado";
import { actualizarPersonaje, borrarPersonaje } from "@/app/lib/personajesKit";
import { FichaKitSchema } from "@/video/ilustrado/kit/elenco";

// Editar o borrar un personaje de "Mis personajes" (solo el suyo). Borrar
// no rompe reels ya hechos: guardan su ficha en el guion.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const acceso = await accesoContenido();
  if (acceso.error) return acceso.error;
  if (!reelIlustradoActivo(acceso.email)) return NextResponse.json({ error: "No disponible para tu cuenta." }, { status: 403 });
  const f = FichaKitSchema.safeParse(await req.json().catch(() => null));
  if (!f.success) return NextResponse.json({ error: f.error.issues[0]?.message ?? "Revisa los datos del personaje." }, { status: 400 });
  try {
    const p = await actualizarPersonaje(acceso.usuario.id, id, f.data);
    return p ? NextResponse.json({ personaje: p }) : NextResponse.json({ error: "Personaje no encontrado." }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo guardar el personaje." }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const acceso = await accesoContenido();
  if (acceso.error) return acceso.error;
  if (!reelIlustradoActivo(acceso.email)) return NextResponse.json({ error: "No disponible para tu cuenta." }, { status: 403 });
  try {
    return (await borrarPersonaje(acceso.usuario.id, id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Personaje no encontrado." }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No se pudo borrar el personaje." }, { status: 400 });
  }
}
