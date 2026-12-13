import { getSupabase } from "./supabase";
import { TALLES, marcaUp } from "./constants";

const talleIndex = t => {
  const i = TALLES.indexOf(t);
  return i === -1 ? 99 : i;
};

// Trae modelos con sus colores, fotos y talles, ya ordenados:
// modelo { id, nombre, marca, tipo, subtipo, precio (ARS viejo), precio_brl (reales), descripcion, edades, generos,
//          colors: [{ id, color, images: [{id,url,path}], variants: [{id,talle,stock}] }] }
export async function fetchModels() {
  const { data, error } = await getSupabase()
    .from("catalog_models")
    .select("*, catalog_colors(*, catalog_images(*), catalog_variants(*))")
    .order("created_at", { ascending: false });
  if (error) throw error;

  return data.map(m => ({
    id: m.id,
    nombre: m.nombre,
    marca: marcaUp(m.marca),
    tipo: m.tipo,
    subtipo: m.subtipo,
    precio: m.precio,
    precio_brl: m.precio_brl == null ? null : Number(m.precio_brl),
    descripcion: m.descripcion,
    edades: m.edades?.length ? m.edades : ["adulto"],
    generos: m.generos?.length ? m.generos : ["unisex"],
    colors: [...(m.catalog_colors || [])]
      .sort((a, b) => a.orden - b.orden)
      .map(c => ({
        id: c.id,
        color: c.color,
        images: [...(c.catalog_images || [])].sort((a, b) => a.orden - b.orden),
        variants: [...(c.catalog_variants || [])].sort(
          (a, b) => talleIndex(a.talle) - talleIndex(b.talle)
        )
      }))
  }));
}
