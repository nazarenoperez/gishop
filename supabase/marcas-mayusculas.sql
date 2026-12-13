-- GiShop · pasar todas las marcas a mayúsculas (opcional)
-- La web ya las muestra en mayúsculas; esto deja también la base ordenada.
-- Supabase > SQL Editor > New query > Run

update catalog_models set marca = upper(trim(marca)) where marca <> upper(trim(marca));
