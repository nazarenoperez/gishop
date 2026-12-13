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

export async function fetchGanancia() {
  const { data, error } = await getSupabase()
    .from("catalog_settings")
    .select("valor")
    .eq("clave", "ganancia_ars")
    .maybeSingle();
  const valor = Number(data?.valor);
  return !error && Number.isFinite(valor) ? valor : GANANCIA_INICIAL;
}

export async function guardarGanancia(valor) {
  const { error } = await getSupabase()
    .from("catalog_settings")
    .upsert({ clave: "ganancia_ars", valor }, { onConflict: "clave" });
  if (error) throw error;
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
