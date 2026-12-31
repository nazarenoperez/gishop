"use client";
import { useState } from "react";
import { guardarAjustes, gananciaDe, OPCIONES_API } from "../lib/precio";
import { TIPOS, SUBTIPOS } from "../lib/constants";

const fmt = n => n.toLocaleString("es-AR", { maximumFractionDigits: 2 });

const EyeIcon = ({ cerrado }) => (
  <svg viewBox="1 4 22 16" width="84" height="61" fill="none" stroke="currentColor"
    strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    {cerrado && <path d="M3.5 4.5l17 15" />}
  </svg>
);

const GearIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </svg>
);

// Campo de monto con el símbolo $ adentro
function Monto({ value, onChange, placeholder, label, step = "1" }) {
  return (
    <div className="pr-input">
      <span aria-hidden="true">$</span>
      <input type="number" min="0" step={step} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} aria-label={label} />
    </div>
  );
}

// Una fila de la tarjeta Ganancias: subtipo, monto y botón verde para guardarlo
function FilaGanancia({ label, valor, onGuardar, ocupado }) {
  const [txt, setTxt] = useState(String(valor));
  const cambio = txt.trim() !== "" && Number(txt) !== valor;
  return (
    <form className="pr-fila" onSubmit={e => { e.preventDefault(); if (cambio) onGuardar(txt); }}>
      <span className="pr-fila-label">{label}</span>
      <Monto value={txt} onChange={setTxt} label={`Ganancia fija de ${label}`} />
      <button type="submit" className={"pr-guardar" + (cambio ? " activo" : "")} disabled={!cambio || ocupado}>
        Guardar
      </button>
    </form>
  );
}

