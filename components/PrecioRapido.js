"use client";
import { useState } from "react";
import { getSupabase } from "../lib/supabase";
import { money, reales } from "../lib/constants";
import { precioFinal } from "../lib/precio";

// Edición rápida del precio original en reales, desde la lista de productos del admin.
// Sirve para ponerle precio a un producto que no tiene y para actualizar uno que ya lo tiene.
export default function PrecioRapido({ model, cotizacion, ganancia, onSaved }) {
  const guardado = model.precio_brl;
  const [txt, setTxt] = useState(guardado == null ? "" : String(guardado));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null); // { text, ok }

  const valor = Number(txt);
  const valido = txt.trim() !== "" && Number.isFinite(valor) && valor > 0;
  const cambio = valido && valor !== guardado;

  // lo que se está viendo ahora y lo que pasaría con el valor escrito
  const actual = precioFinal(model, cotizacion, ganancia);
  const nuevo = valido ? precioFinal({ precio_brl: valor }, cotizacion, ganancia) : null;

  async function guardar(e) {
    e.preventDefault();
    if (!cambio) return;
    setSaving(true);
    setMsg(null);
    const { error } = await getSupabase()
      .from("catalog_models")
      .update({ precio_brl: valor })
      .eq("id", model.id);
    setSaving(false);
    if (error) return setMsg({ text: error.message, ok: false });
    onSaved(model.id, valor);
    setMsg({ text: "Guardado", ok: true });
  }

  return (
    <form className="precio-rapido" onSubmit={guardar}>
      <b>{actual ? money(actual) : "Sin precio"}</b>
      {guardado == null && model.precio > 0 && (
        <div className="meta">Precio viejo, sin reales</div>
      )}
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        <input
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          placeholder="R$"
          value={txt}
          onChange={e => { setTxt(e.target.value); setMsg(null); }}
          aria-label={`Precio original en reales de ${model.nombre}`}
        />
        <button type="submit" className="small ok" disabled={!cambio || saving}>
          {saving ? "..." : "Guardar"}
        </button>
      </div>
      {cambio && nuevo && actual !== nuevo && (
        <div className="meta">Pasaría a {money(nuevo)} ({reales(valor)})</div>
      )}
      {cambio && !nuevo && cotizacion == null && (
        <div className="meta">Sin cotización: se guarda igual, el precio se calcula después</div>
      )}
      {msg && <div className={"msg " + (msg.ok ? "good" : "err")} style={{ fontSize: 12 }}>{msg.text}</div>}
    </form>
  );
}
