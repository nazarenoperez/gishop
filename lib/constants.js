export const BUCKET = "product-images";
export const MAX_MB = 5;

export const TIPOS = [
  { value: "gi", label: "Gi" },
  { value: "no-gi", label: "No-Gi" },
  { value: "otros", label: "Otros" }
];

// Subtipos disponibles según el tipo (todo producto tiene un subtipo)
export const SUBTIPOS = {
  gi: [
    { value: "kimonos", label: "Kimonos" },
    { value: "faixas", label: "Faixas" }
  ],
  "no-gi": [
    { value: "rushguard", label: "Rushguards" },
    { value: "shorts", label: "Shorts" }
  ],
  otros: [
    { value: "mochilas", label: "Mochilas" },
    { value: "remeras", label: "Remeras" },
    { value: "buzos", label: "Buzos" },
    { value: "gorras", label: "Gorras" }
  ]
};

// Sugerencias de marca (en el admin se puede escribir cualquier otra)
export const MARCAS = ["VOUK", "VITAL", "HYPERFLY", "FUTURE", "PROGRESS", "BEARFOOT"];

// Las marcas se guardan y se muestran siempre en mayúsculas
export const marcaUp = s => String(s ?? "").trim().toUpperCase();

// Sugerencias para el admin: las fijas más todas las marcas ya cargadas, sin repetir
export const listaMarcas = models =>
  [...new Set([...MARCAS, ...models.map(m => marcaUp(m.marca))].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));

export const EDADES = [
  { value: "adulto", label: "Adulto" },
  { value: "infantil", label: "Infantil" }
];

// "Modelo" en los filtros: para quién es el producto
export const GENEROS = [
  { value: "unisex", label: "Unisex" },
  { value: "masculino", label: "Masculino" },
  { value: "femenino", label: "Femenino" }
];

/* ---------- Talles ---------- */
const LETRAS = ["XS", "S", "M", "L", "XL", "XXL"];
const KIMONO_MASCULINOS = ["A0", "A1", "A2", "A2S", "A3", "A3S", "A4", "A5"];
// Kimonos de la marca KINGZ: tienen su propia tabla de talles (reemplaza a las de arriba)
export const MARCA_KINGZ = "KINGZ";
const KIMONO_KINGZ = [
  "A0", "A0L", "A00", "A1", "A1H", "A1L", "A2", "A2H", "A2L", "A3", "A3H", "A3L", "A4", "A5"
];
const KIMONO_FEMENINOS = ["F0", "F1", "F2", "F3", "F4", "F5"];
const KIMONO_INFANTILES = ["M0", "M1", "M2", "M3", "M4"];
const NOGI_INFANTIL = ["4", "6", "8", "10", "12"]; // rushguards y shorts infantiles
const FAIXAS = ["A0", "A1", "A2", "A3", "A4", "A5"];
// mochilas, remeras, buzos y gorras
const OTROS = [...LETRAS, "Único"];

// Orden en que se muestran los talles
export const TALLES = [
  ...LETRAS,
  // orden común de los talles A (incluye los de KINGZ y los A2S / A3S)
  "A0", "A0L", "A00", "A1", "A1H", "A1L", "A2", "A2H", "A2L", "A2S", "A3", "A3H", "A3L", "A3S", "A4", "A5",
  ...KIMONO_FEMENINOS, ...KIMONO_INFANTILES,
  ...NOGI_INFANTIL,
  "Único"
];

// Grupos de talles de un subtipo: [{ label, talles }].
// En kimonos dependen además de la edad y del modelo (unisex / masculino / femenino);
// una lista vacía de edades o generos significa "sin restricción".
export function gruposDeTalles(subtipo, { edades = [], generos = [], marca = "" } = {}) {
  // kimonos KINGZ: una sola tabla, sin distinguir edad ni modelo
  if (subtipo === "kimonos" && String(marca).trim().toUpperCase() === MARCA_KINGZ) {
    return [{ label: MARCA_KINGZ, talles: KIMONO_KINGZ }];
  }
  if (subtipo === "kimonos") {
    const edad = e => !edades.length || edades.includes(e);
    const genero = g => !generos.length || generos.includes("unisex") || generos.includes(g);
    return [
      edad("adulto") && genero("masculino") && { label: "Masculinos", talles: KIMONO_MASCULINOS },
      edad("adulto") && genero("femenino") && { label: "Femeninos", talles: KIMONO_FEMENINOS },
      edad("infantil") && { label: "Infantiles", talles: KIMONO_INFANTILES }
    ].filter(Boolean);
  }
  if (subtipo === "faixas") return [{ label: "Faixas", talles: FAIXAS }];
  if (subtipo === "rushguard" || subtipo === "shorts") {
    const adulto = !edades.length || edades.includes("adulto");
    const infantil = !edades.length || edades.includes("infantil");
    const grupos = [
      adulto && { label: "Adultos", talles: LETRAS },
      infantil && { label: "Infantiles", talles: NOGI_INFANTIL }
    ].filter(Boolean);
    // con una sola edad no hace falta separar por grupos
    return grupos.length === 1 ? [{ ...grupos[0], label: "Talles" }] : grupos;
  }
  if (SUBTIPOS.otros.some(s => s.value === subtipo)) return [{ label: "Talles", talles: OTROS }];
  return [];
}

export const tallesDe = (subtipo, opts) => gruposDeTalles(subtipo, opts).flatMap(g => g.talles);

export const tipoLabel = v => TIPOS.find(t => t.value === v)?.label ?? v;
export const subtipoLabel = v =>
  Object.values(SUBTIPOS).flat().find(s => s.value === v)?.label ?? v;

// Nombre de un valor del filtro "Producto": un tipo (Gi, No-Gi, Otros) o un subtipo
export const productoLabel = v =>
  TIPOS.some(t => t.value === v) ? tipoLabel(v) : subtipoLabel(v);

export const edadLabel = v => EDADES.find(e => e.value === v)?.label ?? v;
export const generoLabel = v => GENEROS.find(g => g.value === v)?.label ?? v;

export const reales = n =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const money = n =>
  Number(n || 0).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0
  });
