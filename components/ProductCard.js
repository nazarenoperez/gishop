"use client";
import { useEffect, useState } from "react";
import { money, tipoLabel, subtipoLabel } from "../lib/constants";
import { fotosParaGenero } from "../lib/filters";

const tieneStock = color => color.variants.some(v => Number(v.stock) > 0);

// Tarjeta de un modelo. Las fotos y los talles que se ven
// dependen del color seleccionado.
export default function ProductCard({ model, colors, genero = [], precio }) {
  const [colorId, setColorId] = useState(() => (colors.find(tieneStock) || colors[0]).id);
  const [imgIdx, setImgIdx] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const currentIndex = colors.findIndex(c => c.id === colorId);
    const current = colors[currentIndex];
    if (!current) {
      setColorId((colors.find(tieneStock) || colors[0]).id);
      setImgIdx(0);
      return;
    }
    if (!tieneStock(current)) {
      const nextAvailable = [...colors.slice(currentIndex + 1), ...colors.slice(0, currentIndex)]
        .find(tieneStock);
      if (nextAvailable) {
        setColorId(nextAvailable.id);
        setImgIdx(0);
      }
    }
  }, [colors, colorId]);

  const color = colors.find(c => c.id === colorId) || colors[0];
  const fotos = fotosParaGenero(color.images, genero);
  const main = fotos[imgIdx] || fotos[0];
  const disponibles = color.variants.filter(v => v.stock > 0);
  const agotado = color.variants.length > 0 && color.variants.every(v => v.stock <= 0);

  const changeImage = direction => {
    setImgIdx(index => (index + direction + fotos.length) % fotos.length);
    setZoomed(false);
  };

  useEffect(() => {
    if (!viewerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = event => {
      if (event.key === "Escape") setViewerOpen(false);
      if (event.key === "ArrowRight") changeImage(1);
      if (event.key === "ArrowLeft") changeImage(-1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [viewerOpen, fotos.length]);

  const pickColor = id => {
    setColorId(id);
    setImgIdx(0);
  };

  return (
    <article className="item">
      <div className="item-media">
        {main ? (
          <img className="item-main-photo" src={main.url} alt={`${model.nombre} ${color.color}`} loading="lazy" onClick={() => { setZoomed(false); setViewerOpen(true); }} role="button" tabIndex={0} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setZoomed(false); setViewerOpen(true); } }} aria-label="Ampliar foto" />
        ) : (
          <div className="noimg">Sin imagen</div>
        )}
        {agotado && <span className="tag">Agotado</span>}
      </div>

      {viewerOpen && main && (
        <div className="photo-viewer" role="dialog" aria-modal="true" aria-label={`Fotos de ${model.nombre}`} onClick={() => setViewerOpen(false)}>
          <button type="button" className="photo-viewer-close" onClick={() => setViewerOpen(false)} aria-label="Cerrar">×</button>
          {fotos.length > 1 && <button type="button" className="photo-viewer-arrow prev" onClick={event => { event.stopPropagation(); changeImage(-1); }} aria-label="Foto anterior">‹</button>}
          <img src={main.url} alt={`${model.nombre} ${color.color} - foto ${imgIdx + 1}`} onClick={event => { event.stopPropagation(); setZoomed(value => !value); }} className={`photo-viewer-image${zoomed ? " is-zoomed" : ""}`} aria-label={zoomed ? "Reducir zoom" : "Ampliar zoom"} />
          {fotos.length > 1 && <button type="button" className="photo-viewer-arrow next" onClick={event => { event.stopPropagation(); changeImage(1); }} aria-label="Foto siguiente">›</button>}
          <div className="photo-viewer-count">{imgIdx + 1} / {fotos.length}</div>
        </div>
      )}

      {fotos.length > 1 && (
        <div className="thumbs">
          {fotos.map((img, i) => (
            <button
              key={img.id}
              type="button"
              className={i === imgIdx ? "active" : ""}
              onClick={() => setImgIdx(i)}
              aria-label={`Foto ${i + 1}`}
            >
              <img src={img.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}

      <div className="item-info">
        <h3 className="item-title">{model.nombre}</h3>
        <div className="item-sub">
          {model.marca} · {tipoLabel(model.tipo)}
          {model.subtipo ? ` · ${subtipoLabel(model.subtipo)}` : ""}
        </div>

        {/* precio: undefined = calculando, null = sin cotización disponible */}
        <div className="price">{precio === undefined ? "…" : precio ? money(precio) : "Consultar"}</div>

        <div className="chips">
          {colors.map(c => (
            <button
              key={c.id}
              type="button"
              className={"chip" + (c.id === color.id ? " active" : "")}
              onClick={() => pickColor(c.id)}
            >
              {c.color}
            </button>
          ))}
        </div>

        {/* Solo se muestran los talles con stock, sin la cantidad */}
        {disponibles.length ? (
          <div className="available">
            <div className="available-label">Disponible:</div>
            <div className="sizes">
              {disponibles.map(v => <span key={v.id} className="size in">{v.talle}</span>)}
            </div>
          </div>
        ) : (
          <span className="meta">{color.variants.length ? "Sin stock" : "Sin talles cargados"}</span>
        )}

        {model.descripcion ? <div className="meta">{model.descripcion}</div> : null}
      </div>
    </article>
  );
}
