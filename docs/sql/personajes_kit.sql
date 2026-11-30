-- ============================================================
-- "Mis personajes" (elenco de la marca con el kit) + elementos que faltan
-- en el kit (30 nov 2026). SIN CORRER: lo corre Juan José en el editor
-- SQL de Supabase antes de probar en staging. Solo agrega tablas y
-- columnas nuevas; no toca filas existentes.
-- ============================================================
-- Misma convención que productos.sql: RLS activado sin policies
-- permisivas (todo el acceso va por supabaseAdmin, service role) y notify
-- pgrst al final porque agrega columnas a publicaciones_organicas.
--
-- Series: no hace falta una tabla aparte. Cada pieza guarda su
-- protagonista (protagonista_id + la ficha copiada en guion.ilustrado.elenco)
-- y el episodio siguiente (continua_de_id) lo hereda por defecto.

begin;

-- Personajes del kit que arma cada marca. ficha = parámetros del kit
-- (validados en el código con FichaKitSchema): tipo, piel, pelo, peinado,
-- ropa, ropa2, accesorio. Sin imagen: se dibujan con el kit.
create table if not exists personajes_marca (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references usuarios(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  ficha jsonb not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists personajes_marca_user_id_idx on personajes_marca (user_id);
alter table personajes_marca enable row level security;

-- Quién actúa en cada reel (si el usuario no elige, null: la IA arma un
-- protagonista distinto y su ficha queda en guion.ilustrado.elenco).
alter table publicaciones_organicas
  add column if not exists protagonista_id uuid references personajes_marca(id) on delete set null,
  add column if not exists secundarios_ids uuid[] not null default '{}';
-- FK sin índice propio en Postgres: "¿qué reels usan este personaje?"
create index if not exists publicaciones_organicas_protagonista_id_idx on publicaciones_organicas (protagonista_id) where protagonista_id is not null;

-- Lo que las historias nombran y el kit no tiene (se ve en el admin,
-- agrupado por elemento, para agregarlo por código en próximas tandas).
create table if not exists elementos_faltantes_kit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references usuarios(id) on delete cascade,
  pieza_id uuid references publicaciones_organicas(id) on delete set null,
  elemento text not null check (char_length(elemento) between 2 and 60),
  frase text,
  creado_en timestamptz not null default now()
);
create index if not exists elementos_faltantes_kit_elemento_idx on elementos_faltantes_kit (elemento);
create index if not exists elementos_faltantes_kit_user_id_idx on elementos_faltantes_kit (user_id);
alter table elementos_faltantes_kit enable row level security;

commit;

notify pgrst, 'reload schema';

-- Verificación (las 2 tablas con RLS activado y las 2 columnas nuevas):
-- select relname, relrowsecurity from pg_class where relname in ('personajes_marca', 'elementos_faltantes_kit');
-- select column_name from information_schema.columns where table_name = 'publicaciones_organicas' and column_name in ('protagonista_id', 'secundarios_ids');
