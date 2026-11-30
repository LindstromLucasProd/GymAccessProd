import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { IconCash, IconChevronRight, IconPackage, IconPencil, IconPlus, IconSearch, IconSliders, IconX } from '../../components/Icons';
import { Choice, MethodIcon, Modal } from '../../components/ui';
import { ajustarProducto, guardarProducto, movimientosDe, reponerProducto, todosLosProductos, type MovimientoStock } from '../../data/caja';
import { useStore } from '../../data/store';
import { METHOD_LIST, type MethodId } from '../../data/types';
import { estadoStock, fmtDia, type Producto } from '../../lib/caja';
import { dayKey, fmtTime } from '../../lib/dates';
import { fmtMoney, norm } from '../../lib/format';
import { useAdmin } from './AdminContext';
import { PageHead } from './shared';
import { VentaModal } from './VentaModal';
import './caja/caja.css';

const soloNumeros = (v: string, max = 9) => v.replace(/\D/g, '').slice(0, max);
const plata = (v: string) => (v ? '$' + Number(v).toLocaleString('es-AR') : '');

function StockTag({ p }: { p: Pick<Producto, 'stock' | 'stockMinimo'> }) {
  const e = estadoStock(p);
  if (e === 'sin') return <span className="tag tag-no">Sin stock</span>;
  if (e === 'bajo') return <span className="tag tag-y">Stock bajo</span>;
  return null;
}

function Interruptor({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="switch-track" aria-hidden="true" />
      <span className="switch-label">{on ? 'Activo' : 'Inactivo'}</span>
    </label>
  );
}

type Modo =
  | { tipo: 'venta' }
  | { tipo: 'nuevo' }
  | { tipo: 'editar'; p: Producto }
  | { tipo: 'reponer'; p: Producto }
  | { tipo: 'ajustar'; p: Producto }
  | null;

