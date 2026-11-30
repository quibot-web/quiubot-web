import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase";
import { agruparFaltantes } from "@/app/lib/faltantesKit";

// Elementos que las historias nombran y el kit no tiene (30 nov 2026):
// agrupados por elemento, lo más pedido primero, para agregarlos por
// código en las próximas tandas del kit.
export default async function AdminKitFaltantesPage() {
  const session = await auth();
  if (!session?.user?.email) redirect("/login?modo=ingresar");
  const { data: usuario } = await supabaseAdmin.from("usuarios").select("rol").eq("email", session.user!.email!.trim().toLowerCase()).single();
  if (!usuario || usuario.rol !== "admin") redirect("/");

  const { data, error } = await supabaseAdmin.from("elementos_faltantes_kit").select("elemento, frase, user_id, creado_en").order("creado_en", { ascending: false }).limit(3000);
  const grupos = agruparFaltantes(data ?? []);
  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "28px 20px", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 22, margin: "0 0 6px" }}>Elementos que faltan en el kit</h1>
      <p style={{ color: "#666", fontSize: 13.5, margin: "0 0 18px" }}>Lo que las historias nombran y el kit no tiene (el reel usó la composición más cercana). Lo más pedido primero.</p>
      {error ? (
        <p style={{ color: "#A32D2D" }}>{/does not exist|schema cache/i.test(error.message) ? "Falta correr docs/sql/personajes_kit.sql." : `No se pudo leer: ${error.message}`}</p>
      ) : grupos.length === 0 ? (
        <p style={{ color: "#666" }}>Todavía no hay elementos registrados.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "2px solid #ddd" }}>
              <th style={{ padding: 8 }}>Elemento</th>
              <th style={{ padding: 8 }}>Veces</th>
              <th style={{ padding: 8 }}>Cuentas</th>
              <th style={{ padding: 8 }}>Última vez</th>
              <th style={{ padding: 8 }}>Frases de ejemplo</th>
            </tr>
          </thead>
          <tbody>
            {grupos.map((g) => (
              <tr key={g.elemento} style={{ borderBottom: "1px solid #eee", verticalAlign: "top" }}>
                <td style={{ padding: 8, fontWeight: 700 }}>{g.elemento}</td>
                <td style={{ padding: 8 }}>{g.veces}</td>
                <td style={{ padding: 8 }}>{g.cuentas}</td>
                <td style={{ padding: 8, whiteSpace: "nowrap" }}>{g.ultimaVez.slice(0, 10)}</td>
                <td style={{ padding: 8, color: "#555" }}>{g.ejemplos.map((e, i) => <div key={i}>“{e}”</div>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
