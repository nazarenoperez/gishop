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

  const pickColor = id => {
    setColorId(id);
    setImgIdx(0);
  };

  return (
    <article className="item">
      <div className="item-media">
        {main ? (
          <img src={main.url} alt={`${model.nombre} ${color.color}`} loading="lazy" />
        ) : (
          <div className="noimg">Sin imagen</div>
        )}
        {agotado && <span className="tag">Agotado</span>}
      </div>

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
