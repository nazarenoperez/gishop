"use client";
import { useState } from "react";
import { getSupabase } from "../lib/supabase";
import { precioFinal, gananciaDe, AJUSTES_INICIALES } from "../lib/precio";
import { BUCKET, MAX_MB, marcaUp, listaMarcas, money, reales, TIPOS, SUBTIPOS, EDADES, GENEROS, gruposDeTalles, tallesDe } from "../lib/constants";

let counter = 0;
const uid = () => `k${Date.now().toString(36)}${(counter++).toString(36)}`;

const newVariant = () => ({ key: uid(), talle: "", stock: 0 });
const newColor = () => ({
  key: uid(),
  id: null,          // id en la base (null = color nuevo)
  color: "",
  images: [],        // fotos ya guardadas: { id, url, path }
  removed: [],       // fotos guardadas que se van a borrar
  added: [],         // fotos nuevas por subir: { key, file, preview }
  photoOrder: [],    // orden visual combinado de fotos guardadas y nuevas
  variants: [newVariant()]
});

function initColors(model) {
  if (!model || !model.colors.length) return [newColor()];
  return model.colors.map(c => ({
    key: uid(),
    id: c.id,
    color: c.color,
    images: c.images,
    removed: [],
    added: [],
    photoOrder: c.images.map(i => `saved:${i.id}`),
    variants: c.variants.map(v => ({ key: uid(), talle: v.talle, stock: v.stock }))
  }));
}

async function removeFiles(paths) {
  const list = paths.filter(Boolean);
  if (list.length) await getSupabase().storage.from(BUCKET).remove(list);
}

