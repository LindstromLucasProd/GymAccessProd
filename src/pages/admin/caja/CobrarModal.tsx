import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ElegirComprobante } from '../../../components/Archivos';
import { adjuntarDespues, fijarComprobanteCobro } from '../../../lib/archivos';
import {
  IconAlert,
  IconCalendar,
  IconChevronRight,
  IconMinus,
  IconPackage,
  IconPencil,
  IconPlus,
  IconSearch,
  IconUserPlus,
  IconX,
} from '../../../components/Icons';
import { Choice, MethodIcon, Modal, StatusDot } from '../../../components/ui';
import { useAuth } from '../../../data/auth';
import { dayKey } from '../../../lib/dates';
import { cobrar, productosParaVender, rpcDeudas } from '../../../data/caja';
import { memberStatus, nextPaidUntil, useStore } from '../../../data/store';
import { METHOD_LIST, PLANS, PLAN_LIST, planDuration, type Member, type MethodId, type PlanId } from '../../../data/types';
import {
  DESCUENTO_MAX_ENTRENADOR,
  MOTIVOS_PRECIO,
  descuentoPct,
  elDia,
  estadoCuota,
  fmtCorta,
  partesDelPago,
  textoCobrar,
  validarCobro,
  type Deuda,
  type Producto,
} from '../../../lib/caja';
import { fmtDni, fmtMoney, initials } from '../../../lib/format';
import { useMemberSearch } from '../modals';
import './caja.css';

/** Efectivo primero: es el caso más común en el mostrador. */
const MEDIOS_ORDEN = (['efectivo', 'transferencia', 'mercadopago'] as MethodId[]).map((id) => METHOD_LIST.find((m) => m.id === id)!);
const soloNumeros = (v: string) => v.replace(/\D/g, '').slice(0, 9);
const plata = (v: string) => (v ? '$' + Number(v).toLocaleString('es-AR') : '');

/** Campo de monto en pesos: se escribe con números y se ve con el punto de miles. */
function Monto({
  id,
  value,
  onChange,
  big = false,
  disabled = false,
  label,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  big?: boolean;
  disabled?: boolean;
  label: string;
}) {
  return (
    <input
      id={id}
      className={`input num cobro-monto${big ? ' is-big' : ''}`}
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      value={plata(value)}
      placeholder="$0"
      disabled={disabled}
      onChange={(e) => onChange(soloNumeros(e.target.value))}
    />
  );
}

type Linea = { id: string; cantidad: number };
type Seleccion = { tipo: 'alumno'; dni: string } | { tipo: 'sin' } | null;

/**
 * «Registrar cobro» del mostrador. El caso normal sale en 3 toques: buscar alumno → medio → cobrar.
 * También lo usan los entrenadores con permiso. Lo que paga va primero a las deudas incluidas y después a lo nuevo
 * (lo reparte la base, función `cobrar`).
 */
