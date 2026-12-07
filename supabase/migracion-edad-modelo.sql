-- GiShop · migración: edad y modelo (unisex / masculino / femenino)
-- Para la base que YA tenés creada. Ejecutalo completo en:
-- Supabase > SQL Editor > New query > Run
-- Ejecutalo ANTES de publicar la nueva versión de la web.
--
-- No borra ni cambia fotos, colores, talles ni stock.
-- Los productos ya cargados quedan como "unisex" y "adulto":
-- revisalos desde /admin y corregí los que no lo sean.

alter table catalog_models
  add column if not exists generos text[] not null default '{unisex}',
  add column if not exists edades text[] not null default '{adulto}';

alter table catalog_models drop constraint if exists generos_validos;
alter table catalog_models add constraint generos_validos check (
  cardinality(generos) > 0 and generos <@ array['unisex', 'masculino', 'femenino']
);

alter table catalog_models drop constraint if exists edades_validas;
alter table catalog_models add constraint edades_validas check (
  cardinality(edades) > 0 and edades <@ array['adulto', 'infantil']
);
