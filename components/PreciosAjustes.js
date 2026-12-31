"use client";
import { useState } from "react";
import { guardarAjustes } from "../lib/precio";

const fmt = n => n.toLocaleString("es-AR", { maximumFractionDigits: 2 });

export default function PreciosAjustes({ ajustes, cotizacion, onChange }) {
  const [manualTxt, setManualTxt] = useState(ajustes.cotizacionManual == null ? "" : String(ajustes.cotizacionManual));
  const [gananciaTxt, setGananciaTxt] = useState(String(ajustes.ganancia));
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function guardar(parcial, textoOk) {
    setBusy(true);
    setMsg(null);
    try {
      await guardarAjustes(parcial);
      onChange({ ...ajustes, ...parcial });
      setMsg({ text: textoOk, ok: true });
    } catch (err) {
      setMsg({ text: err.message || "No se pudo guardar", ok: false });
    } finally {
      setBusy(false);
    }
  }

  const alternarVisibles = () =>
    guardar({ preciosVisibles: !ajustes.preciosVisibles },
      ajustes.preciosVisibles ? "Precios ocultos en el catálogo" : "Precios visibles en el catálogo");

  function onSubmit(e) {
    e.preventDefault();
    const ganancia = Number(gananciaTxt);
    if (gananciaTxt.trim() === "" || !Number.isFinite(ganancia) || ganancia < 0) {
      return setMsg({ text: "Ingresá una ganancia válida", ok: false });
    }
    const manual = manualTxt.trim() === "" ? null : Number(manualTxt);
    if (manual !== null && !(manual > 0)) return setMsg({ text: "La cotización manual tiene que ser mayor que cero", ok: false });
    guardar({ ganancia, cotizacionManual: manual },
      manual === null ? "Guardado: se usa la cotización automática" : "Guardado: se usa la cotización manual");
  }

  return (
    <section className="precios-layout" aria-labelledby="precios-title">
      <div className="precios-panel precios-gain">
        <div className="precios-panel-head">
          <div>
            <span className="precios-eyebrow">ADMINISTRACIÓN</span>
            <h2 id="precios-title">Ganancias</h2>
          </div>
          <span className="precios-symbol" aria-hidden="true">$</span>
        </div>

        <div className="precios-gain-amount">
          <label htmlFor="ganancia-fija">Ganancia fija por producto <span>(ARS)</span></label>
          <div className="precios-input-wrap">
            <span>$</span>
            <input id="ganancia-fija" type="number" min="0" step="1" value={gananciaTxt} onChange={e => setGananciaTxt(e.target.value)} />
          </div>
        </div>

        <div className="precios-categories" aria-label="Categorías alcanzadas por la ganancia fija">
          <div className="precios-category">
            <h3>GI</h3>
            <div><span>Kimonos</span><span>Faixas</span></div>
          </div>
          <div className="precios-category">
            <h3>NO-GI</h3>
            <div><span>Rashguards</span><span>Shorts</span></div>
          </div>
          <div className="precios-category">
            <h3>OTROS</h3>
            <div><span>Mochilas</span><span>Remeras</span><span>Buzos</span><span>Gorras</span></div>
          </div>
        </div>
        <p className="precios-hint">El mismo importe se suma al precio convertido de todos los productos.</p>
      </div>

      <div className="precios-side">
        <section className="precios-panel precios-visibility">
          <div className="precios-panel-head">
            <div>
              <span className="precios-eyebrow">CATÁLOGO</span>
              <h2>Mostrar precios</h2>
            </div>
            <span className="precios-eye" aria-hidden="true">◉</span>
          </div>
          <button type="button" role="switch" aria-checked={!!ajustes.preciosVisibles}
            aria-label="Mostrar precios en el catálogo"
            className={"precios-switch " + (ajustes.preciosVisibles ? "is-on" : "")}
            onClick={alternarVisibles} disabled={busy}>
            <span />
          </button>
          <p className="precios-hint">{ajustes.preciosVisibles ? "Los clientes pueden ver los precios." : "Los precios se reemplazan por «Consultar»."}</p>
        </section>

        <section className="precios-panel precios-real">
          <div className="precios-panel-head">
            <div>
              <span className="precios-eyebrow">CONVERSIÓN DE MONEDA</span>
              <h2>Precio del real</h2>
            </div>
            <span className="precios-symbol">R$</span>
          </div>
          <form onSubmit={onSubmit} className="precios-real-form">
            <label htmlFor="cotizacion-manual">Cotización manual <span>1 R$ = ARS</span></label>
            <div className="precios-input-wrap">
              <span>$</span>
              <input id="cotizacion-manual" type="number" min="0" step="0.01" value={manualTxt} onChange={e => setManualTxt(e.target.value)} placeholder="Automática" />
            </div>
            <div className="precios-live">
              <span className="precios-live-dot" />
              <div>
                <small>Cotización en uso</small>
                <strong>{cotizacion === undefined ? "Consultando..." : cotizacion ? `1 R$ = $${fmt(cotizacion.valor)}` : "No disponible"}</strong>
                <small>{cotizacion?.fuente || (manualTxt.trim() ? "Se aplicará al guardar" : "Tiempo real")}</small>
              </div>
            </div>
            <button type="submit" className="precios-save" disabled={busy}>{busy ? "Guardando..." : "Guardar ajustes"}</button>
          </form>
        </section>
      </div>
      {msg && <div className={"precios-feedback " + (msg.ok ? "good" : "err")} role="status">{msg.text}</div>}
    </section>
  );
}