export function CobrarModal({
  dni: dniInicial,
  deudaId,
  onClose,
  onDone,
  onAlta,
}: {
  dni?: string;
  /** Cobrar esta deuda: abre sin cuota, con la deuda incluida y su saldo como total. */
  deudaId?: string;
  onClose: () => void;
  onDone: (msg: string) => void;
  /** Pasar al alta de un alumno nuevo (con el DNI si se escribió uno que no está). */
  onAlta: (dni?: string) => void;
}) {
  const { byDni, today, prices, planActive, refresh, reactivar } = useStore();
  const { role } = useAuth();
  const esEntrenador = role !== 'admin';
  const precioDe = (p: PlanId) => prices?.[p] ?? 0;
  const planInicial = (m?: Member): PlanId =>
    m && planActive[m.plan] ? m.plan : (PLAN_LIST.find((p) => planActive[p.id])?.id ?? 'mensual');

  const inicial = dniInicial ? byDni.get(dniInicial) : undefined;
  const [sel, setSel] = useState<Seleccion>(inicial && !inicial.baja ? { tipo: 'alumno', dni: inicial.dni } : null);
  const [q, setQ] = useState('');
  const resultados = useMemberSearch(q);
  const elegido = sel?.tipo === 'alumno' ? byDni.get(sel.dni) : undefined;
  const m = elegido?.baja ? undefined : elegido;
  const sinAlumno = sel?.tipo === 'sin';

  // Deudas del alumno elegido
  const [deudas, setDeudas] = useState<Deuda[]>([]);
  const [incluidas, setIncluidas] = useState<Set<string>>(new Set());
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  // Mientras se busca la deuda pedida el total todavía no es el real: no se puede confirmar.
  const [buscandoDeuda, setBuscandoDeuda] = useState(Boolean(deudaId && m));
  useEffect(() => {
    setErrorCarga(null);
    setDeudas([]);
    setIncluidas(new Set());
    if (!m) return;
    let vivo = true;
    rpcDeudas(m.dni).then(
      (d) => {
        if (!vivo) return;
        setDeudas(d);
        setBuscandoDeuda(false);
        if (!deudaId) return;
        if (d.some((x) => x.cobroId === deudaId)) setIncluidas(new Set([deudaId]));
        else setErrorCarga('Esa deuda ya no está pendiente: puede que la hayan cobrado o anulado. Cerrá y revisá Pendientes.');
      },
      (e: Error) => {
        if (!vivo) return;
        setBuscandoDeuda(false);
        setErrorCarga(`No se pudieron traer las deudas: ${e.message}`);
      },
    );
    return () => {
      vivo = false;
    };
  }, [m?.dni]); // eslint-disable-line react-hooks/exhaustive-deps

  // Productos que se pueden vender
  const [catalogo, setCatalogo] = useState<Producto[]>([]);
  useEffect(() => {
    productosParaVender().then(setCatalogo, () => setCatalogo([]));
  }, []);

  // Cuota
  const [conCuota, setConCuota] = useState(Boolean(m) && !deudaId);
  const [plan, setPlanState] = useState<PlanId>(() => planInicial(m));
  const [precioTxt, setPrecioTxt] = useState(() => String(precioDe(planInicial(m))));
  const [editando, setEditando] = useState(false);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [motivoOtro, setMotivoOtro] = useState('');
  const setPlan = (p: PlanId) => {
    setPlanState(p);
    setPrecioTxt(String(precioDe(p)));
    setEditando(false);
    setMotivo(null);
  };

  // Productos
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [eligiendo, setEligiendo] = useState(false);
  const [pq, setPq] = useState('');

  // Pago
  const [pagaTxt, setPagaTxt] = useState<string | null>(null); // null = sigue al total
  const [medios, setMedios] = useState<MethodId[]>([]);
  const [foto, setFoto] = useState<File | null>(null);
  const [monto2Txt, setMonto2Txt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const elegirAlumno = (dni: string) => {
    const mm = byDni.get(dni);
    setSel({ tipo: 'alumno', dni });
    setFoto(null); // el comprobante elegido era de otra persona
    setConCuota(true);
    setPlan(planInicial(mm));
    setPagaTxt(null);
    setError(null);
  };
  const [reactivando, setReactivando] = useState(false);
  const reactivarYElegir = async (dni: string) => {
    if (reactivando) return;
    setReactivando(true);
    const err = await reactivar(dni);
    setReactivando(false);
    if (err) return setError(err);
    elegirAlumno(dni);
  };
  const ventaSinAlumno = () => {
    setSel({ tipo: 'sin' });
    setFoto(null);
    setConCuota(false);
    setPagaTxt(null);
    setEligiendo(true);
    setError(null);
  };
  const cambiarAlumno = () => {
    setSel(null);
    setQ('');
    setError(null);
  };

  const lista = precioDe(plan);
  const precio = Number(precioTxt) || 0;
  const cambioPrecio = conCuota && precio !== lista;
  const motivoFinal = motivo === 'Otro' ? motivoOtro.trim() || 'Otro' : motivo;
  const prodDe = (id: string) => catalogo.find((p) => p.id === id);
  const totalCuota = conCuota && m ? precio : 0;
  const totalProductos = lineas.reduce((s, l) => s + (prodDe(l.id)?.precio ?? 0) * l.cantidad, 0);
  const totalDeudas = deudas.filter((d) => incluidas.has(d.cobroId)).reduce((s, d) => s + d.saldo, 0);
  const total = totalCuota + totalProductos + totalDeudas;
  const paga = sinAlumno || pagaTxt === null ? total : Number(pagaTxt) || 0;
  const debe = Math.max(0, total - paga);
  const monto2 = Number(monto2Txt) || 0;
  const descuento = conCuota ? descuentoPct(lista, precio) : 0;
  const nuevoVence = m && conCuota ? nextPaidUntil(m, plan, today) : null;

  const estado = {
    sinAlumno,
    hayAlumno: Boolean(m),
    cuota: conCuota && m ? { precio, lista, motivo: cambioPrecio ? motivoFinal : null } : null,
    productos: lineas.map((l) => ({
      cantidad: l.cantidad,
      stock: prodDe(l.id)?.stock ?? 0,
      nombre: prodDe(l.id)?.nombre ?? 'el producto',
    })),
    deudas: totalDeudas,
    total,
    paga,
    medios,
    monto2,
    esEntrenador,
  };

  const elegirMedio = (x: MethodId) => {
    setMedios((ms) => (ms.length === 2 ? [x, ms[1] === x ? (METHOD_LIST.find((o) => o.id !== x)?.id as MethodId) : ms[1]] : [x]));
    setError(null);
  };

  // Solo se ofrece cuando hay algo pagado sin efectivo y se crea un cobro nuevo (pagar solo deudas viejas no crea uno).
  const conComprobante = paga > 0 && medios.some((x) => x !== 'efectivo') && (Boolean(estado.cuota) || lineas.length > 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando || buscandoDeuda) return;
    const problema = validarCobro(estado);
    if (problema) return setError(problema);
    setEnviando(true);
    try {
      const r = await cobrar({
        ...(m ? { dni: m.dni } : {}),
        ...(estado.cuota ? { cuota: { plan, precio, ...(cambioPrecio && motivoFinal ? { motivo: motivoFinal } : {}) } } : {}),
        productos: lineas,
        deudas: [...incluidas],
        pagos: partesDelPago(paga, medios, monto2),
      });
      const cobroId = r.cobro_id;
      const aviso = await adjuntarDespues(
        conComprobante && cobroId ? foto : null,
        'Cobros',
        (f) => fijarComprobanteCobro({ cobro: cobroId! }, f),
        role === 'admin',
      );
      await refresh();
      const quien = m ? ` · ${m.name}` : ' · venta sin alumno';
      onDone(
        (r.pagado > 0
          ? `Cobro de ${fmtMoney(r.pagado)}${r.debe > 0 ? `, queda debiendo ${fmtMoney(r.debe)}` : ''}${quien}`
          : `Quedó pendiente ${fmtMoney(r.debe)}${quien}`) + aviso,
      );
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };

  // DNI completo que no está inscripto: se ofrece el alta.
  const escrito = q.replace(/[.\s]/g, '');
  const dniNuevo = /^\d{7,8}$/.test(escrito) && !byDni.has(escrito) ? escrito : null;
  const deBaja = byDni.get(escrito)?.baja ? byDni.get(escrito) : undefined;
  const filtrados = useMemo(() => {
    const s = pq.trim().toLowerCase();
    return catalogo.filter((p) => !s || p.nombre.toLowerCase().includes(s));
  }, [catalogo, pq]);

  const s = m ? memberStatus(m, today) : null;
  const planOpts = PLAN_LIST.filter((p) => planActive[p.id] || p.id === plan).map((p) => ({
    id: p.id,
    label: p.short,
    sub: prices ? fmtMoney(prices[p.id]) : planDuration(p),
  }));
  const medioOpts = MEDIOS_ORDEN.map((x) => ({
    id: x.id,
    label: (
      <>
        <MethodIcon method={x.id} size={22} />
        {x.label}
      </>
    ),
  }));

  return (
    <Modal title="Registrar cobro" onClose={onClose}>
      {!sel ? (
        <div className="cobro-buscar">
          <label className="search-box">
            <IconSearch size={22} sw={2.4} />
            <input
              autoFocus
              placeholder="DNI o nombre del alumno"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Buscar alumno"
            />
          </label>
          <div className="pick-list">
            {resultados.map((r) => {
              const st = memberStatus(r, today);
              return (
                <button key={r.dni} type="button" className="row row-btn" onClick={() => elegirAlumno(r.dni)}>
                  <StatusDot kind={st.kind} />
                  <div className="row-main">
                    <span className="row-title ellipsis">{r.name}</span>
                    <span className="row-sub">
                      DNI {fmtDni(r.dni)} · {estadoCuota(st)}
                    </span>
                  </div>
                  <IconChevronRight size={20} sw={2.4} />
                </button>
              );
            })}
            {q && !resultados.length && !dniNuevo && !deBaja && <div className="empty">Sin resultados</div>}
            {deBaja && (
              <button
                type="button"
                className="row row-btn cobro-switch"
                disabled={reactivando}
                onClick={() => void reactivarYElegir(deBaja.dni)}
              >
                <IconUserPlus size={22} sw={2.4} />
                <div className="row-main">
                  <span className="row-title ellipsis">Está dado de baja: {deBaja.name}</span>
                  <span className="row-sub">Reactivarlo y cobrarle</span>
                </div>
                <IconChevronRight size={20} sw={2.6} />
              </button>
            )}
            {deBaja && error && <div className="form-error">{error}</div>}
            {dniNuevo && (
              <button type="button" className="row row-btn cobro-switch" onClick={() => onAlta(dniNuevo)}>
                <IconUserPlus size={22} sw={2.4} />
                <div className="row-main">
                  <span className="row-title">El DNI {fmtDni(dniNuevo)} no está inscripto</span>
                  <span className="row-sub">Darlo de alta como alumno nuevo</span>
                </div>
                <IconChevronRight size={20} sw={2.6} />
              </button>
            )}
          </div>
          <div className="cobro-otras">
            <button type="button" className="btn btn-s" onClick={ventaSinAlumno}>
              <IconPackage size={20} sw={2.2} />
              Venta sin alumno
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => onAlta()}>
              <IconUserPlus size={20} sw={2.2} />
              Alumno nuevo
            </button>
          </div>
        </div>
      ) : (
        <form className="modal-form cobro-form" onSubmit={submit} noValidate>
          {/* 1) Alumno */}
          <div className="cobro-alumno">
            {m ? (
              <>
                <span className="cobro-avatar" aria-hidden="true">
                  {initials(m.name)}
                </span>
                <div className="row-main">
                  <span className="row-title ellipsis">{m.name}</span>
                  <span className="row-sub">
                    DNI {fmtDni(m.dni)} · {PLANS[m.plan].short}
                  </span>
                </div>
                <span className="cobro-estado">
                  <StatusDot kind={s!.kind} size={26} />
                  {estadoCuota(s!)}
                </span>
              </>
            ) : (
              <>
                <span className="cobro-avatar" aria-hidden="true">
                  <IconPackage size={20} sw={2.2} />
                </span>
                <div className="row-main">
                  <span className="row-title">Venta sin alumno</span>
                  <span className="row-sub">Solo productos · se cobra completa</span>
                </div>
              </>
            )}
            {!dniInicial && (
              <button type="button" className="btn btn-ghost btn-chico" onClick={cambiarAlumno}>
                Cambiar
              </button>
            )}
          </div>

          {/* 2) Deudas anteriores */}
          {deudas.length > 0 && (
            <fieldset className="cobro-bloque">
              <legend className="cobro-label">
                Deudas anteriores <span>Debe {fmtMoney(deudas.reduce((t, d) => t + d.saldo, 0))}</span>
              </legend>
              {deudas.map((d) => {
                const on = incluidas.has(d.cobroId);
                return (
                  <label key={d.cobroId} className="cobro-check">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => {
                        setIncluidas((x) => {
                          const n = new Set(x);
                          if (n.has(d.cobroId)) n.delete(d.cobroId);
                          else n.add(d.cobroId);
                          return n;
                        });
                        setError(null);
                      }}
                    />
                    <span className="row-main">
                      <span className="row-title">{d.concepto}</span>
                      <span className="row-sub">Quedó debiendo {elDia(dayKey(d.at), today)}</span>
                    </span>
                    <span className="cobro-check-tag">{on ? 'Incluida' : 'Incluir'}</span>
                    <span className="num cobro-rojo">{fmtMoney(d.saldo)}</span>
                  </label>
                );
              })}
            </fieldset>
          )}

          {/* 3) Cuota */}
          {m &&
            (conCuota ? (
              <div className="cobro-bloque">
                <span className="cobro-label">Cuota</span>
                <Choice label="Plan" options={planOpts} value={plan} onChange={setPlan} />
                <div className="cobro-precio">
                  <div>
                    <label className="cobro-label" htmlFor="cobro-precio">
                      Precio
                    </label>
                    {editando ? (
                      <Monto
                        id="cobro-precio"
                        label="Precio de la cuota"
                        value={precioTxt}
                        onChange={(v) => {
                          setPrecioTxt(v);
                          setPagaTxt(null);
                          setError(null);
                        }}
                      />
                    ) : (
                      <span className="cobro-precio-num">
                        {cambioPrecio && <s className="num">{fmtMoney(lista)}</s>}
                        <span className="num">{fmtMoney(precio)}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-s cobro-icono"
                    onClick={() => setEditando((x) => !x)}
                    aria-label={editando ? 'Listo' : 'Cambiar el precio'}
                    aria-pressed={editando}
                  >
                    <IconPencil size={18} sw={2.2} />
                  </button>
                </div>
                {cambioPrecio && (
                  <div className="cobro-motivos" role="group" aria-label="Motivo del cambio de precio">
                    {MOTIVOS_PRECIO.map((x) => (
                      <button
                        key={x}
                        type="button"
                        className={`chip${motivo === x ? ' is-on' : ''}`}
                        aria-pressed={motivo === x}
                        onClick={() => {
                          setMotivo(x);
                          setError(null);
                        }}
                      >
                        <span>{x}</span>
                      </button>
                    ))}
                    {motivo === 'Otro' && (
                      <input
                        className="input"
                        maxLength={80}
                        placeholder="¿Por qué cambia el precio?"
                        aria-label="Motivo del cambio de precio"
                        value={motivoOtro}
                        onChange={(e) => setMotivoOtro(e.target.value)}
                      />
                    )}
                  </div>
                )}
                {esEntrenador && descuento > DESCUENTO_MAX_ENTRENADOR && (
                  <div className="cobro-aviso" role="status">
                    <IconAlert size={18} sw={2.2} />
                    <span>
                      Es un descuento del <b>{descuento} %</b>. Como entrenador podés hacer hasta {DESCUENTO_MAX_ENTRENADOR} %: pedile a un
                      administrador que lo cobre.
                    </span>
                  </div>
                )}
                <div className="cobro-pie">
                  <span className="cobro-vence">
                    <IconCalendar size={16} sw={2.2} />
                    Nuevo vencimiento: <b>{nuevoVence ? fmtCorta(nuevoVence) : '—'}</b>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-chico"
                    onClick={() => {
                      setConCuota(false);
                      setPagaTxt(null);
                    }}
                  >
                    <IconX size={16} sw={2.4} />
                    Quitar cuota
                  </button>
                </div>
              </div>
            ) : (
              <div className="cobro-fila-suave">
                <span>Sin cuota en este cobro</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-chico"
                  onClick={() => {
                    setConCuota(true);
                    setPagaTxt(null);
                  }}
                >
                  <IconPlus size={16} sw={2.4} />
                  Agregar cuota
                </button>
              </div>
            ))}

          {/* 4) Productos */}
          <div className="cobro-bloque">
            {lineas.length > 0 && <span className="cobro-label">Productos</span>}
            {lineas.map((l) => {
              const p = prodDe(l.id);
              if (!p) return null;
              return (
                <div key={l.id} className="cobro-linea">
                  <div className="row-main">
                    <span className="row-title ellipsis">{p.nombre}</span>
                    <span className="row-sub">
                      {fmtMoney(p.precio)} c/u · quedan {p.stock}
                    </span>
                  </div>
                  <div className="cobro-stepper">
                    <button
                      type="button"
                      aria-label={`Uno menos de ${p.nombre}`}
                      onClick={() =>
                        setLineas((ls) => ls.map((x) => (x.id === l.id ? { ...x, cantidad: Math.max(1, x.cantidad - 1) } : x)))
                      }
                      disabled={l.cantidad <= 1}
                    >
                      <IconMinus size={16} sw={2.4} />
                    </button>
                    <span className="num" aria-live="polite">
                      {l.cantidad}
                    </span>
                    <button
                      type="button"
                      aria-label={`Uno más de ${p.nombre}`}
                      onClick={() =>
                        setLineas((ls) => ls.map((x) => (x.id === l.id ? { ...x, cantidad: Math.min(p.stock, x.cantidad + 1) } : x)))
                      }
                      disabled={l.cantidad >= p.stock}
                    >
                      <IconPlus size={16} sw={2.4} />
                    </button>
                  </div>
                  <span className="num cobro-linea-total">{fmtMoney(p.precio * l.cantidad)}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Quitar ${p.nombre}`}
                    onClick={() => setLineas((ls) => ls.filter((x) => x.id !== l.id))}
                  >
                    <IconX size={18} sw={2.4} />
                  </button>
                </div>
              );
            })}
            {!eligiendo ? (
              <button type="button" className="btn btn-s cobro-mas" onClick={() => setEligiendo(true)} disabled={!catalogo.length}>
                <IconPlus size={18} sw={2.4} />
                {catalogo.length ? 'Producto' : 'No hay productos cargados'}
              </button>
            ) : (
              <div className="cobro-picker" role="group" aria-label="Agregar producto">
                <label className="search-box">
                  <IconSearch size={20} sw={2.4} />
                  <input
                    autoFocus
                    placeholder="Buscar producto"
                    value={pq}
                    onChange={(e) => setPq(e.target.value)}
                    aria-label="Buscar producto"
                  />
                  <button type="button" className="icon-btn" onClick={() => setEligiendo(false)} aria-label="Cerrar la lista de productos">
                    <IconX size={18} sw={2.4} />
                  </button>
                </label>
                {filtrados.map((p) => {
                  const ya = lineas.some((l) => l.id === p.id);
                  const sin = p.stock <= 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="cobro-picker-item"
                      disabled={sin || ya}
                      onClick={() => {
                        setLineas((ls) => [...ls, { id: p.id, cantidad: 1 }]);
                        setEligiendo(false);
                        setPq('');
                        setPagaTxt(null);
                        setError(null);
                      }}
                    >
                      <span className="ellipsis">{p.nombre}</span>
                      <span className="num">{fmtMoney(p.precio)}</span>
                      {sin ? (
                        <span className="tag tag-no">Sin stock</span>
                      ) : (
                        <span className="cobro-stock">{ya ? 'Agregado' : `Stock ${p.stock}`}</span>
                      )}
                    </button>
                  );
                })}
                {!filtrados.length && <div className="empty">Ningún producto con ese nombre</div>}
              </div>
            )}
          </div>

          {/* 5) Total y lo que paga ahora */}
          <div className="cobro-total">
            <span>Total</span>
            <span className="num">{fmtMoney(total)}</span>
          </div>

          <div className="cobro-bloque">
            <div className="cobro-label-fila">
              <label className="cobro-label" htmlFor="cobro-paga">
                Paga ahora
              </label>
              {!sinAlumno && (
                <span>
                  <button type="button" className="btn btn-ghost btn-chico" onClick={() => setPagaTxt(null)}>
                    Todo
                  </button>
                  <button type="button" className="btn btn-ghost btn-chico" onClick={() => setPagaTxt('0')}>
                    Nada
                  </button>
                </span>
              )}
            </div>
            <Monto
              id="cobro-paga"
              label="Paga ahora"
              big
              disabled={sinAlumno}
              value={String(paga)}
              onChange={(v) => {
                setPagaTxt(v);
                setError(null);
              }}
            />
            {sinAlumno && <span className="cobro-nota">Las ventas sin alumno se cobran completas.</span>}
            {debe > 0 && total > 0 && (
              <div className="cobro-debe" aria-live="polite">
                <span>{paga === 0 ? 'Queda todo pendiente' : 'Queda debiendo'}</span>
                <span className="num">{fmtMoney(debe)}</span>
              </div>
            )}
          </div>

          {/* 6) Medio */}
          <div className={`cobro-bloque cobro-medios${paga === 0 ? ' is-off' : ''}`}>
            <span className="cobro-label">{medios.length === 2 ? 'Primer medio' : 'Medio de pago'}</span>
            <Choice label="Medio de pago" options={medioOpts} value={(medios[0] ?? '') as MethodId} onChange={elegirMedio} />
            {paga === 0 ? (
              <span className="cobro-nota">Sin pago no hace falta elegir medio.</span>
            ) : medios.length === 2 ? (
              <>
                <span className="cobro-label">Segundo medio</span>
                <Choice
                  label="Segundo medio de pago"
                  options={medioOpts.filter((o) => o.id !== medios[0])}
                  value={medios[1]}
                  onChange={(x) => setMedios([medios[0], x])}
                />
                <div className="cobro-split">
                  <label className="cobro-label" htmlFor="cobro-monto2">
                    Con {METHOD_LIST.find((x) => x.id === medios[1])?.label}
                  </label>
                  <Monto id="cobro-monto2" label="Monto con el segundo medio" value={monto2Txt} onChange={setMonto2Txt} />
                  <span className="cobro-nota">
                    {METHOD_LIST.find((x) => x.id === medios[0])?.label}: <b className="num">{fmtMoney(Math.max(0, paga - monto2))}</b>
                  </span>
                </div>
                <button type="button" className="btn btn-ghost btn-chico cobro-mas" onClick={() => setMedios([medios[0]])}>
                  Pagar con un solo medio
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-chico cobro-mas"
                onClick={() => {
                  const primero = medios[0] ?? 'efectivo';
                  setMedios([primero, METHOD_LIST.find((x) => x.id !== primero)!.id]);
                  setMonto2Txt('');
                }}
              >
                <IconPlus size={16} sw={2.4} />
                Otro medio
              </button>
            )}
            {conComprobante && <ElegirComprobante file={foto} onChange={setFoto} disabled={enviando} />}
          </div>

          {(error || errorCarga) && (
            <div className="form-error" role="alert">
              {error ?? errorCarga}
            </div>
          )}
          <button className="btn btn-y btn-xl" disabled={enviando || buscandoDeuda}>
            {enviando ? 'Guardando…' : buscandoDeuda ? 'Buscando la deuda…' : textoCobrar(total, paga, fmtMoney)}
          </button>
        </form>
      )}
    </Modal>
  );
}
