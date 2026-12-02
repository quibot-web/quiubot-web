-- ============================================================
-- "Mi kit": el kit del reel ilustrado vestido con la marca (fases A y B,
-- 2 dic 2026). SIN CORRER: lo corre Juan José en el editor SQL de
-- Supabase antes de probar en staging. Solo crea una tabla nueva; no toca
-- filas existentes. Staging y producción comparten base: una sola vez.
-- ============================================================
-- Misma convención que personajes_kit.sql: RLS activado sin policies
-- permisivas (todo el acceso va por supabaseAdmin, service role).
--
-- Una fila por cuenta. Sin fila (o sin este SQL): el kit automático,
-- con los colores de la paleta de la marca y el rubro sugerido por sus
-- datos. Cada reel copia el kit ya resuelto en guion.ilustrado.marca:
-- cambiar "Mi kit" no altera los reels ya generados.
--
-- rubro            joyeria | ropa | pasteleria | belleza | general; null = el sugerido
--                  por los datos de la marca (info adicional y productos).
-- lugar_principal  el lugar del negocio en los reels; null = el del rubro.
-- colores          {"pared","toldo","uniforme","empaque"}: hex #RRGGBB; el que
--                  falta es automático (de la paleta de la marca).
-- logo_en          {"letrero","bolsa","empaque","perfil"}: dónde va el logo (o,
--                  sin logo, el nombre de la marca escrito con su fuente).

begin;

create table if not exists kits_marca (
  user_id uuid primary key references usuarios(id) on delete cascade,
  rubro text check (rubro is null or rubro in ('joyeria', 'ropa', 'pasteleria', 'belleza', 'general')),
  lugar_principal text check (lugar_principal is null or lugar_principal in ('tienda', 'tienda_ropa', 'pasteleria', 'tienda_belleza', 'joyeria')),
  colores jsonb not null default '{}'::jsonb check (jsonb_typeof(colores) = 'object'),
  logo_en jsonb not null default '{"letrero": true, "bolsa": true, "empaque": true, "perfil": true}'::jsonb check (jsonb_typeof(logo_en) = 'object'),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
alter table kits_marca enable row level security;

commit;

notify pgrst, 'reload schema';

-- Verificación (la tabla, con RLS activado):
-- select relname, relrowsecurity from pg_class where relname = 'kits_marca';
