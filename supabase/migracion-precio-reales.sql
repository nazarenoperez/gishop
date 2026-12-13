-- GiShop · precio en reales + ganancia fija
-- Supabase > SQL Editor > New query > Run
-- Ejecutalo ANTES de publicar la nueva versión de la web.
--
-- Precio final = precio_brl x cotización del real (en tiempo real) + ganancia fija.
-- Los productos ya cargados conservan su precio en pesos (columna "precio") hasta que
-- les cargues el precio en reales desde /admin.

alter table catalog_models
  add column if not exists precio_brl numeric check (precio_brl is null or precio_brl >= 0);

-- Ajustes del catálogo (por ahora, la ganancia fija en pesos)
create table if not exists catalog_settings (
  clave text primary key,
  valor numeric not null
);

alter table catalog_settings enable row level security;

drop policy if exists "leer ajustes" on catalog_settings;
drop policy if exists "admin ajustes" on catalog_settings;
create policy "leer ajustes" on catalog_settings for select using (true);
create policy "admin ajustes" on catalog_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into catalog_settings (clave, valor) values ('ganancia_ars', 20000)
on conflict (clave) do nothing;
