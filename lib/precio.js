import { getSupabase } from "./supabase";

// Precio final en pesos = precio original en reales × cotización del real + ganancia fija.
//   - precio_brl: precio original del producto en reales (se carga en el admin)
//   - cotización: cuántos pesos argentinos vale 1 real, consultada en tiempo real
//   - ganancia: monto fijo en pesos que se suma, distinto para cada subtipo (se cambia desde el admin)

export const GANANCIA_INICIAL = 20000;

// Fuentes de cotización. La elegida en el admin ("Configurar API") puede ser una puntual
// o la automática, que prueba una tras otra y usa la primera que responde.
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

// Opciones para el selector del admin: 0 = automática, 1.. = una fuente puntual
export const OPCIONES_API = [
  { id: 0, nombre: "Automática", detalle: "Prueba AwesomeAPI y, si no responde, open.er-api.com" },
  ...FUENTES.map((f, i) => ({ id: i + 1, nombre: f.nombre, detalle: f.url }))
];

const VIGENCIA_MS = 5 * 60 * 1000; // cuánto se reutiliza una cotización ya consultada
const CLAVE = "gishop:cotizacion";
let enCurso = null; // { opcion, promesa }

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

// Devuelve { valor, fuente, hora } o null si no responde ninguna fuente de la opción elegida
export function fetchCotizacion(opcion = 0) {
  try {
    const guardada = JSON.parse(sessionStorage.getItem(CLAVE) || "null");
    if (guardada && guardada.opcion === opcion && Date.now() - guardada.hora < VIGENCIA_MS) {
      return Promise.resolve(guardada);
    }
  } catch {}

  if (!enCurso || enCurso.opcion !== opcion) {
    const fuentes = opcion > 0 && FUENTES[opcion - 1] ? [FUENTES[opcion - 1]] : FUENTES;
    const promesa = (async () => {
      for (const fuente of fuentes) {
        try {
          const c = { ...(await pedir(fuente)), opcion };
          try { sessionStorage.setItem(CLAVE, JSON.stringify(c)); } catch {}
          return c;
        } catch {}
      }
      return null;
    })().finally(() => { if (enCurso?.promesa === promesa) enCurso = null; });
    enCurso = { opcion, promesa };
  }
  return enCurso.promesa;
}

// Ajustes de precios guardados en la tabla catalog_settings (clave -> valor numérico)
export const AJUSTES_INICIALES = {
  ganancia: GANANCIA_INICIAL,  // ganancia fija general: la que se usa si un subtipo no tiene la suya
  ganancias: {},               // ganancia fija por subtipo: { kimonos: 20000, shorts: 15000, ... }
  fuenteApi: 0,                // 0 = automática; 1.. = fuente puntual (ver OPCIONES_API)
  preciosVisibles: true,       // false: el catálogo muestra "Consultar" en todos los productos
  cotizacionManual: null       // pesos por 1 real cargado a mano; si hay uno, reemplaza a la cotización automática
};

export async function fetchAjustes() {
  const { data, error } = await getSupabase().from("catalog_settings").select("clave, valor");
  if (error || !data) return AJUSTES_INICIALES;
  const v = Object.fromEntries(data.map(r => [r.clave, Number(r.valor)]));
  const manual = v.cotizacion_manual > 0 ? v.cotizacion_manual : null;
  return {
    ganancia: Number.isFinite(v.ganancia_ars) ? v.ganancia_ars : GANANCIA_INICIAL,
    ganancias: Object.fromEntries(
      Object.entries(v)
        .filter(([clave, valor]) => clave.startsWith("ganancia_") && clave !== "ganancia_ars" && Number.isFinite(valor))
        .map(([clave, valor]) => [clave.slice("ganancia_".length), valor])
    ),
    fuenteApi: Number.isInteger(v.fuente_api) && v.fuente_api >= 0 && v.fuente_api <= FUENTES.length ? v.fuente_api : 0,
    preciosVisibles: v.precios_visibles === undefined ? true : v.precios_visibles !== 0,
    cotizacionManual: manual
  };
}

// Guarda solo los ajustes que se le pasan (los demás no se tocan)
export async function guardarAjustes(parcial) {
  const filas = [];
  if (parcial.ganancia !== undefined) filas.push({ clave: "ganancia_ars", valor: parcial.ganancia });
  for (const [subtipo, valor] of Object.entries(parcial.ganancias || {})) filas.push({ clave: `ganancia_${subtipo}`, valor });
  if (parcial.fuenteApi !== undefined) filas.push({ clave: "fuente_api", valor: parcial.fuenteApi });
  if (parcial.preciosVisibles !== undefined) filas.push({ clave: "precios_visibles", valor: parcial.preciosVisibles ? 1 : 0 });
  if (parcial.cotizacionManual !== undefined) filas.push({ clave: "cotizacion_manual", valor: parcial.cotizacionManual ?? 0 });
  const { error } = await getSupabase().from("catalog_settings").upsert(filas, { onConflict: "clave" });
  if (error) throw error;
}

// Cotización que se usa para calcular los precios: { valor, fuente } o null.
//   - Si hay una cotización manual cargada, se usa esa y la automática queda inactiva
//     (ni siquiera se consulta).
//   - Si no hay manual, se usa la de tiempo real.
export async function resolverCotizacion(ajustes) {
  if (ajustes.cotizacionManual > 0) return { valor: ajustes.cotizacionManual, fuente: "manual" };
  return fetchCotizacion(ajustes.fuenteApi);
}

// Ganancia fija de un subtipo (kimonos, shorts...): la suya si la tiene, si no la general
export const gananciaDe = (ajustes, subtipo) => ajustes.ganancias?.[subtipo] ?? ajustes.ganancia;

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
