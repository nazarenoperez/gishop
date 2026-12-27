// Lógica de los filtros del catálogo.
// Cada filtro (producto, edad, modelo, talle, color, marca) admite varias opciones a la vez:
// dentro de un mismo filtro alcanza con que se cumpla UNA de las elegidas (o),
// y entre filtros distintos se tienen que cumplir TODOS (y).
// Una lista vacía significa "sin filtro".
import { TIPOS, SUBTIPOS, TALLES, MARCA_KINGZ, gruposDeTalles } from "./constants";

// producto: un tipo ("gi", "no-gi", "otros": todos sus subtipos a la vez) o un subtipo (kimonos, shorts...)
// genero: "masculino", "femenino" o "unisex"
export const INIT = { q: "", producto: [], edad: [], genero: [], talle: [], color: [], marca: [] };

const esTipo = p => TIPOS.some(t => t.value === p);
const unoDe = (lista, fn) => !lista.length || lista.some(fn);

export function productoMatches(model, productos) {
  return unoDe(productos, p => (esTipo(p) ? model.tipo === p : model.subtipo === p));
}

export function edadMatches(model, edades) {
  return unoDe(edades, e => model.edades.includes(e));
}

// Unisex: solo los productos marcados como unisex.
// Masculino y Femenino incluyen también los productos unisex.
export function generoMatches(model, generos) {
  return unoDe(generos, g =>
    g === "unisex"
      ? model.generos.includes("unisex")
      : model.generos.includes(g) || model.generos.includes("unisex")
  );
}

// Con talles elegidos, el color solo cuenta si hay stock de alguno de ellos
function colorMatches(c, f) {
  if (f.color.length && !f.color.some(x => x.toLowerCase() === c.color.toLowerCase())) return false;
  if (f.talle.length) return c.variants.some(v => f.talle.includes(v.talle) && v.stock > 0);
  return true;
}

export function filtrar(models, f) {
  const q = f.q.trim().toLowerCase();
  return models
    .map(m => {
      if (!productoMatches(m, f.producto)) return null;
      if (!edadMatches(m, f.edad)) return null;
      if (!generoMatches(m, f.genero)) return null;
      if (f.marca.length && !f.marca.includes(m.marca)) return null;
      if (q && !`${m.nombre} ${m.marca}`.toLowerCase().includes(q)) return null;
      const colors = m.colors.filter(c => colorMatches(c, f));
      return colors.length ? { model: m, colors } : null;
    })
    .filter(Boolean);
}

// Opciones del filtro de talle según lo elegido en producto, edad y modelo.
// Con productos puntuales se muestran sus tablas de talles (juntando las de todos
// los elegidos); sin producto, o con "Otros", los talles que realmente hay cargados.
export function gruposTalleFiltro(models, f) {
  const cargados = () => {
    const set = new Set();
    models
      .filter(m => productoMatches(m, f.producto) && generoMatches(m, f.genero) && edadMatches(m, f.edad))
      .forEach(m => m.colors.forEach(c => c.variants.forEach(v => set.add(v.talle))));
    return TALLES.filter(t => set.has(t));
  };

  let grupos;
  if (!f.producto.length) {
    const t = cargados();
    grupos = t.length ? [{ label: "Talles", talles: t }] : [];
  } else {
    // un tipo equivale a todos sus subtipos
    const subtipos = f.producto.flatMap(p => (esTipo(p) ? SUBTIPOS[p].map(s => s.value) : [p]));
    // los kimonos KINGZ tienen su propia tabla: se suma si esa marca puede aparecer
    // en los resultados, y la tabla general se omite si solo se eligió KINGZ
    const hayKingz = models.some(m => m.marca === MARCA_KINGZ && m.subtipo === "kimonos");
    const kingzOk = hayKingz && (!f.marca.length || f.marca.includes(MARCA_KINGZ));
    const generalOk = !f.marca.length || f.marca.some(x => x !== MARCA_KINGZ);
    grupos = subtipos.flatMap(p => [
      ...(p !== "kimonos" || generalOk || !hayKingz ? gruposDeTalles(p, { edades: f.edad, generos: f.genero }) : []),
      ...(p === "kimonos" && kingzOk ? gruposDeTalles(p, { marca: MARCA_KINGZ }) : [])
    ]);
  }

  // juntar grupos con el mismo nombre y ordenar sus talles
  const porNombre = new Map();
  grupos.forEach(g => {
    const set = porNombre.get(g.label) || new Set();
    g.talles.forEach(t => set.add(t));
    porNombre.set(g.label, set);
  });
  const orden = t => { const i = TALLES.indexOf(t); return i === -1 ? 99 : i; };
  // un talle que ya aparece en un grupo no se repite en los siguientes
  const vistos = new Set();
  const resultado = [];
  for (const [label, set] of porNombre) {
    const talles = [...set].filter(t => !vistos.has(t)).sort((a, b) => orden(a) - orden(b));
    talles.forEach(t => vistos.add(t));
    if (talles.length) resultado.push({ label, talles });
  }
  return resultado;
}

// Colores que se pueden elegir: los de los productos que cumplen el resto de los
// filtros (y, si hay talles elegidos, los que tienen stock de alguno de ellos)
export function coloresDisponibles(models, f) {
  const colores = new Map();
  filtrar(models, { ...f, color: [] }).forEach(({ colors }) =>
    colors.forEach(c => colores.set(c.color.toLowerCase(), c.color))
  );
  return [...colores.values()].sort((a, b) => a.localeCompare(b));
}

// Cambia un filtro y descarta los talles y colores que dejan de existir en las nuevas opciones
export function cambiarFiltro(models, f, key, value) {
  const next = { ...f, [key]: value };
  if (next.talle.length) {
    const validos = new Set(gruposTalleFiltro(models, next).flatMap(g => g.talles));
    next.talle = next.talle.filter(t => validos.has(t));
  }
  if (next.color.length) {
    const validos = new Set(coloresDisponibles(models, next).map(c => c.toLowerCase()));
    next.color = next.color.filter(c => validos.has(c.toLowerCase()));
  }
  return next;
}

// Agrega la opción al filtro, o la quita si ya estaba elegida
export function alternar(models, f, key, value) {
  const actual = f[key];
  let lista = actual.includes(value) ? actual.filter(x => x !== value) : [...actual, value];
  // al elegir un tipo (Gi, No-Gi, Otros) sobran sus subtipos sueltos: ya están incluidos
  if (key === "producto" && esTipo(value) && lista.includes(value)) {
    const propios = SUBTIPOS[value].map(s => s.value);
    lista = lista.filter(x => !propios.includes(x));
  }
  return cambiarFiltro(models, f, key, lista);
}

// Fotos de un color según el filtro "Modelo".
// Sin filtro, con Unisex o con Masculino + Femenino juntos se muestran todas.
// Con solo Masculino o solo Femenino, las de ese modelo y las marcadas como unisex;
// si el color no tiene ninguna de ese modelo, se muestran todas para que no quede sin foto.
export function fotosParaGenero(images, generos) {
  const sel = generos.filter(g => g !== "unisex");
  if (sel.length !== 1) return images;
  const g = sel[0];
  const propias = images.filter(i => (i.genero || "unisex") === g || (i.genero || "unisex") === "unisex");
  return propias.some(i => i.genero === g) ? propias : images;
}
