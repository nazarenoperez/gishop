import { getSupabase } from "./supabase";

// Precio final en pesos = precio original en reales × cotización del real + ganancia fija.
//   - precio_brl: precio original del producto en reales (se carga en el admin)
//   - cotización: cuántos pesos argentinos vale 1 real, consultada en tiempo real
//   - ganancia: monto fijo en pesos que se suma (se cambia desde el admin)

export const GANANCIA_INICIAL = 20000;

// Fuentes de cotización, en orden: si la primera falla se prueba la siguiente
const FUENTES = [
  {
    nombre: "AwesomeAPI",
    url: "https://economia.awesomeapi.com.br/json/last/BRL-ARS",
    leer: j => Number(j?.BRLARS?.ask)
  },
  {
    nombre: "open.er-api.com",
    url: "https://open.er-api.com/v6/latest/BRL",
    leer: j => Number(j?.rates?.ARS)
  }
];

const VIGENCIA_MS = 5 * 60 * 1000; // cuánto se reutiliza una cotización ya consultada
const CLAVE = "gishop:cotizacion";
let enCurso = null;

async function pedir(fuente) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(fuente.url, { signal: ctl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const valor = fuente.leer(await res.json());
    if (!Number.isFinite(valor) || valor <= 0) throw new Error("cotización inválida");
    return { valor, fuente: fuente.nombre, hora: Date.now() };
  } finally {
    clearTimeout(timer);
  }
}

// Devuelve { valor, fuente, hora } o null si ninguna fuente responde
export function fetchCotizacion() {
  try {
    const guardada = JSON.parse(sessionStorage.getItem(CLAVE) || "null");
    if (guardada && Date.now() - guardada.hora < VIGENCIA_MS) return Promise.resolve(guardada);
  } catch {}

  if (!enCurso) {
    enCurso = (async () => {
      for (const fuente of FUENTES) {
        try {
          const c = await pedir(fuente);
          try { sessionStorage.setItem(CLAVE, JSON.stringify(c)); } catch {}
          return c;
        } catch {}
      }
      return null;
    })().finally(() => { enCurso = null; });
  }
  return enCurso;
}

// Ajustes de precios guardados en la tabla catalog_settings (clave -> valor numérico)
export const AJUSTES_INICIALES = {
  ganancia: GANANCIA_INICIAL,  // ganancia fija en pesos
  preciosVisibles: true,       // false: el catálogo muestra "Consultar" en todos los productos
  cotizacionManual: null,      // pesos por 1 real, cargado a mano (null = no hay)
  usarManual: false            // true: se usa siempre la cotización manual
};

export async function fetchAjustes() {
  const { data, error } = await getSupabase().from("catalog_settings").select("clave, valor");
  if (error || !data) return AJUSTES_INICIALES;
  const v = Object.fromEntries(data.map(r => [r.clave, Number(r.valor)]));
  const manual = v.cotizacion_manual > 0 ? v.cotizacion_manual : null;
  return {
    ganancia: Number.isFinite(v.ganancia_ars) ? v.ganancia_ars : GANANCIA_INICIAL,
    preciosVisibles: v.precios_visibles === undefined ? true : v.precios_visibles !== 0,
    cotizacionManual: manual,
    usarManual: v.usar_cotizacion_manual === 1 && manual != null
  };
}

// Guarda solo los ajustes que se le pasan (los demás no se tocan)
export async function guardarAjustes(parcial) {
  const filas = [];
  if (parcial.ganancia !== undefined) filas.push({ clave: "ganancia_ars", valor: parcial.ganancia });
  if (parcial.preciosVisibles !== undefined) filas.push({ clave: "precios_visibles", valor: parcial.preciosVisibles ? 1 : 0 });
  if (parcial.cotizacionManual !== undefined) filas.push({ clave: "cotizacion_manual", valor: parcial.cotizacionManual ?? 0 });
  if (parcial.usarManual !== undefined) filas.push({ clave: "usar_cotizacion_manual", valor: parcial.usarManual ? 1 : 0 });
  const { error } = await getSupabase().from("catalog_settings").upsert(filas, { onConflict: "clave" });
  if (error) throw error;
}

// Cotización que se usa para calcular los precios: { valor, fuente } o null.
//   - Manual: siempre el valor cargado a mano.
//   - Automática: la de tiempo real; si no se puede consultar, el valor manual como respaldo.
export async function resolverCotizacion(ajustes) {
  const manual = ajustes.cotizacionManual > 0 ? { valor: ajustes.cotizacionManual, fuente: "manual" } : null;
  if (ajustes.usarManual && manual) return manual;
  const viva = await fetchCotizacion();
  if (viva) return viva;
  return manual ? { ...manual, fuente: "manual, de respaldo" } : null;
}

// precio_brl × cotización + ganancia, redondeado al peso.
// Los productos viejos, sin precio en reales, conservan el precio en pesos que tenían.
// Devuelve null si no se puede calcular (sin cotización o sin precio).
export function precioFinal(model, cotizacion, ganancia) {
  if (model.precio_brl > 0) {
    if (!cotizacion) return null;
    return Math.round(model.precio_brl * cotizacion + ganancia);
  }
  return model.precio > 0 ? model.precio : null;
}
