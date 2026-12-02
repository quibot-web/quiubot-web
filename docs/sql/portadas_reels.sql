-- ============================================================
-- Portadas automáticas de los reels (2 dic 2026). SIN CORRER: lo corre
-- Juan José en el editor SQL de Supabase antes de probar en staging.
-- Solo agrega columnas nuevas (todas opcionales); no toca filas
-- existentes. Staging y producción comparten base: una sola vez alcanza.
-- ============================================================
-- portada_url        JPEG 1080x1920 en el Cloudinary del usuario (cover_url de Instagram).
-- portada_titulo     Reel suelto: el gancho corto. Serie: el nombre de la serie
--                    (se edita en la parte 1; las demás partes lo heredan).
-- portada_subtitulo  Serie: la intriga de este capítulo (3-5 palabras).
-- portada_personaje  Id del personaje del plan elegido en la revisión (por
--                    defecto, el protagonista).
-- portada_color      null = automático; "marca" (el color de la marca) o uno de
--                    los 8 colores de serie. En una serie se elige en la parte 1.
-- portada_omitida    true si Instagram no aceptó la portada y el reel se
--                    publicó con la portada por defecto (evita reintentar en bucle).

begin;

alter table publicaciones_organicas
  add column if not exists portada_url text,
  add column if not exists portada_titulo text check (portada_titulo is null or char_length(portada_titulo) <= 60),
  add column if not exists portada_subtitulo text check (portada_subtitulo is null or char_length(portada_subtitulo) <= 60),
  add column if not exists portada_personaje text check (portada_personaje is null or char_length(portada_personaje) <= 30),
  add column if not exists portada_color text check (portada_color is null or portada_color = 'marca' or portada_color ~ '^#[0-9A-F]{6}$'),
  add column if not exists portada_omitida boolean not null default false;

commit;

notify pgrst, 'reload schema';

-- Verificación (las 6 columnas nuevas):
-- select column_name, data_type from information_schema.columns
--   where table_name = 'publicaciones_organicas' and column_name like 'portada_%' order by column_name;
