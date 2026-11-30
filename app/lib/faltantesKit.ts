// Agrupa los elementos que faltan en el kit para el admin. Puro.
export type FilaFaltante = { elemento: string; frase: string | null; user_id: string; creado_en: string };
export type GrupoFaltante = { elemento: string; veces: number; cuentas: number; ultimaVez: string; ejemplos: string[] };

export function agruparFaltantes(filas: FilaFaltante[]): GrupoFaltante[] {
  const grupos = new Map<string, { veces: number; cuentas: Set<string>; ultimaVez: string; ejemplos: string[] }>();
  for (const f of filas) {
    const clave = f.elemento.trim().toLowerCase();
    if (!clave) continue;
    const g = grupos.get(clave) ?? { veces: 0, cuentas: new Set<string>(), ultimaVez: f.creado_en, ejemplos: [] };
    g.veces++;
    g.cuentas.add(f.user_id);
    if (f.creado_en > g.ultimaVez) g.ultimaVez = f.creado_en;
    if (f.frase && g.ejemplos.length < 3 && !g.ejemplos.includes(f.frase)) g.ejemplos.push(f.frase);
    grupos.set(clave, g);
  }
  return [...grupos.entries()]
    .map(([elemento, g]) => ({ elemento, veces: g.veces, cuentas: g.cuentas.size, ultimaVez: g.ultimaVez, ejemplos: g.ejemplos }))
    .sort((a, b) => b.cuentas - a.cuentas || b.veces - a.veces || a.elemento.localeCompare(b.elemento));
}
