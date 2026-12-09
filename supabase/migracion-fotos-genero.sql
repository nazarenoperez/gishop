-- GiShop · migración: a quién corresponde cada foto
-- Ejecutalo completo en: Supabase > SQL Editor > New query > Run
-- Las fotos ya cargadas quedan como "unisex" (se ven con cualquier filtro).

alter table catalog_images
  add column if not exists genero text not null default 'unisex';

alter table catalog_images drop constraint if exists catalog_images_genero_valido;
alter table catalog_images add constraint catalog_images_genero_valido
  check (genero in ('unisex', 'masculino', 'femenino'));
