// Lógica de los filtros del catálogo
import { SUBTIPOS, TALLES, gruposDeTalles } from "./constants";

// producto: "" (todos), "otros" (todo ese tipo) o un subtipo
// genero: "todos" (por defecto, sin filtro), "masculino", "femenino" o "unisex"
export const INIT = { q: "", producto: "", talle: "", edad: "", genero: "todos", color: "", marca: "" };

export function productoMatches(model, producto) {
  if (!producto) return true;
  if (producto === "otros") return model.tipo === "otros";
  return model.subtipo === producto;
}

// Todos: sin filtro. Unisex: solo los productos marcados como unisex.
// Masculino y Femenino incluyen también los productos unisex.
export function generoMatches(model, genero) {
  if (genero === "todos") return true;
  if (genero === "unisex") return model.generos.includes("unisex");
  return model.generos.includes(genero) || model.generos.includes("unisex");
}

// Con un talle elegido, el color solo cuenta si hay stock de ese talle
function colorMatches(c, f) {
  if (f.color && c.color.toLowerCase() !== f.color.toLowerCase()) return false;
  if (f.talle) return c.variants.some(v => v.talle === f.talle && v.stock > 0);
  return true;
}

export function filtrar(models, f) {
  const q = f.q.trim().toLowerCase();
  return models
    .map(m => {
      if (!productoMatches(m, f.producto)) return null;
      if (f.edad && !m.edades.includes(f.edad)) return null;
      if (!generoMatches(m, f.genero)) return null;
      if (f.marca && m.marca !== f.marca) return null;
      if (q && !`${m.nombre} ${m.marca}`.toLowerCase().includes(q)) return null;
      const colors = m.colors.filter(c => colorMatches(c, f));
      return colors.length ? { model: m, colors } : null;
    })
    .filter(Boolean);
}

// Opciones del filtro de talle según el producto elegido.
// Con un producto puntual se muestra su tabla de talles; con "Todos" u "Otros",
// los talles que realmente hay cargados.
export function gruposTalleFiltro(models, f) {
  const esSubtipo = Object.values(SUBTIPOS).flat().some(s => s.value === f.producto);
  if (esSubtipo) {
    return gruposDeTalles(f.producto, {
      edades: f.edad ? [f.edad] : [],
      generos: f.genero === "todos" ? [] : [f.genero]
    });
  }
  const cargados = new Set();
  models
    .filter(m => productoMatches(m, f.producto) && generoMatches(m, f.genero))
    .filter(m => !f.edad || m.edades.includes(f.edad))
    .forEach(m => m.colors.forEach(c => c.variants.forEach(v => cargados.add(v.talle))));
  const talles = TALLES.filter(t => cargados.has(t));
  return talles.length ? [{ label: "Talles", talles }] : [];
}

// Cambia un filtro y descarta el talle si deja de existir en las nuevas opciones
export function cambiarFiltro(models, f, key, value) {
  const next = { ...f, [key]: value };
  if (next.talle && !gruposTalleFiltro(models, next).some(g => g.talles.includes(next.talle))) {
    next.talle = "";
  }
  return next;
}

// Fotos de un color según el filtro "Modelo".
// Todos y Unisex muestran todas; Masculino / Femenino muestran solo las de ese modelo
// y las marcadas como unisex. Si el color no tiene ninguna para ese modelo,
// se muestran todas para que la tarjeta no quede sin foto.
export function fotosParaGenero(images, genero) {
  if (genero === "todos" || genero === "unisex") return images;
  const propias = images.filter(i => (i.genero || "unisex") === genero || (i.genero || "unisex") === "unisex");
  const hayDelModelo = propias.some(i => i.genero === genero);
  return hayDelModelo ? propias : images;
}