/** Productos que se venden en el mostrador: alta, stock y «Venta de producto» (para cobrarle a un alumno está Registrar cobro). */
export default function Productos() {
  const { toast, cambios, refrescar } = useAdmin();
  const { today } = useStore();
  const [lista, setLista] = useState<Producto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState<'todos' | 'bajo' | 'sin' | 'inactivos'>('todos');
  const [selId, setSelId] = useState<string | null>(null);
  const [movs, setMovs] = useState<MovimientoStock[] | null>(null);
  const [modo, setModo] = useState<Modo>(null);

  const cargar = useCallback(async () => {
    try {
      setLista(await todosLosProductos());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar, cambios]);
  useEffect(() => {
    setMovs(null);
    if (!selId) return;
    movimientosDe(selId).then(setMovs, () => setMovs([]));
  }, [selId, lista]);

  const xs = useMemo(() => lista ?? [], [lista]);
  const cuenta = {
    todos: xs.length,
    bajo: xs.filter((p) => p.activo && estadoStock(p) === 'bajo').length,
    sin: xs.filter((p) => p.activo && estadoStock(p) === 'sin').length,
    inactivos: xs.filter((p) => !p.activo).length,
  };
  const visibles = useMemo(() => {
    const t = norm(q.trim());
    return xs.filter((p) => {
      if (t && !norm(p.nombre).includes(t)) return false;
      if (filtro === 'bajo') return p.activo && estadoStock(p) === 'bajo';
      if (filtro === 'sin') return p.activo && estadoStock(p) === 'sin';
      if (filtro === 'inactivos') return !p.activo;
      return true;
    });
  }, [xs, q, filtro]);
  const sel = xs.find((p) => p.id === selId) ?? null;

  const listo = (msg: string) => {
    setModo(null);
    toast(msg);
    void cargar();
  };
  const cambiarActivo = async (p: Producto, activo: boolean) => {
    try {
      await guardarProducto({ id: p.id, nombre: p.nombre, precio: p.precio, stockMinimo: p.stockMinimo, activo });
      toast(`${p.nombre}: ${activo ? 'activo' : 'inactivo'}`);
      void cargar();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };

  return (
    <main className="page caja">
      <PageHead title="Productos">
        <button type="button" className="btn btn-y" onClick={() => setModo({ tipo: 'venta' })} disabled={!lista}>
          <IconCash size={20} sw={2.4} />
          Venta de producto
        </button>
        <button type="button" className="btn btn-s" onClick={() => setModo({ tipo: 'nuevo' })}>
          <IconPlus size={20} sw={2.4} />
          Nuevo producto
        </button>
      </PageHead>
      <span className="caja-kpi-nota caja-sub">Cada venta descuenta el stock y queda registrada en la Caja.</span>

      <div className="caja-filtros caja-filtros-fila">
        <label className="search-box">
          <IconSearch size={20} sw={2.4} />
          <input placeholder="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar producto" />
        </label>
        <div className="chips caja-chips" role="group" aria-label="Filtro">
          {(
            [
              ['todos', 'Todos'],
              ['bajo', 'Stock bajo'],
              ['sin', 'Sin stock'],
              ['inactivos', 'Inactivos'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip${filtro === id ? ' is-on' : ''}`}
              aria-pressed={filtro === id}
              onClick={() => setFiltro(id)}
            >
              <span className="num">{cuenta[id]}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="admin-banner" role="alert">
          <span>{error}</span>
          <button className="btn btn-s" onClick={() => void cargar()}>
            Reintentar
          </button>
        </div>
      )}

      <div className="caja-lista-y-detalle">
        <div className="caja-lista">
          <div className={`caja-tabla${sel ? ' is-angosta' : ''}`}>
            <div className="caja-tabla-head caja-cols-productos" aria-hidden="true">
              <span>Producto</span>
              <span className="a-der">Precio</span>
              <span>Stock</span>
              <span>Mínimo</span>
              <span>Estado</span>
              <span />
            </div>
            {visibles.map((p) => (
              <div
                key={p.id}
                className={`caja-tabla-fila caja-cols-productos is-estatica${selId === p.id ? ' is-on' : ''}${p.activo ? '' : ' is-inactivo'}`}
              >
                <button
                  type="button"
                  className="caja-prod-nombre"
                  onClick={() => setSelId(selId === p.id ? null : p.id)}
                  aria-pressed={selId === p.id}
                >
                  <span className="cobro-avatar" aria-hidden="true">
                    <IconPackage size={18} sw={2.2} />
                  </span>
                  <span className="row-title ellipsis">{p.nombre}</span>
                  <IconChevronRight size={16} sw={2.4} />
                </button>
                <span className="num a-der caja-monto">{fmtMoney(p.precio)}</span>
                <span className="caja-stock">
                  <span className={`num${p.stock === 0 ? ' cobro-rojo' : ''}`}>{p.stock}</span>
                  <small>u.</small>
                  <StockTag p={p} />
                </span>
                <span className="is-suave">mín. {p.stockMinimo}</span>
                <Interruptor on={p.activo} onChange={(v) => void cambiarActivo(p, v)} label={`${p.nombre} activo`} />
                <span className="caja-pend-acciones">
                  <button type="button" className="btn btn-s btn-chico" onClick={() => setModo({ tipo: 'reponer', p })}>
                    <IconPlus size={16} sw={2.4} />
                    Reponer
                  </button>
                  <button type="button" className="btn btn-ghost btn-chico" onClick={() => setModo({ tipo: 'ajustar', p })}>
                    <IconSliders size={16} sw={2.2} />
                    Ajustar
                  </button>
                </span>
              </div>
            ))}
            {lista && !visibles.length && (
              <div className="empty">{xs.length ? 'Ningún producto con ese filtro' : 'Todavía no cargaste productos'}</div>
            )}
            {!lista && !error && <div className="empty">Cargando…</div>}
          </div>
        </div>

        {sel && (
          <aside className="card caja-detalle" aria-label={`Producto ${sel.nombre}`}>
            <div className="tile-label">
              <span>Producto</span>
              <button type="button" className="icon-btn tile-actions" onClick={() => setSelId(null)} aria-label="Cerrar">
                <IconX size={18} sw={2.4} />
              </button>
            </div>
            <span className="caja-prod-titulo">{sel.nombre}</span>
            <div className="caja-prod-cifras">
              <div>
                <span className="cobro-label">Stock</span>
                <span className="num caja-cifra">{sel.stock}</span>
              </div>
              <div>
                <span className="cobro-label">Precio</span>
                <span className="num">{fmtMoney(sel.precio)}</span>
              </div>
              <StockTag p={sel} />
            </div>
            <span className="caja-kpi-nota">El mínimo es {sel.stockMinimo}.</span>
            <div className="caja-prod-botones">
              <button type="button" className="btn btn-s" onClick={() => setModo({ tipo: 'reponer', p: sel })}>
                <IconPlus size={18} sw={2.4} />
                Reponer
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setModo({ tipo: 'ajustar', p: sel })}>
                <IconSliders size={18} sw={2.2} />
                Ajustar
              </button>
              <button type="button" className="icon-btn" onClick={() => setModo({ tipo: 'editar', p: sel })} aria-label="Editar producto">
                <IconPencil size={18} sw={2.2} />
              </button>
            </div>
            <span className="cobro-label">Movimientos de stock</span>
            <ul className="rows">
              {(movs ?? []).map((m) => (
                <li key={m.id} className="row caja-mov">
                  <span className="row-main">
                    <span className="row-title">
                      {{ alta: 'Alta', venta: 'Venta', reposicion: 'Reposición', ajuste: 'Ajuste', anulacion: 'Venta anulada' }[m.tipo]}
                    </span>
                    <span className="row-sub">
                      {fmtDia(dayKey(m.at), today)} {fmtTime(m.at)}
                      {m.motivo ? ` · ${m.motivo}` : ''}
                      {m.costo ? ` · costo ${fmtMoney(m.costo)}` : ''}
                    </span>
                  </span>
                  <span className={`num caja-monto${m.cantidad < 0 ? ' is-suave' : ''}`}>
                    {m.cantidad > 0 ? '+' : '−'}
                    {Math.abs(m.cantidad)}
                  </span>
                </li>
              ))}
              {movs && !movs.length && <li className="empty">Sin movimientos</li>}
              {!movs && <li className="empty">Cargando…</li>}
            </ul>
          </aside>
        )}
      </div>

      {modo?.tipo === 'venta' && (
        <VentaModal
          productos={xs.filter((p) => p.activo)}
          onClose={() => setModo(null)}
          onDone={(msg) => {
            setModo(null);
            toast(msg);
            refrescar(); // vuelve a cargar los productos y la Caja
          }}
          onError={() => void cargar()}
        />
      )}
      {(modo?.tipo === 'nuevo' || modo?.tipo === 'editar') && (
        <ProductoModal producto={modo.tipo === 'editar' ? modo.p : undefined} onClose={() => setModo(null)} onDone={listo} />
      )}
      {modo?.tipo === 'reponer' && <ReponerModal p={modo.p} onClose={() => setModo(null)} onDone={listo} />}
      {modo?.tipo === 'ajustar' && <AjustarModal p={modo.p} onClose={() => setModo(null)} onDone={listo} />}
    </main>
  );
}

function ProductoModal({ producto, onClose, onDone }: { producto?: Producto; onClose: () => void; onDone: (msg: string) => void }) {
  const [nombre, setNombre] = useState(producto?.nombre ?? '');
  const [precio, setPrecio] = useState(producto ? String(producto.precio) : '');
  const [stock, setStock] = useState('');
  const [minimo, setMinimo] = useState(producto ? String(producto.stockMinimo) : '');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!nombre.trim()) return setError('Falta el nombre.');
    if (!Number(precio)) return setError('Falta el precio de venta.');
    setEnviando(true);
    try {
      await guardarProducto({
        id: producto?.id,
        nombre: nombre.trim(),
        precio: Number(precio),
        stockMinimo: Number(minimo) || 0,
        activo: producto?.activo ?? true,
        stockInicial: producto ? undefined : Number(stock) || 0,
      });
      onDone(producto ? `${nombre.trim()} guardado` : `${nombre.trim()} creado`);
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };
  return (
    <Modal title={producto ? 'Editar producto' : 'Nuevo producto'} onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Nombre</span>
          <input
            className="input"
            autoFocus
            maxLength={60}
            placeholder="Ej.: Agua 500 ml"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Precio de venta</span>
          <input
            className="input num cobro-monto"
            inputMode="numeric"
            placeholder="$0"
            value={plata(precio)}
            onChange={(e) => setPrecio(soloNumeros(e.target.value))}
          />
        </label>
        <div className="form-grid">
          {!producto && (
            <label className="field">
              <span>Stock inicial</span>
              <input
                className="input num cobro-monto"
                inputMode="numeric"
                placeholder="0"
                value={stock}
                onChange={(e) => setStock(soloNumeros(e.target.value, 6))}
              />
            </label>
          )}
          <label className="field">
            <span>Stock mínimo</span>
            <input
              className="input num cobro-monto"
              inputMode="numeric"
              placeholder="0"
              value={minimo}
              onChange={(e) => setMinimo(soloNumeros(e.target.value, 6))}
            />
          </label>
        </div>
        <span className="cobro-nota">Con {Number(minimo) || 0} o menos aparece «stock bajo».</span>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-y btn-xl" disabled={enviando}>
          {enviando ? 'Guardando…' : producto ? 'Guardar' : 'Crear producto'}
        </button>
      </form>
    </Modal>
  );
}

const medioOpts = (['efectivo', 'transferencia', 'mercadopago'] as MethodId[])
  .map((id) => METHOD_LIST.find((m) => m.id === id)!)
  .map((x) => ({
    id: x.id,
    label: (
      <>
        <MethodIcon method={x.id} size={20} />
        {x.label}
      </>
    ),
  }));

function ReponerModal({ p, onClose, onDone }: { p: Producto; onClose: () => void; onDone: (msg: string) => void }) {
  const [cant, setCant] = useState('');
  const [costo, setCosto] = useState('');
  const [gasto, setGasto] = useState(true);
  const [medio, setMedio] = useState<MethodId>('efectivo');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const n = Number(cant) || 0;
  const c = Number(costo) || 0;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!n) return setError('Cargá cuántas unidades entran.');
    if (gasto && !c) return setError('Para registrarlo como gasto, cargá el costo.');
    setEnviando(true);
    try {
      await reponerProducto(p.id, n, c || null, gasto && c > 0, medio);
      onDone(`${p.nombre}: +${n} u.${gasto && c ? ` · gasto de ${fmtMoney(c)}` : ''}`);
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };
  return (
    <Modal title="Reponer" onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <span className="cobro-nota">
          {p.nombre} · hay {p.stock} u., mínimo {p.stockMinimo}
        </span>
        <label className="field">
          <span>Cantidad que entra</span>
          <input
            className="input num cobro-monto is-big"
            autoFocus
            inputMode="numeric"
            placeholder="0"
            value={cant}
            onChange={(e) => setCant(soloNumeros(e.target.value, 6))}
          />
        </label>
        <label className="field">
          <span>
            Costo total <small className="cobro-nota">· opcional</small>
          </span>
          <input
            className="input num cobro-monto"
            inputMode="numeric"
            placeholder="$0"
            value={plata(costo)}
            onChange={(e) => setCosto(soloNumeros(e.target.value))}
          />
          {n > 0 && c > 0 && <span className="cobro-nota">{fmtMoney(Math.round(c / n))} por unidad</span>}
        </label>
        <label className="cobro-check">
          <input type="checkbox" checked={gasto} onChange={(e) => setGasto(e.target.checked)} />
          <span className="row-main">
            <span className="row-title">Registrar como gasto</span>
            <span className="row-sub">Compra de productos</span>
          </span>
        </label>
        {gasto && <Choice label="Medio de pago del gasto" options={medioOpts} value={medio} onChange={setMedio} />}
        <div className="caja-flecha">
          <div>
            <span className="cobro-label">Stock ahora</span>
            <span className="num">{p.stock}</span>
          </div>
          <IconChevronRight size={20} sw={2.6} />
          <div>
            <span className="cobro-label">Stock nuevo</span>
            <span className="num">{p.stock + n}</span>
          </div>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-y btn-xl" disabled={enviando}>
          {enviando ? 'Guardando…' : n ? `Reponer ${n} u.` : 'Reponer'}
        </button>
      </form>
    </Modal>
  );
}

const MOTIVOS = [
  { id: 'rotura', label: 'Rotura' },
  { id: 'vencimiento', label: 'Vencimiento' },
  { id: 'conteo', label: 'Conteo' },
] as const;

function AjustarModal({ p, onClose, onDone }: { p: Producto; onClose: () => void; onDone: (msg: string) => void }) {
  const [signo, setSigno] = useState<'restar' | 'sumar'>('restar');
  const [cant, setCant] = useState('1');
  const [motivo, setMotivo] = useState<'rotura' | 'vencimiento' | 'conteo' | ''>('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const n = Number(cant) || 0;
  const delta = signo === 'restar' ? -n : n;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!n) return setError('Cargá la cantidad.');
    if (!motivo) return setError('Elegí el motivo del ajuste.');
    if (p.stock + delta < 0) return setError(`No podés restar más de lo que hay (quedan ${p.stock}).`);
    setEnviando(true);
    try {
      await ajustarProducto(p.id, delta, motivo, nota.trim());
      onDone(`${p.nombre}: ${delta > 0 ? '+' : '−'}${n} u.`);
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };
  return (
    <Modal title="Ajustar stock" onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <span className="cobro-nota">
          {p.nombre} · hay {p.stock} u.
        </span>
        <div className="seg seg-full" role="tablist" aria-label="Sumar o restar">
          {(['restar', 'sumar'] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={signo === s}
              className={signo === s ? 'is-on' : ''}
              onClick={() => setSigno(s)}
            >
              {s === 'restar' ? 'Restar' : 'Sumar'}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Cantidad</span>
          <input
            className="input num cobro-monto is-big"
            autoFocus
            inputMode="numeric"
            value={cant}
            onChange={(e) => setCant(soloNumeros(e.target.value, 6))}
          />
        </label>
        <div className="field">
          <span>Motivo</span>
          <Choice
            label="Motivo del ajuste"
            options={MOTIVOS.map((m) => ({ id: m.id, label: m.label }))}
            value={motivo as 'rotura'}
            onChange={(v) => setMotivo(v)}
          />
        </div>
        <label className="field">
          <span>
            Nota <small className="cobro-nota">· opcional</small>
          </span>
          <input className="input" maxLength={100} value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
        <div className="caja-flecha">
          <div>
            <span className="cobro-label">Stock ahora</span>
            <span className="num">{p.stock}</span>
          </div>
          <IconChevronRight size={20} sw={2.6} />
          <div>
            <span className="cobro-label">Stock nuevo</span>
            <span className={`num${p.stock + delta < 0 ? ' cobro-rojo' : ''}`}>{p.stock + delta}</span>
          </div>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-y btn-xl" disabled={enviando}>
          {enviando ? 'Guardando…' : 'Ajustar stock'}
        </button>
      </form>
    </Modal>
  );
}