export default function PreciosAjustes({ ajustes, cotizacion, onChange }) {
  const [manualTxt, setManualTxt] = useState(ajustes.cotizacionManual == null ? "" : String(ajustes.cotizacionManual));
  const [fuente, setFuente] = useState(ajustes.fuenteApi);
  const [apiAbierta, setApiAbierta] = useState(false);
  const [msg, setMsg] = useState({ ganancias: null, visibles: null, real: null }); // { text, ok } por tarjeta
  const [busy, setBusy] = useState(false);

  const aviso = (donde, text, ok = true) => setMsg(m => ({ ...m, [donde]: { text, ok } }));

  async function guardar(donde, parcial, textoOk) {
    setBusy(true);
    setMsg(m => ({ ...m, [donde]: null }));
    try {
      await guardarAjustes(parcial);
      onChange({ ...ajustes, ...parcial, ganancias: { ...ajustes.ganancias, ...(parcial.ganancias || {}) } });
      aviso(donde, textoOk);
      return true;
    } catch (err) {
      aviso(donde, err.message || "No se pudo guardar", false);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function guardarGanancia(subtipo, label, txt) {
    const valor = Number(txt);
    if (!Number.isFinite(valor) || valor < 0) return aviso("ganancias", "Ingresá una ganancia válida", false);
    guardar("ganancias", { ganancias: { [subtipo]: valor } }, `Ganancia de ${label} guardada`);
  }

  const alternarVisibles = () =>
    guardar("visibles", { preciosVisibles: !ajustes.preciosVisibles },
      ajustes.preciosVisibles ? "Precios ocultos en el catálogo" : "Precios visibles en el catálogo");

  function guardarManual(e) {
    e.preventDefault();
    const manual = manualTxt.trim() === "" ? null : Number(manualTxt);
    if (manual !== null && !(manual > 0)) return aviso("real", "Tiene que ser mayor que cero", false);
    guardar("real", { cotizacionManual: manual },
      manual === null ? "Se usa la cotización en tiempo real" : "Se usa la cotización manual");
  }

  async function guardarFuente() {
    if (await guardar("real", { fuenteApi: fuente }, "Fuente guardada")) setApiAbierta(false);
  }

  const manualActiva = ajustes.cotizacionManual > 0;
  const manualCambio = manualTxt.trim() !== (ajustes.cotizacionManual == null ? "" : String(ajustes.cotizacionManual));
  const enUso = cotizacion === undefined ? "consultando..." : cotizacion
    ? `1 R$ = $${fmt(cotizacion.valor)} (${cotizacion.fuente})` : "no disponible";

  return (
    <section className="pr-layout" aria-label="Precios">
      {/* ---------- Ganancias (por subtipo) ---------- */}
      <div className="pr-card pr-ganancias">
        <h2>Ganancias</h2>
        <div className="pr-ganancias-cuerpo">
          {TIPOS.map(t => (
            <div className="pr-grupo" key={t.value}>
              <h3>{t.label}</h3>
              {SUBTIPOS[t.value].map(s => (
                <FilaGanancia
                  key={s.value + ":" + gananciaDe(ajustes, s.value)}
                  label={s.label}
                  valor={gananciaDe(ajustes, s.value)}
                  ocupado={busy}
                  onGuardar={txt => guardarGanancia(s.value, s.label, txt)}
                />
              ))}
            </div>
          ))}
        </div>
        <div className={"pr-msg " + (msg.ganancias?.ok === false ? "err" : "good")} role="status">{msg.ganancias?.text}</div>
      </div>

      {/* ---------- Mostrar precios ---------- */}
      <div className="pr-card pr-visibles">
        <h2>Mostrar precios</h2>
        <div className="pr-centro">
          <span className={"pr-ojo " + (ajustes.preciosVisibles ? "" : "apagado")}><EyeIcon cerrado={!ajustes.preciosVisibles} /></span>
          <button type="button" role="switch" aria-checked={!!ajustes.preciosVisibles}
            aria-label="Mostrar precios en el catálogo"
            className={"pr-switch" + (ajustes.preciosVisibles ? " on" : "")}
            onClick={alternarVisibles} disabled={busy}>
            <span />
          </button>
        </div>
        <div className={"pr-msg " + (msg.visibles?.ok === false ? "err" : "good")} role="status">
          {msg.visibles?.text || (ajustes.preciosVisibles ? "" : "El catálogo muestra «Consultar»")}
        </div>
      </div>

      {/* ---------- Precio del real ---------- */}
      <div className="pr-card pr-real">
        <h2>Precio del real</h2>
        <div className="pr-enuso">En uso: {enUso}</div>
        <form className="pr-centro" onSubmit={guardarManual}>
          <label className="pr-mini" htmlFor="pr-manual">Manual</label>
          <Monto value={manualTxt} onChange={setManualTxt} placeholder="Vacío = tiempo real" label="Cotización manual: pesos por 1 real" step="0.01" />
          <button type="submit" className={"pr-guardar ancho" + (manualCambio ? " activo" : "")} disabled={busy || !manualCambio}>Guardar</button>
          <span className={"pr-mini naranja" + (manualActiva ? " inactiva" : "")} id="pr-live">
            Cotización en tiempo real{manualActiva ? " (inactiva)" : ""}
          </span>
          <button type="button" className="pr-api" onClick={() => { setFuente(ajustes.fuenteApi); setApiAbierta(true); }}>
            <GearIcon /> Configurar API
          </button>
        </form>
        <div className={"pr-msg " + (msg.real?.ok === false ? "err" : "good")} role="status">{msg.real?.text}</div>
      </div>

      {/* ---------- Configurar API ---------- */}
      {apiAbierta && (
        <div className="pr-fondo" onClick={() => setApiAbierta(false)}>
          <div className="pr-modal" role="dialog" aria-modal="true" aria-label="Configurar API" onClick={e => e.stopPropagation()}>
            <h2>Configurar API</h2>
            <p className="meta">Origen de la cotización en tiempo real del real brasileño en pesos argentinos.</p>
            <div className="pr-opciones">
              {OPCIONES_API.map(o => (
                <label key={o.id} className={"pr-opcion" + (fuente === o.id ? " elegida" : "")}>
                  <input type="radio" name="fuente-api" checked={fuente === o.id} onChange={() => setFuente(o.id)} />
                  <span><b>{o.nombre}</b><small>{o.detalle}</small></span>
                </label>
              ))}
            </div>
            {manualActiva && <p className="meta">Hay una cotización manual cargada: mientras esté, la de tiempo real queda inactiva.</p>}
            <div className="row" style={{ justifyContent: "center" }}>
              <button type="button" className="ok" onClick={guardarFuente} disabled={busy}>Guardar</button>
              <button type="button" className="sec" onClick={() => setApiAbierta(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
