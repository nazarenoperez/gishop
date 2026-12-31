"use client";
import { useCallback, useEffect, useState } from "react";
import Header from "../../components/Header";
import ModelForm from "../../components/ModelForm";
import PrecioRapido from "../../components/PrecioRapido";
import { getSupabase } from "../../lib/supabase";
import { fetchModels } from "../../lib/queries";
import { fetchAjustes, resolverCotizacion, gananciaDe, AJUSTES_INICIALES } from "../../lib/precio";
import PreciosAjustes from "../../components/PreciosAjustes";
import { BUCKET, listaMarcas, tipoLabel, subtipoLabel, edadLabel, generoLabel } from "../../lib/constants";

const ADMIN_EMAIL = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "").toLowerCase();

export default function AdminPage() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(null);
  const [loginMsg, setLoginMsg] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [models, setModels] = useState([]);
  const [editing, setEditing] = useState(null); // null | "new" | modelo
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [cotizacion, setCotizacion] = useState(undefined); // undefined = cargando, null = no disponible
  const [ajustes, setAjustes] = useState(AJUSTES_INICIALES);
  const [abiertos, setAbiertos] = useState(() => new Set()); // modelos con el detalle desplegado
  const [stockBusy, setStockBusy] = useState(() => new Set());

  // La verificación real la hacen las políticas RLS de Supabase;
  // esto solo decide qué pantalla mostrar.
  const isAdmin = !!session && (session.user.email || "").toLowerCase() === ADMIN_EMAIL;

  useEffect(() => {
    const sb = getSupabase();
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session && !isAdmin) {
      getSupabase().auth.signOut();
      setLoginMsg("Esta cuenta no tiene permisos de administrador");
    }
  }, [session, isAdmin]);

  const load = useCallback(async () => {
    try {
      setModels(await fetchModels());
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchAjustes()
      .catch(() => AJUSTES_INICIALES)
      .then(a => { setAjustes(a); return resolverCotizacion(a); })
      .then(setCotizacion);
  }, [isAdmin]);

  async function login(e) {
    e.preventDefault();
    setLoginMsg("");
    setLoggingIn(true);
    const form = new FormData(e.currentTarget);
    const { error } = await getSupabase().auth.signInWithPassword({
      email: form.get("email"),
      password: form.get("password")
    });
    if (error) setLoginMsg(error.message);
    setLoggingIn(false);
  }

  // Ajuste directo de stock desde el listado, sin abrir el formulario de edición.
  async function adjustStock(variant, delta) {
    if (stockBusy.has(variant.id)) return;
    const nextStock = Math.max(0, Number(variant.stock || 0) + delta);
    if (nextStock === Number(variant.stock || 0)) return;

    setStockBusy(prev => new Set(prev).add(variant.id));
    const { error } = await getSupabase()
      .from("catalog_variants")
      .update({ stock: nextStock })
      .eq("id", variant.id);

    if (error) {
      alert(error.message);
    } else {
      setModels(current => current.map(model => ({
        ...model,
        colors: model.colors.map(color => ({
          ...color,
          variants: color.variants.map(v => v.id === variant.id ? { ...v, stock: nextStock } : v)
        }))
      })));
    }
    setStockBusy(prev => {
      const next = new Set(prev);
      next.delete(variant.id);
      return next;
    });
  }

  // tras guardar ajustes de precios: se actualizan y se recalcula la cotización en uso
  function cambiaronAjustes(a) {
    setAjustes(a);
    setCotizacion(undefined);
    resolverCotizacion(a).then(setCotizacion);
  }

  // despliega o pliega el detalle (colores / talles / stock) de un modelo
  const setAbierto = (id, abierto) =>
    setAbiertos(prev => {
      if (prev.has(id) === abierto) return prev;
      const next = new Set(prev);
      if (abierto) next.add(id); else next.delete(id);
      return next;
    });

  // actualiza el precio en reales de un producto sin recargar la lista
  function savePrecio(id, precio_brl) {
    setModels(ms => ms.map(m => (m.id === id ? { ...m, precio_brl } : m)));
  }

  async function removeModel(m) {
    if (!confirm(`¿Eliminar "${m.nombre}" con todos sus colores y fotos?`)) return;
    const sb = getSupabase();
    const paths = m.colors.flatMap(c => c.images.map(i => i.path));
    const { error } = await sb.from("catalog_models").delete().eq("id", m.id);
    if (error) return alert(error.message);
    if (paths.length) await sb.storage.from(BUCKET).remove(paths);
    load();
  }

  const lista = models.filter(m =>
    !q.trim() || `${m.nombre} ${m.marca}`.toLowerCase().includes(q.trim().toLowerCase())
  );

  return (
    <>
      <Header current="admin">
        {isAdmin && (
          <button className="link" style={{ color: "var(--bad)" }} onClick={() => getSupabase().auth.signOut()}>
            Salir
          </button>
        )}
      </Header>
      <main>
        {!ready && <div className="empty">Cargando...</div>}

        {ready && !isAdmin && (
          <div className="card login">
            <h2 style={{ marginTop: 0 }}>Ingresar</h2>
            <form onSubmit={login}>
              <label>Email<input name="email" type="email" required autoComplete="username" /></label>
              <label>Contraseña<input name="password" type="password" required autoComplete="current-password" /></label>
              <button type="submit" disabled={loggingIn}>{loggingIn ? "Entrando..." : "Entrar"}</button>
              {loginMsg && <div className="msg err">{loginMsg}</div>}
            </form>
          </div>
        )}

        {ready && isAdmin && (
          <>
            <PreciosAjustes ajustes={ajustes} cotizacion={cotizacion} onChange={cambiaronAjustes} />

            {editing ? (
              <ModelForm
                key={editing === "new" ? "new" : editing.id}
                model={editing === "new" ? null : editing}
                marcas={listaMarcas(models)}
                cotizacion={cotizacion?.valor}
                ajustes={ajustes}
                onCancel={() => setEditing(null)}
                onSaved={() => { setEditing(null); load(); }}
              />
            ) : (
              <div className="row" style={{ marginBottom: 18 }}>
                <button onClick={() => setEditing("new")}>+ Nuevo modelo</button>
              </div>
            )}

            <div className="card">
              <label style={{ maxWidth: 300, marginBottom: 14 }}>Buscar
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Modelo o marca..." />
              </label>
              {error && <div className="msg err" style={{ marginBottom: 10 }}>{error}</div>}
              <div className="row" style={{ marginBottom: 10 }}>
                <button type="button" className="small sec" onClick={() => setAbiertos(new Set(lista.map(m => m.id)))}>
                  Desplegar todo
                </button>
                <button type="button" className="small sec" onClick={() => setAbiertos(new Set())}>
                  Plegar todo
                </button>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead>
                    <tr>
                      <th>Foto</th><th>Modelo</th><th>Tipo</th><th>Precio</th>
                      <th>Colores / talles / stock</th><th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.length === 0 && (
                      <tr><td colSpan={6} className="empty">Sin resultados</td></tr>
                    )}
                    {lista.map(m => {
                      const thumb = m.colors.flatMap(c => c.images)[0];
                      return (
                        <tr key={m.id}>
                          <td>{thumb ? <img className="thumb-sm" src={thumb.url} alt="" /> : "—"}</td>
                          <td><b>{m.nombre}</b><div className="meta">{m.marca}</div></td>
                          <td>
                            <span className="badge">
                              {tipoLabel(m.tipo)}{m.subtipo ? ` · ${subtipoLabel(m.subtipo)}` : ""}
                            </span>
                            <div className="meta">
                              {m.generos.map(generoLabel).join(", ")} · {m.edades.map(edadLabel).join(", ")}
                            </div>
                          </td>
                          <td>
                            <PrecioRapido
                              key={m.id + ":" + (m.precio_brl ?? "")}
                              model={m}
                              cotizacion={cotizacion?.valor}
                              ganancia={gananciaDe(ajustes, m.subtipo)}
                              onSaved={savePrecio}
                            />
                          </td>
                          <td>
                            <details
                              className="detalle"
                              open={abiertos.has(m.id)}
                              onToggle={e => setAbierto(m.id, e.currentTarget.open)}
                            >
                              <summary>
                                <span className="detalle-titulo">
                                  {m.colors.length} {m.colors.length === 1 ? "color" : "colores"} · stock{" "}
                                  {m.colors.reduce((t, c) => t + c.variants.reduce((s, v) => s + v.stock, 0), 0)}
                                </span>
                                <span className="meta">{m.colors.map(c => c.color).join(", ")}</span>
                              </summary>
                              {m.colors.map(c => (
                                <div key={c.id} style={{ marginBottom: 10 }}>
                                  <b>{c.color}</b> <span className="meta">({c.images.length} fotos)</span>
                                  {c.variants.map(v => (
                                    <div className="stock-line" key={v.id}>
                                      <span className="badge">{v.talle}</span>
                                      <button type="button" className="small sec" disabled={stockBusy.has(v.id) || v.stock <= 0} onClick={() => adjustStock(v, -1)}>−</button>
                                      <b className={v.stock > 0 ? "ok-txt" : "no-txt"}>{v.stock}</b>
                                      <button type="button" className="small sec" disabled={stockBusy.has(v.id)} onClick={() => adjustStock(v, 1)}>+</button>
                                    </div>
                                  ))}
                                </div>
                              ))}
                            </details>
                          </td>
                          <td>
                            <div className="row">
                              <button className="small" onClick={() => { setEditing(m); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
                              <button className="small danger" onClick={() => removeModel(m)}>Borrar</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}
