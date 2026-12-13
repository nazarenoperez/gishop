"use client";
import { useEffect, useMemo, useState } from "react";
import Header from "../components/Header";
import ProductCard from "../components/ProductCard";
import CategoryCarousel from "../components/CategoryCarousel";
import { fetchModels } from "../lib/queries";
import { TIPOS, SUBTIPOS, EDADES, GENEROS, subtipoLabel, edadLabel, generoLabel } from "../lib/constants";
import { CATEGORIES, modelInCategory, firstImage, productoDeCategoria, categoriaDeProducto } from "../lib/categories";
import { INIT, filtrar, gruposTalleFiltro, cambiarFiltro } from "../lib/filters";

// Orden de las opciones del filtro "Modelo" (después de "Todos")
const ORDEN_MODELO = ["masculino", "femenino", "unisex"];

function goToProducts() {
  setTimeout(() => {
    document.getElementById("productos")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 0);
}

export default function Catalogo() {
  const [models, setModels] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ok | error
  const [error, setError] = useState("");
  const [f, setF] = useState(INIT);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    fetchModels()
      .then(data => { setModels(data); setStatus("ok"); })
      .catch(e => { setError(e.message); setStatus("error"); });
  }, []);

  const set = (key, value) => setF(prev => cambiarFiltro(models, prev, key, value));

  // El menú, el carrusel y el filtro "Producto" comparten el mismo estado
  const activeKey = categoriaDeProducto(f.producto);
  const activeCat = CATEGORIES.find(c => c.key === activeKey);
  const titulo = !f.producto
    ? "Productos"
    : f.producto === "otros" ? activeCat.label : subtipoLabel(f.producto);

  const pickCategory = key => {
    set("producto", productoDeCategoria(key));
    goToProducts();
  };

  // Tarjetas del carrusel: nombre, cantidad de modelos y una foto de la categoría
  const cards = useMemo(
    () =>
      CATEGORIES.map(cat => {
        const inCat = models.filter(m => modelInCategory(m, cat));
        const withImage = inCat.find(m => firstImage(m));
        return {
          key: cat.key,
          label: cat.label,
          cta: cat.cta,
          count: inCat.length,
          image: withImage ? firstImage(withImage) : null
        };
      }),
    [models]
  );

  const navItems = CATEGORIES.filter(c => c.inNav).map(c => ({
    key: c.key,
    label: c.label,
    active: c.key === activeKey,
    onClick: () => pickCategory(c.key)
  }));

  // Marcas y colores se arman con lo que hay cargado
  const opciones = useMemo(() => {
    const marcas = [...new Set(models.map(m => m.marca))].sort((a, b) => a.localeCompare(b));
    const colores = new Map();
    models.forEach(m => m.colors.forEach(c => colores.set(c.color.toLowerCase(), c.color)));
    return { marcas, colores: [...colores.values()].sort((a, b) => a.localeCompare(b)) };
  }, [models]);

  // Filtros aplicados, para mostrarlos juntos y poder quitarlos de a uno
  const activos = [
    f.q.trim() && { key: "q", label: `Búsqueda: ${f.q.trim()}`, reset: "" },
    f.producto && { key: "producto", label: f.producto === "otros" ? "Otros" : subtipoLabel(f.producto), reset: "" },
    f.edad && { key: "edad", label: edadLabel(f.edad), reset: "" },
    f.genero !== "todos" && { key: "genero", label: generoLabel(f.genero), reset: "todos" },
    f.talle && { key: "talle", label: `Talle ${f.talle}`, reset: "" },
    f.color && { key: "color", label: f.color, reset: "" },
    f.marca && { key: "marca", label: f.marca, reset: "" }
  ].filter(Boolean);

  const gruposTalle = useMemo(() => gruposTalleFiltro(models, f), [models, f]);
  const visibles = useMemo(() => filtrar(models, f), [models, f]);

  const searchBar = searchOpen ? (
    <div className="searchbar">
      <input
        autoFocus
        value={f.q}
        onChange={e => set("q", e.target.value)}
        onKeyDown={e => { if (e.key === "Enter") goToProducts(); }}
        placeholder="Buscar por modelo o marca..."
        aria-label="Buscar"
      />
    </div>
  ) : null;

  return (
    <>
      <Header
        current="catalogo"
        items={navItems}
        onSearch={() => setSearchOpen(o => !o)}
        below={searchBar}
      />

      <main className="page">
        <section className="panel">
          {status === "ok" ? (
            <CategoryCarousel cards={cards} activeKey={activeKey} onPick={pickCategory} />
          ) : (
            <div className="section-head"><h2 className="big-title">Categorías</h2></div>
          )}
        </section>

        <section className="panel" id="productos">
          <div className="section-head">
            <h2 className="big-title">{titulo}</h2>
            {status === "ok" && (
              <span className="count">
                {visibles.length} {visibles.length === 1 ? "modelo" : "modelos"}
              </span>
            )}
          </div>

          <div className="filters">
            <label>Buscar
              <input value={f.q} onChange={e => set("q", e.target.value)} placeholder="Modelo o marca..." />
            </label>
            <label>Producto
              <select value={f.producto} onChange={e => set("producto", e.target.value)}>
                <option value="">Todos</option>
                {TIPOS.map(t => (
                  <optgroup key={t.value} label={t.label}>
                    {t.value === "otros" && <option value="otros">Todos los otros</option>}
                    {SUBTIPOS[t.value].map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>Edad
              <select value={f.edad} onChange={e => set("edad", e.target.value)}>
                <option value="">Todas</option>
                {EDADES.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}
              </select>
            </label>
            <label>Modelo
              <select value={f.genero} onChange={e => set("genero", e.target.value)}>
                <option value="todos">Todos</option>
                {[...GENEROS].sort((a, b) => ORDEN_MODELO.indexOf(a.value) - ORDEN_MODELO.indexOf(b.value))
                  .map(x => <option key={x.value} value={x.value}>{x.label}</option>)}
              </select>
            </label>
            <label>Talle
              <select value={f.talle} onChange={e => set("talle", e.target.value)}>
                <option value="">Todos</option>
                {gruposTalle.length > 1
                  ? gruposTalle.map(g => (
                      <optgroup key={g.label} label={g.label}>
                        {g.talles.map(t => <option key={t}>{t}</option>)}
                      </optgroup>
                    ))
                  : gruposTalle[0]?.talles.map(t => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label>Color
              <select value={f.color} onChange={e => set("color", e.target.value)}>
                <option value="">Todos</option>
                {opciones.colores.map(c => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>Marca
              <select value={f.marca} onChange={e => set("marca", e.target.value)}>
                <option value="">Todas</option>
                {opciones.marcas.map(m => <option key={m}>{m}</option>)}
              </select>
            </label>
            <button type="button" className="sec" onClick={() => setF(INIT)}>Limpiar</button>
          </div>

          {activos.length > 0 && (
            <div className="active-filters" aria-label="Filtros aplicados">
              {activos.map(a => (
                <button key={a.key} type="button" className="fchip" onClick={() => set(a.key, a.reset)}
                  aria-label={`Quitar filtro ${a.label}`}>
                  {a.label} <span aria-hidden="true">×</span>
                </button>
              ))}
              <button type="button" className="link" onClick={() => setF(INIT)}>Limpiar todo</button>
            </div>
          )}

          <div className="grid">
            {status === "loading" && <div className="empty">Cargando...</div>}
            {status === "error" && <div className="empty err">{error}</div>}
            {status === "ok" && visibles.length === 0 && (
              <div className="empty">No hay productos con esos filtros.</div>
            )}
            {status === "ok" && visibles.map(({ model, colors }) => (
              <ProductCard
                // si cambian los colores visibles por un filtro, la tarjeta se reinicia
                key={model.id + ":" + f.genero + ":" + colors.map(c => c.id).join(",")}
                model={model}
                colors={colors}
                genero={f.genero}
              />
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
