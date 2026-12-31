"use client";
import { useEffect, useMemo, useState } from "react";
import Header from "../components/Header";
import ProductCard from "../components/ProductCard";
import CategoryCarousel from "../components/CategoryCarousel";
import { fetchModels } from "../lib/queries";
import { TIPOS, SUBTIPOS, EDADES, GENEROS, productoLabel, edadLabel, generoLabel } from "../lib/constants";
import { CATEGORIES, modelInCategory, firstImage, productoDeCategoria, categoriaDeProducto } from "../lib/categories";
import { fetchAjustes, resolverCotizacion, precioFinal, gananciaDe, AJUSTES_INICIALES } from "../lib/precio";
import { INIT, filtrar, gruposTalleFiltro, cambiarFiltro, alternar, coloresDisponibles } from "../lib/filters";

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
  // ajustes de precios y cotización del real: undefined = cargando, null = no disponible
  const [ajustes, setAjustes] = useState(AJUSTES_INICIALES);
  const [cotizacion, setCotizacion] = useState(undefined);

  useEffect(() => {
    fetchModels()
      .then(data => { setModels(data); setStatus("ok"); })
      .catch(e => { setError(e.message); setStatus("error"); });
    fetchAjustes()
      .catch(() => AJUSTES_INICIALES)
      .then(a => {
        setAjustes(a);
        // con los precios ocultos no hace falta consultar la cotización
        return a.preciosVisibles ? resolverCotizacion(a) : null;
      })
      .then(c => setCotizacion(c ? c.valor : null));
  }, []);

  const set = (key, value) => setF(prev => cambiarFiltro(models, prev, key, value));
  // agrega la opción al filtro o la quita si ya estaba elegida
  const toggle = (key, value) => setF(prev => alternar(models, prev, key, value));
  const tilde = (key, value) => (f[key].includes(value) ? "✓ " : "");

  // El menú, el carrusel y el filtro "Producto" comparten el mismo estado
  const categorias = new Set(f.producto.map(categoriaDeProducto));
  const activeKey = categorias.size === 1 ? [...categorias][0] : "todos";
  const activeCat = CATEGORIES.find(c => c.key === activeKey);
  const titulo = f.producto.length !== 1
    ? "Productos"
    : productoLabel(f.producto[0]);

  const pickCategory = key => {
    const valor = productoDeCategoria(key);
    set("producto", valor ? [valor] : []);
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

  // Las marcas se arman con lo que hay cargado;
  // los colores se acotan según el resto de los filtros
  const marcas = useMemo(
    () => [...new Set(models.map(m => m.marca))].sort((a, b) => a.localeCompare(b)),
    [models]
  );
  const colores = useMemo(() => coloresDisponibles(models, f), [models, f]);

  // Filtros aplicados, para mostrarlos juntos y poder quitarlos de a uno
  const activos = [
    f.q.trim() && { key: "q", value: "", label: `Búsqueda: ${f.q.trim()}` },
    ...f.producto.map(v => ({ key: "producto", value: v, label: productoLabel(v) })),
    ...f.edad.map(v => ({ key: "edad", value: v, label: edadLabel(v) })),
    ...f.genero.map(v => ({ key: "genero", value: v, label: generoLabel(v) })),
    ...f.talle.map(v => ({ key: "talle", value: v, label: `Talle ${v}` })),
    ...f.color.map(v => ({ key: "color", value: v, label: v })),
    ...f.marca.map(v => ({ key: "marca", value: v, label: v }))
  ].filter(Boolean);
  const quitar = a => (a.key === "q" ? set("q", "") : toggle(a.key, a.value));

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
            <label>Producto
              <select value="" onChange={e => e.target.value && toggle("producto", e.target.value)}>
                <option value="">{f.producto.length ? "+ Agregar" : "Todos"}</option>
                {TIPOS.map(t => [
                  <option key={t.value} value={t.value} className="opt-tipo">{tilde("producto", t.value)}{t.label}</option>,
                  ...SUBTIPOS[t.value].map(x => (
                    <option key={x.value} value={x.value}>{"\u00A0\u00A0\u00A0"}{tilde("producto", x.value)}{x.label}</option>
                  ))
                ])}
              </select>
            </label>
            <label>Edad
              <select value="" onChange={e => e.target.value && toggle("edad", e.target.value)}>
                <option value="">{f.edad.length ? "+ Agregar" : "Todas"}</option>
                {EDADES.map(x => <option key={x.value} value={x.value}>{tilde("edad", x.value)}{x.label}</option>)}
              </select>
            </label>
            <label>Modelo
              <select value="" onChange={e => e.target.value && toggle("genero", e.target.value)}>
                <option value="">{f.genero.length ? "+ Agregar" : "Todos"}</option>
                {[...GENEROS].sort((a, b) => ORDEN_MODELO.indexOf(a.value) - ORDEN_MODELO.indexOf(b.value))
                  .map(x => <option key={x.value} value={x.value}>{tilde("genero", x.value)}{x.label}</option>)}
              </select>
            </label>
            <label>Talle
              <select value="" onChange={e => e.target.value && toggle("talle", e.target.value)}>
                <option value="">{f.talle.length ? "+ Agregar" : "Todos"}</option>
                {gruposTalle.length > 1
                  ? gruposTalle.map(g => (
                      <optgroup key={g.label} label={g.label}>
                        {g.talles.map(t => <option key={t} value={t}>{tilde("talle", t)}{t}</option>)}
                      </optgroup>
                    ))
                  : gruposTalle[0]?.talles.map(t => <option key={t} value={t}>{tilde("talle", t)}{t}</option>)}
              </select>
            </label>
            <label>Color
              <select value="" onChange={e => e.target.value && toggle("color", e.target.value)}>
                <option value="">{f.color.length ? "+ Agregar" : "Todos"}</option>
                {colores.map(c => <option key={c} value={c}>{tilde("color", c)}{c}</option>)}
              </select>
            </label>
            <label>Marca
              <select value="" onChange={e => e.target.value && toggle("marca", e.target.value)}>
                <option value="">{f.marca.length ? "+ Agregar" : "Todas"}</option>
                {marcas.map(m => <option key={m} value={m}>{tilde("marca", m)}{m}</option>)}
              </select>
            </label>
          </div>

          {activos.length > 0 && (
            <div className="active-filters" aria-label="Filtros aplicados">
              {activos.map(a => (
                <button key={a.key + ":" + a.value} type="button" className="fchip" onClick={() => quitar(a)}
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
                key={model.id + ":" + f.genero.join("+") + ":" + colors.map(c => c.id).join(",")}
                model={model}
                colors={colors}
                genero={f.genero}
                precio={cotizacion === undefined ? undefined : ajustes.preciosVisibles ? precioFinal(model, cotizacion, gananciaDe(ajustes, model.subtipo)) : null}
              />
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
