"use client";
import { useState } from "react";
import { guardarAjustes } from "../lib/precio";

const fmt = n => n.toLocaleString("es-AR", { maximumFractionDigits: 2 });

// Tarjeta "Precios" del admin: visibilidad en el catálogo, cotización del real y ganancia fija
export default function PreciosAjustes({ ajustes, cotizacion, onChange }) {
  const [manualTxt, setManualTxt] = useState(ajustes.cotizacionManual == null ? "" : String(ajustes.cotizacionManual));
  const [gananciaTxt, setGananciaTxt] = useState(String(ajustes.ganancia));
  const [msg, setMsg] = useState(null); // { text, ok }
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
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Precios</h3>

      <div className="row" style={{ marginBottom: 6 }}>
        <b className={ajustes.preciosVisibles ? "ok-txt" : "no-txt"}>
          {ajustes.preciosVisibles ? "Precios visibles en el catálogo" : "Precios ocultos: el catálogo muestra “Consultar”"}
        </b>
        <button type="button" className={"small " + (ajustes.preciosVisibles ? "danger" : "ok")} onClick={alternarVisibles} disabled={busy}>
          {ajustes.preciosVisibles ? "Ocultar precios" : "Mostrar precios"}
        </button>
      </div>
      <div className="meta" style={{ marginBottom: 16 }}>
        Ocultar los precios no borra nada: en el admin se siguen viendo y se pueden editar.
      </div>

      <form onSubmit={onSubmit}>
        <div className="meta" style={{ marginBottom: 8 }}>
          Precio final = precio original en reales × cotización del real + ganancia fija. Cotización en uso:{" "}
          <b>
            {cotizacion === undefined ? "consultando..." : cotizacion
              ? `1 R$ = $${fmt(cotizacion.valor)} (${cotizacion.fuente})`
              : "no disponible"}
          </b>
        </div>

        <div className="row" style={{ alignItems: "end" }}>
          <label>Cotización manual: 1 R$ = $ (ARS)
            <input type="number" min="0" step="0.01" value={manualTxt} onChange={e => setManualTxt(e.target.value)} placeholder="Vacío = automática" />
          </label>
          <label>Ganancia fija (ARS)
            <input type="number" min="0" step="1" value={gananciaTxt} onChange={e => setGananciaTxt(e.target.value)} />
          </label>
          <button type="submit" className="ok" disabled={busy}>Guardar</button>
          {msg && <span className={"msg " + (msg.ok ? "good" : "err")}>{msg.text}</span>}
        </div>
        <div className="meta" style={{ marginTop: 8 }}>
          Con una cotización manual cargada se usa esa y la automática queda inactiva. Dejá el campo vacío y guardá para volver a la cotización automática (tiempo real).
        </div>
      </form>
    </div>
  );
}
