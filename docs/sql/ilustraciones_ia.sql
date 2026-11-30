-- ************************************************************
-- NO CORRER (30 nov 2026). Las ilustraciones con IA quedaron APAGADAS
-- (app/lib/ilustracionIA/config.ts): todo el reel ilustrado se anima con
-- el kit. Este SQL solo hace falta si algún día se reactivan. Lo vigente
-- es docs/sql/personajes_kit.sql.
-- ************************************************************
-- ============================================================
-- Ilustraciones por escena con IA + personajes de serie (fases 1 y 2,
-- 30 nov 2026). SIN CORRER: lo corre Juan José en el editor SQL de
-- Supabase antes de probar en staging. Solo agrega tablas y una columna
-- nueva; no toca filas existentes.
-- ============================================================
-- Misma convención que productos.sql / metas_atomicas.sql: RLS activado
-- sin policies permisivas (todo el acceso va por supabaseAdmin, service
-- role, que siempre bypassa RLS; esto cierra la puerta a la key
-- pública/anon) y notify pgrst al final porque agrega una columna a una
-- tabla que PostgREST cachea (publicaciones_organicas).

begin;

-- La "carpeta de estilo" de cada marca: un estilo por cuenta.
create table if not exists estilos_marca (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references usuarios(id) on delete cascade,
  preset text not null default 'plano'
    check (preset in ('plano', 'acuarela', '3d_suave', 'comic', 'foto_calida')),
  -- Calidad que el usuario dejó elegida la última vez (la UI la propone).
  calidad text not null default 'medium' check (calidad in ('low', 'medium', 'high')),
  -- Referencias propias del usuario (fase 3): [{url, public_id}].
  referencias jsonb not null default '[]'::jsonb,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
-- Un estilo por cuenta: la lectura es siempre "el estilo de este usuario".
create unique index if not exists estilos_marca_user_id_idx on estilos_marca (user_id);
alter table estilos_marca enable row level security;

-- Una serie = un episodio 1 y los que lo continúan (continua_de_id).
create table if not exists series_organicas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references usuarios(id) on delete cascade,
  titulo text not null,
  -- Estilo con el que nacieron sus personajes: los episodios siguientes
  -- lo usan aunque la marca cambie de estilo después.
  estilo text not null default 'plano'
    check (estilo in ('plano', 'acuarela', '3d_suave', 'comic', 'foto_calida')),
  creado_en timestamptz not null default now()
);
create index if not exists series_organicas_user_id_idx on series_organicas (user_id);
alter table series_organicas enable row level security;

-- Ficha de cada personaje recurrente de una serie: texto + imagen de
-- referencia (en el Cloudinary del usuario). Cada episodio la reutiliza
-- para que sea la misma persona.
create table if not exists personajes_serie (
  id uuid primary key default gen_random_uuid(),
  serie_id uuid not null references series_organicas(id) on delete cascade,
  user_id uuid not null references usuarios(id) on delete cascade,
  clave text not null,            -- id estable dentro de la serie ("duena")
  nombre text not null,
  rol text not null,              -- "dueña de la tienda", "clienta"...
  descripcion text not null,      -- aspecto fijo (pelo, piel, ropa...)
  imagen_url text not null,
  cloudinary_public_id text not null,
  creado_en timestamptz not null default now(),
  unique (serie_id, clave)
);
create index if not exists personajes_serie_serie_id_idx on personajes_serie (serie_id);
create index if not exists personajes_serie_user_id_idx on personajes_serie (user_id);
alter table personajes_serie enable row level security;

-- Cada pieza sabe a qué serie pertenece (el episodio 1 la crea; los
-- siguientes la heredan por continua_de_id).
alter table publicaciones_organicas
  add column if not exists serie_id uuid references series_organicas(id) on delete set null;
-- FK sin índice propio en Postgres: "las piezas de esta serie".
create index if not exists publicaciones_organicas_serie_id_idx on publicaciones_organicas (serie_id) where serie_id is not null;

commit;

notify pgrst, 'reload schema';

-- Verificación (debe listar las 3 tablas con RLS activado y la columna):
-- select relname, relrowsecurity from pg_class where relname in ('estilos_marca', 'series_organicas', 'personajes_serie');
-- select column_name from information_schema.columns where table_name = 'publicaciones_organicas' and column_name = 'serie_id';