// Grupo de casillas de selección múltiple
function Tildes({ titulo, opciones, valor, onChange }) {
  const toggle = v =>
    onChange(valor.includes(v) ? valor.filter(x => x !== v) : [...valor, v]);
  return (
    <fieldset className="tildes">
      <legend>{titulo}</legend>
      {opciones.map(o => (
        <label key={o.value}>
          <input type="checkbox" checked={valor.includes(o.value)} onChange={() => toggle(o.value)} />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

export default function ModelForm({ model, marcas = [], cotizacion, ajustes = AJUSTES_INICIALES, onSaved, onCancel }) {
  const [nombre, setNombre] = useState(model?.nombre ?? "");
  const [marca, setMarca] = useState(model?.marca ?? "");
  const [tipo, setTipo] = useState(model?.tipo ?? "gi");
  const [subtipo, setSubtipo] = useState(model?.subtipo ?? "");
  const ganancia = gananciaDe(ajustes, subtipo); // la ganancia fija depende del subtipo
  const [precioBrl, setPrecioBrl] = useState(model?.precio_brl ?? "");
  const [descripcion, setDescripcion] = useState(model?.descripcion ?? "");
  const [edades, setEdades] = useState(model?.edades ?? []);
  const [generos, setGeneros] = useState(model?.generos ?? []);
  const [colors, setColors] = useState(() => initColors(model));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null); // { text, ok }

  const fail = text => setMsg({ text, ok: false });

  // Talles que corresponden al subtipo, la edad y el modelo tildados
  const grupos = gruposDeTalles(subtipo, { edades, generos, marca });
  const permitidos = tallesDe(subtipo, { edades, generos, marca });

  // Un talle ya guardado que quedó fuera de la tabla se conserva,
  // para no perder stock al editar productos viejos
  const yaGuardado = (c, talle) =>
    subtipo === model?.subtipo &&
    !!model.colors.find(m => m.id === c.id)?.variants.some(v => v.talle === talle);

  const changeTipo = value => {
    if (value !== tipo) setSubtipo("");
    setTipo(value);
  };

  /* ---- helpers de estado ---- */
  const patchColor = (key, fn) =>
    setColors(cs => cs.map(c => (c.key === key ? { ...c, ...fn(c) } : c)));

  const addColor = () => setColors(cs => [...cs, newColor()]);
  const removeColor = key => setColors(cs => cs.filter(c => c.key !== key));

  const addVariant = key => patchColor(key, c => ({ variants: [...c.variants, newVariant()] }));
  const patchVariant = (ckey, vkey, patch) =>
    patchColor(ckey, c => ({ variants: c.variants.map(v => (v.key === vkey ? { ...v, ...patch } : v)) }));
  const removeVariant = (ckey, vkey) =>
    patchColor(ckey, c => ({ variants: c.variants.filter(v => v.key !== vkey) }));

  function addFiles(ckey, fileList) {
    const ok = [];
    for (const file of fileList) {
      if (!file.type.startsWith("image/")) { fail(`${file.name}: no es una imagen`); continue; }
      if (file.size > MAX_MB * 1024 * 1024) { fail(`${file.name} supera ${MAX_MB} MB`); continue; }
      ok.push({ key: uid(), file, preview: URL.createObjectURL(file), genero: "unisex" });
    }
    if (ok.length) patchColor(ckey, c => ({
      added: [...c.added, ...ok],
      photoOrder: [...c.photoOrder, ...ok.map(a => `added:${a.key}`)]
    }));
  }
  const setGeneroSaved = (ckey, id, genero) =>
    patchColor(ckey, c => ({ images: c.images.map(i => (i.id === id ? { ...i, genero } : i)) }));
  const setGeneroAdded = (ckey, akey, genero) =>
    patchColor(ckey, c => ({ added: c.added.map(a => (a.key === akey ? { ...a, genero } : a)) }));
  const removeSaved = (ckey, img) =>
    patchColor(ckey, c => ({
      images: c.images.filter(i => i.id !== img.id),
      removed: [...c.removed, img],
      photoOrder: c.photoOrder.filter(key => key !== `saved:${img.id}`)
    }));
  const removeAdded = (ckey, akey) =>
    patchColor(ckey, c => ({
      added: c.added.filter(a => a.key !== akey),
      photoOrder: c.photoOrder.filter(key => key !== `added:${akey}`)
    }));

  const movePhoto = (ckey, draggedKey, targetKey) => {
    if (!draggedKey || draggedKey === targetKey) return;
    patchColor(ckey, c => {
      const order = [...c.photoOrder];
      const from = order.indexOf(draggedKey);
      const to = order.indexOf(targetKey);
      if (from < 0 || to < 0) return {};
      order.splice(from, 1);
      order.splice(to, 0, draggedKey);
      return { photoOrder: order };
    });
  };

  const photoKey = photo => photo.kind === "saved"
    ? `saved:${photo.id}`
    : `added:${photo.key}`;

  const orderedPhotos = c => {
    const photos = [
      ...c.images.map(img => ({ ...img, kind: "saved" })),
      ...c.added.map(img => ({ ...img, kind: "added" }))
    ];
    const byKey = new Map(photos.map(photo => [photoKey(photo), photo]));
    return c.photoOrder.map(key => byKey.get(key)).filter(Boolean);
  };

  /* ---- validación ---- */
  function validate() {
    if (!nombre.trim()) return "Falta el nombre del modelo";
    if (!marca.trim()) return "Falta la marca";
    if (!subtipo) return "Elegí el subtipo";
    if (!(Number(precioBrl) > 0) && !(model?.precio > 0)) return "Falta el precio original en reales";
    if (!edades.length) return "Tildá la edad: Adulto y/o Infantil";
    if (!generos.length) return "Tildá el modelo: Unisex, Masculino o Femenino";
    if (!colors.length) return "Agregá al menos un color";
    const seen = new Set();
    for (const c of colors) {
      const name = c.color.trim();
      if (!name) return "Cada color necesita un nombre";
      if (seen.has(name.toLowerCase())) return `El color "${name}" está repetido`;
      seen.add(name.toLowerCase());
      if (c.images.length + c.added.length === 0) return `Subí al menos una foto para "${name}"`;
      if (!c.variants.length) return `Agregá al menos un talle para "${name}"`;
      const talles = c.variants.map(v => v.talle);
      if (talles.includes("")) return `Elegí todos los talles de "${name}"`;
      const mal = talles.find(t => !permitidos.includes(t) && !yaGuardado(c, t));
      if (mal) return `El talle ${mal} de "${name}" no corresponde a este producto`;
      if (new Set(talles).size !== talles.length) return `Hay talles repetidos en "${name}"`;
    }
    return null;
  }

  /* ---- guardar ---- */
  async function onSubmit(e) {
    e.preventDefault();
    setMsg(null);
    const problem = validate();
    if (problem) return fail(problem);

    setSaving(true);
    const sb = getSupabase();
    const isNew = !model;
    const uploaded = [];
    let modelId = model?.id;

    try {
      const row = {
        nombre: nombre.trim(),
        marca: marcaUp(marca),
        tipo,
        subtipo,
        edades,
        generos,
        precio_brl: precioBrl === "" ? null : Number(precioBrl),
        descripcion: descripcion.trim()
      };

      if (isNew) {
        const { data, error } = await sb.from("catalog_models").insert(row).select("id").single();
        if (error) throw error;
        modelId = data.id;
      } else {
        const { error } = await sb.from("catalog_models").update(row).eq("id", modelId);
        if (error) throw error;
      }

      // 1) colores quitados en el formulario (se borran con sus fotos y talles)
      const keep = new Set(colors.filter(c => c.id).map(c => c.id));
      const dropped = (model?.colors || []).filter(c => !keep.has(c.id));
      if (dropped.length) {
        const { error } = await sb.from("catalog_colors").delete().in("id", dropped.map(c => c.id));
        if (error) throw error;
        await removeFiles(dropped.flatMap(c => c.images.map(i => i.path)));
      }

      // 2) cada color: fila, talles, fotos
      for (let i = 0; i < colors.length; i++) {
        const c = colors[i];
        const crow = { color: c.color.trim(), orden: i };
        let colorId = c.id;

        if (colorId) {
          const { error } = await sb.from("catalog_colors").update(crow).eq("id", colorId);
          if (error) throw error;
        } else {
          const { data, error } = await sb
            .from("catalog_colors")
            .insert({ ...crow, model_id: modelId })
            .select("id")
            .single();
          if (error) throw error;
          colorId = data.id;
        }

        // talles: upsert de los actuales y borrado de los que ya no están
        const rows = c.variants.map(v => ({
          color_id: colorId,
          talle: v.talle,
          stock: Math.max(0, parseInt(v.stock, 10) || 0)
        }));
        const { error: upErr } = await sb
          .from("catalog_variants")
          .upsert(rows, { onConflict: "color_id,talle" });
        if (upErr) throw upErr;
        const lista = rows.map(r => `"${r.talle}"`).join(",");
        const { error: delVarErr } = await sb
          .from("catalog_variants")
          .delete()
          .eq("color_id", colorId)
          .not("talle", "in", `(${lista})`);
        if (delVarErr) throw delVarErr;

        // fotos que cambiaron de "para quién" (masculino / femenino / unisex)
        const originales = new Map(
          (model?.colors.find(m => m.id === c.id)?.images || []).map(i => [i.id, i.genero || "unisex"])
        );
        for (const img of c.images) {
          if (originales.has(img.id) && originales.get(img.id) !== (img.genero || "unisex")) {
            const { error } = await sb.from("catalog_images").update({ genero: img.genero }).eq("id", img.id);
            if (error) throw error;
          }
        }

        // fotos quitadas
        if (c.removed.length) {
          const { error } = await sb.from("catalog_images").delete().in("id", c.removed.map(r => r.id));
          if (error) throw error;
          await removeFiles(c.removed.map(r => r.path));
        }

        // Persistir el orden de las fotos guardadas, incluyendo las nuevas intercaladas.
        const ordenadas = orderedPhotos(c);
        for (let i = 0; i < ordenadas.length; i++) {
          const photo = ordenadas[i];
          if (photo.kind !== "saved") continue;
          const { error } = await sb.from("catalog_images")
            .update({ orden: i })
            .eq("id", photo.id);
          if (error) throw error;
        }

        // fotos nuevas, respetando exactamente la posición elegida en el formulario
        for (const a of c.added) {
          const ext = (a.file.name.split(".").pop() || "jpg").toLowerCase();
          const path = `${modelId}/${colorId}/${uid()}.${ext}`;
          const { error: upImgErr } = await sb.storage
            .from(BUCKET)
            .upload(path, a.file, { contentType: a.file.type, upsert: false });
          if (upImgErr) throw upImgErr;
          uploaded.push(path);
          const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(path);
          const { error } = await sb
            .from("catalog_images")
            .insert({
              color_id: colorId,
              url: pub.publicUrl,
              path,
              orden: c.photoOrder.indexOf(`added:${a.key}`),
              genero: a.genero
            });
          if (error) throw error;
        }
      }

      onSaved();
    } catch (err) {
      // Si era un modelo nuevo, deshacemos todo para no dejar datos a medias
      if (isNew && modelId) {
        await sb.from("catalog_models").delete().eq("id", modelId);
        await removeFiles(uploaded);
      }
      fail(err.message || "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  /* ---- UI ---- */
  return (
    <form className="card" onSubmit={onSubmit}>
      <h3 style={{ marginTop: 0 }}>{model ? "Editando modelo" : "Nuevo modelo"}</h3>

      <div className="form-grid">
        <label>Nombre del modelo
          <input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej: Classic Pro" required />
        </label>
        <label>Marca
          <input list="lista-marcas" value={marca} onChange={e => setMarca(e.target.value.toUpperCase())} required />
          <datalist id="lista-marcas">
            {marcas.map(m => <option key={m} value={m} />)}
          </datalist>
        </label>
        <label>Tipo
          <select value={tipo} onChange={e => changeTipo(e.target.value)}>
            {TIPOS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        <label>Subtipo
          <select value={subtipo} onChange={e => setSubtipo(e.target.value)} required>
            <option value="">Elegir...</option>
            {SUBTIPOS[tipo].map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label>Precio original (R$)
          <input type="number" min="0" step="0.01" value={precioBrl} onChange={e => setPrecioBrl(e.target.value)} />
        </label>
      </div>

      <div className="tildes-row">
        <Tildes titulo="Modelo" opciones={GENEROS} valor={generos} onChange={setGeneros} />
        <Tildes titulo="Edad" opciones={EDADES} valor={edades} onChange={setEdades} />
      </div>

      <div className="meta" style={{ marginTop: 10 }}>
        {Number(precioBrl) > 0 ? (
          cotizacion ? (
            <>Precio final: <b>{money(precioFinal({ precio_brl: Number(precioBrl) }, cotizacion, ganancia))}</b>
              {" "}= {reales(precioBrl)} × ${cotizacion.toLocaleString("es-AR", { maximumFractionDigits: 2 })} + {money(ganancia)} de ganancia</>
          ) : "No se pudo consultar la cotización del real: no se puede calcular el precio final ahora."
        ) : model?.precio > 0 ? (
          <>Este producto tiene un precio viejo en pesos ({money(model.precio)}). Cargá el precio en reales para que se calcule solo.</>
        ) : "Cargá el precio original en reales; el precio final en pesos se calcula solo."}
      </div>

      <label style={{ marginTop: 12 }}>Descripción (opcional)
        <textarea value={descripcion} onChange={e => setDescripcion(e.target.value)} />
      </label>

      <h4 style={{ margin: "22px 0 10px" }}>Colores, fotos y talles</h4>

      {colors.map(c => (
        <div className="color-card" key={c.key}>
          <div className="color-head">
            <label>Color
              <input
                value={c.color}
                onChange={e => patchColor(c.key, () => ({ color: e.target.value }))}
                placeholder="Ej: Negro"
              />
            </label>
            {colors.length > 1 && (
              <button type="button" className="small danger" onClick={() => removeColor(c.key)}>
                Quitar color
              </button>
            )}
          </div>

          <div className="meta">Fotos (la primera es la principal). Arrastrá las miniaturas para cambiar el orden. Elegí a qué modelo corresponde cada una: Unisex se ve siempre.</div>
          <div className="img-grid">
            {orderedPhotos(c).map((photo, i) => {
              const key = photoKey(photo);
              const isSaved = photo.kind === "saved";
              return (
                <div
                  className="img-tile"
                  key={key}
                  draggable
                  onDragStart={e => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", key);
                  }}
                  onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
                  onDrop={e => {
                    e.preventDefault();
                    movePhoto(c.key, e.dataTransfer.getData("text/plain"), key);
                  }}
                >
                  <img src={isSaved ? photo.url : photo.preview} alt="" draggable={false} />
                  {i === 0 && <span className="first">Principal</span>}
                  <button
                    type="button"
                    title="Quitar foto"
                    onClick={() => isSaved ? removeSaved(c.key, photo) : removeAdded(c.key, photo.key)}
                  >×</button>
                  <select
                    value={photo.genero || "unisex"}
                    onChange={e => isSaved
                      ? setGeneroSaved(c.key, photo.id, e.target.value)
                      : setGeneroAdded(c.key, photo.key, e.target.value)}
                    aria-label="Modelo de la foto"
                    onMouseDown={e => e.stopPropagation()}
                  >
                    {GENEROS.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
                  </select>
                </div>
              );
            })}
          </div>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={e => { addFiles(c.key, [...e.target.files]); e.target.value = ""; }}
          />
          <div className="meta" style={{ marginBottom: 12 }}>JPG, PNG o WEBP. Máximo {MAX_MB} MB por foto.</div>

          <div className="meta">Talles y stock de este color</div>
          {c.variants.map(v => (
            <div className="var-row" key={v.key}>
              <select
                value={v.talle}
                onChange={e => patchVariant(c.key, v.key, { talle: e.target.value })}
                disabled={!subtipo}
                aria-label="Talle"
              >
                <option value="">{subtipo ? "Talle..." : "Subtipo..."}</option>
                {v.talle && !permitidos.includes(v.talle) && (
                  <option value={v.talle}>{v.talle} (fuera de tabla)</option>
                )}
                {grupos.map(g => (
                  <optgroup key={g.label} label={g.label}>
                    {g.talles.map(t => <option key={t}>{t}</option>)}
                  </optgroup>
                ))}
              </select>
              <input
                type="number"
                min="0"
                step="1"
                value={v.stock}
                onChange={e => patchVariant(c.key, v.key, { stock: e.target.value })}
                aria-label="Stock"
              />
              <button type="button" className="small danger" onClick={() => removeVariant(c.key, v.key)}>
                Quitar
              </button>
            </div>
          ))}
          <button type="button" className="sec small" onClick={() => addVariant(c.key)}>+ Agregar talle</button>
        </div>
      ))}

      <button type="button" className="sec" onClick={addColor}>+ Agregar color</button>

      <div className="row" style={{ marginTop: 20 }}>
        <button type="submit" className="ok" disabled={saving}>
          {saving ? "Guardando..." : model ? "Actualizar" : "Guardar"}
        </button>
        <button type="button" className="sec" onClick={onCancel} disabled={saving}>Cancelar</button>
        {msg && <span className={"msg " + (msg.ok ? "good" : "err")}>{msg.text}</span>}
      </div>
    </form>
  );
}
