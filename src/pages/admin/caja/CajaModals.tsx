import { useEffect, useState, type FormEvent } from 'react';
import { IconAlert, IconChevronRight, IconLock, IconPlus, IconUnlock } from '../../../components/Icons';
import { ElegirComprobante } from '../../../components/Archivos';
import { Choice, MethodIcon, Modal } from '../../../components/ui';
import { useAuth } from '../../../data/auth';
import {
  abrirCaja,
  anularCobro,
  anularGasto,
  anularRetiro,
  cerrarCaja,
  reabrirCaja,
  registrarGasto,
  registrarRetiro,
  rpcCaja,
} from '../../../data/caja';
import { useStore } from '../../../data/store';
import { METHOD_LIST, type MethodId } from '../../../data/types';
import { adjuntarDespues, fijarComprobanteGasto } from '../../../lib/archivos';
import { CATEGORIAS, delDia, diferencia, fmtCorta, type CajaDia } from '../../../lib/caja';
import { addDays } from '../../../lib/dates';
import { fmtMoney } from '../../../lib/format';
import './caja.css';

const soloNumeros = (v: string) => v.replace(/\D/g, '').slice(0, 9);
const plata = (v: string) => (v ? '$' + Number(v).toLocaleString('es-AR') : '');

function MontoGrande({
  id,
  value,
  onChange,
  label,
  autoFocus = false,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  label: string;
  autoFocus?: boolean;
}) {
  return (
    <input
      id={id}
      className="input num cobro-monto is-big"
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      autoFocus={autoFocus}
      value={plata(value)}
      placeholder="$0"
      onChange={(e) => onChange(soloNumeros(e.target.value))}
    />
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

/** Registrar gasto | Retiro de efectivo. El retiro no es gasto: solo baja el efectivo de la caja. */
export function GastoModal({
  tipoInicial,
  efectivo,
  onClose,
  onDone,
}: {
  tipoInicial: 'gasto' | 'retiro';
  efectivo: number;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const { today } = useStore();
  const { name } = useAuth();
  const [tipo, setTipo] = useState(tipoInicial);
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoria, setCategoria] = useState<string | null>(null);
  const [nueva, setNueva] = useState<string | null>(null);
  const [medio, setMedio] = useState<MethodId>('efectivo');
  const [fecha, setFecha] = useState(today);
  const [foto, setFoto] = useState<File | null>(null);
  const [quien, setQuien] = useState(name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const n = Number(monto) || 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!n) return setError('Falta el monto.');
    if (!descripcion.trim()) return setError(tipo === 'gasto' ? 'Escribí qué fue el gasto.' : 'Escribí el motivo del retiro.');
    if (tipo === 'retiro' && !quien.trim()) return setError('Falta quién retira.');
    setEnviando(true);
    try {
      if (tipo === 'gasto') {
        const id = await registrarGasto({
          monto: n,
          descripcion: descripcion.trim(),
          categoria: (nueva ?? categoria)?.trim() || null,
          medio,
          fecha,
        });
        const aviso = await adjuntarDespues(foto, 'Gastos', (f) => fijarComprobanteGasto(id, f));
        onDone(`Gasto de ${fmtMoney(n)} · ${descripcion.trim()}${aviso}`);
      } else {
        await registrarRetiro({ monto: n, motivo: descripcion.trim(), quien: quien.trim() });
        onDone(`Retiro de ${fmtMoney(n)} · ${descripcion.trim()}`);
      }
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };

  return (
    <Modal title={tipo === 'gasto' ? 'Registrar gasto' : 'Registrar retiro'} onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <div className="seg seg-full" role="tablist" aria-label="Tipo">
          {(['gasto', 'retiro'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tipo === t}
              className={tipo === t ? 'is-on' : ''}
              onClick={() => {
                setTipo(t);
                setError(null);
              }}
            >
              {t === 'gasto' ? 'Gasto' : 'Retiro de efectivo'}
            </button>
          ))}
        </div>
        <label className="field">
          <span>Monto</span>
          <MontoGrande id="gasto-monto" label="Monto" value={monto} onChange={setMonto} autoFocus />
        </label>
        <label className="field">
          <span>{tipo === 'gasto' ? 'Descripción' : 'Motivo'}</span>
          <input
            className="input"
            maxLength={120}
            placeholder={tipo === 'gasto' ? 'Ej.: Espejo roto' : 'Ej.: Depósito en el banco'}
            value={descripcion}
            onChange={(e) => {
              setDescripcion(e.target.value);
              setError(null);
            }}
          />
        </label>
        {tipo === 'gasto' ? (
          <>
            <div className="field">
              <span>
                Categoría <small className="cobro-nota">· opcional, si no elegís queda Otros</small>
              </span>
              <div className="cobro-motivos" role="group" aria-label="Categoría">
                {CATEGORIAS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`chip${categoria === c && nueva === null ? ' is-on' : ''}`}
                    aria-pressed={categoria === c && nueva === null}
                    onClick={() => {
                      setCategoria(categoria === c ? null : c);
                      setNueva(null);
                    }}
                  >
                    <span>{c}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className={`chip${nueva !== null ? ' is-on' : ''}`}
                  aria-pressed={nueva !== null}
                  onClick={() => setNueva(nueva === null ? '' : null)}
                >
                  <IconPlus size={14} sw={2.6} />
                  <span>Nueva</span>
                </button>
                {nueva !== null && (
                  <input
                    className="input"
                    maxLength={40}
                    placeholder="Nombre de la categoría"
                    aria-label="Categoría nueva"
                    value={nueva}
                    onChange={(e) => setNueva(e.target.value)}
                  />
                )}
              </div>
            </div>
            <div className="field">
              <span>Medio de pago</span>
              <Choice label="Medio de pago" options={medioOpts} value={medio} onChange={setMedio} />
            </div>
            <label className="field">
              <span>Fecha</span>
              <input
                type="date"
                className="input"
                value={fecha}
                max={today}
                min={addDays(today, -366)}
                onChange={(e) => setFecha(e.target.value || today)}
              />
            </label>
            {medio === 'efectivo' && fecha === today && n > 0 && (
              <span className="cobro-nota">Baja {fmtMoney(n)} del efectivo de la caja de hoy.</span>
            )}
            <ElegirComprobante file={foto} onChange={setFoto} disabled={enviando} />
          </>
        ) : (
          <>
            <label className="field">
              <span>Quién retira</span>
              <input className="input" maxLength={80} value={quien} onChange={(e) => setQuien(e.target.value)} />
            </label>
            <div className="caja-flecha">
              <div>
                <span className="cobro-label">En caja ahora</span>
                <span className="num">{fmtMoney(efectivo)}</span>
              </div>
              <IconChevronRight size={20} sw={2.6} />
              <div>
                <span className="cobro-label">Queda</span>
                <span className={`num${efectivo - n < 0 ? ' cobro-rojo' : ''}`}>{fmtMoney(efectivo - n)}</span>
              </div>
            </div>
            <span className="cobro-nota">No suma a Gastos ni cambia el resultado.</span>
          </>
        )}
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-y btn-xl" disabled={enviando}>
          {enviando ? 'Guardando…' : `${tipo === 'gasto' ? 'Registrar gasto' : 'Registrar retiro'}${n ? ` · ${fmtMoney(n)}` : ''}`}
        </button>
      </form>
    </Modal>
  );
}

export function AbrirCajaModal({
  sinCerrar,
  onClose,
  onDone,
}: {
  sinCerrar: CajaDia | null;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const { today } = useStore();
  const [fondo, setFondo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    try {
      await abrirCaja(Number(fondo) || 0);
      onDone(Number(fondo) ? `Caja abierta con ${fmtMoney(Number(fondo))} de fondo` : 'Caja abierta');
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };
  return (
    <Modal title="Abrir caja" onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>
            Fondo inicial <small className="cobro-nota">· opcional</small>
          </span>
          <MontoGrande id="caja-fondo" label="Fondo inicial" value={fondo} onChange={setFondo} autoFocus />
        </label>
        <div className="cobro-motivos">
          {[0, 10000, 20000, 30000].map((v) => (
            <button
              key={v}
              type="button"
              className={`chip${(Number(fondo) || 0) === v ? ' is-on' : ''}`}
              onClick={() => setFondo(v ? String(v) : '')}
            >
              <span>{v ? fmtMoney(v) : 'Sin fondo'}</span>
            </button>
          ))}
        </div>
        <span className="cobro-nota">El efectivo con el que arrancás para dar vuelto. Si no abrís la caja, el fondo es $0.</span>
        {sinCerrar && (
          <div className="cobro-aviso" role="status">
            <IconAlert size={18} sw={2.2} />
            <span>La caja {delDia(sinCerrar.dia, today)} quedó sin cerrar. Podés abrir la de hoy y cerrar esa después.</span>
          </div>
        )}
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-y btn-xl" disabled={enviando}>
          <IconUnlock size={20} sw={2.4} />
          {enviando ? 'Abriendo…' : 'Abrir caja'}
        </button>
      </form>
    </Modal>
  );
}

export function CerrarCajaModal({ dia, onClose, onDone }: { dia: string; onClose: () => void; onDone: (msg: string) => void }) {
  const { today } = useStore();
  const [caja, setCaja] = useState<CajaDia | null>(null);
  const [contado, setContado] = useState('');
  const [obs, setObs] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    rpcCaja(dia).then(setCaja, (e: Error) => setError(e.message));
  }, [dia]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando || !caja) return;
    if (contado === '') return setError('Cargá cuánto efectivo contaste.');
    setEnviando(true);
    try {
      // La base recalcula el esperado al cerrar: pudo entrar un movimiento desde que se abrió este modal.
      const r = await cerrarCaja(dia, Number(contado), obs.trim());
      const resultado =
        r.diferencia === 0 ? 'cuadra' : r.diferencia < 0 ? `falta ${fmtMoney(-r.diferencia)}` : `sobra ${fmtMoney(r.diferencia)}`;
      onDone(`Caja cerrada · esperado ${fmtMoney(r.esperado)} · ${resultado}`);
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };

  const d = caja && contado !== '' ? diferencia(caja.esperado, Number(contado)) : null;
  const fila = (signo: string, label: string, sub: string, monto: number) => (
    <div className="cierre-fila">
      <span className="cierre-signo" aria-hidden="true">
        {signo}
      </span>
      <span className="row-main">
        <span className="row-title">{label}</span>
        <span className="row-sub">{sub}</span>
      </span>
      <span className="num">{fmtMoney(monto)}</span>
    </div>
  );

  return (
    <Modal title={`Cerrar caja · ${dia === today ? 'hoy' : fmtCorta(dia)}`} onClose={onClose}>
      {!caja ? (
        error ? (
          <div className="form-error" role="alert">
            {error}
          </div>
        ) : (
          <div className="empty">Calculando el efectivo…</div>
        )
      ) : (
        <form className="modal-form cobro-form" onSubmit={submit} noValidate>
          <div className="cobro-bloque" role="group" aria-label="Efectivo esperado">
            {fila('', 'Fondo inicial', caja.abiertaEn ? 'Al abrir la caja' : 'La caja no se abrió', caja.fondo)}
            {fila('+', 'Cobros en efectivo', `${caja.nEfCobros} ${caja.nEfCobros === 1 ? 'pago' : 'pagos'}`, caja.efCobros)}
            {fila('−', 'Gastos en efectivo', `${caja.nEfGastos} ${caja.nEfGastos === 1 ? 'gasto' : 'gastos'}`, caja.efGastos)}
            {fila('−', 'Retiros', `${caja.nRetiros} ${caja.nRetiros === 1 ? 'retiro' : 'retiros'}`, caja.retiros)}
            <div className="cierre-esperado">
              <span className="cierre-signo" aria-hidden="true">
                =
              </span>
              <span>Efectivo esperado</span>
              <span className="num">{fmtMoney(caja.esperado)}</span>
            </div>
          </div>
          <label className="field">
            <span>Contado</span>
            <MontoGrande
              id="caja-contado"
              label="Efectivo contado"
              value={contado}
              onChange={(v) => {
                setContado(v);
                setError(null);
              }}
              autoFocus
            />
          </label>
          {d && (
            <div className={`cierre-dif is-${d.tipo}`} aria-live="polite">
              <span>{d.tipo === 'cuadra' ? 'Cuadra' : d.tipo === 'falta' ? 'Falta' : 'Sobra'}</span>
              {d.tipo !== 'cuadra' && <span className="num">{fmtMoney(d.monto)}</span>}
            </div>
          )}
          <label className="field">
            <span>Observación</span>
            <textarea
              className="input caja-textarea"
              maxLength={300}
              rows={2}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Opcional"
            />
          </label>
          <div className="cobro-bloque">
            <span className="cobro-label">Otros medios de ese día · no se cuentan</span>
            <div className="caja-otros">
              <div>
                <span className="cobro-label">Transferencias · {caja.nTransferencias}</span>
                <span className="num">{fmtMoney(caja.transferencias)}</span>
              </div>
              <div>
                <span className="cobro-label">Mercado Pago · {caja.nMercadopago}</span>
                <span className="num">{fmtMoney(caja.mercadopago)}</span>
              </div>
            </div>
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <button className="btn btn-y btn-xl" disabled={enviando}>
            <IconLock size={20} sw={2.4} />
            {enviando ? 'Cerrando…' : 'Cerrar caja'}
          </button>
        </form>
      )}
    </Modal>
  );
}

/** Anular un cobro: pide motivo. No se borra: queda tachado en «Anulados». */
export function AnularModal({
  cobroId,
  detalle,
  onClose,
  onDone,
}: {
  cobroId: string;
  detalle: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!motivo.trim()) return setError('Escribí el motivo de la anulación.');
    setEnviando(true);
    try {
      await anularCobro(cobroId, motivo.trim());
      onDone('Cobro anulado');
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };
  return (
    <Modal title="Anular cobro" onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <p className="cobro-nota">{detalle}</p>
        <label className="field">
          <span>Motivo</span>
          <input
            className="input"
            autoFocus
            maxLength={200}
            placeholder="Ej.: Error de carga"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </label>
        <span className="cobro-nota">
          Sus pagos dejan de contar, los productos vuelven al stock y, si nadie renovó después, el vencimiento, el plan y el día de ciclo
          del alumno vuelven a como estaban. Si tuvo pagos en efectivo de un día con la caja cerrada, primero hay que reabrirla desde
          Cierres.
        </span>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-s btn-xl" disabled={enviando}>
          {enviando ? 'Anulando…' : 'Anular cobro'}
        </button>
      </form>
    </Modal>
  );
}

/** Anular un gasto o un retiro: pide motivo. No se borra: queda tachado y deja de contar. */
export function AnularMovimientoModal({
  tipo,
  id,
  detalle,
  compraProductos = false,
  onClose,
  onDone,
}: {
  tipo: 'gasto' | 'retiro';
  id: string;
  detalle: string;
  /** Gasto de «Compra de productos»: anularlo no toca el stock y hay que avisarlo. */
  compraProductos?: boolean;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!motivo.trim()) return setError('Escribí el motivo de la anulación.');
    setEnviando(true);
    try {
      await (tipo === 'gasto' ? anularGasto : anularRetiro)(id, motivo.trim());
      onDone(tipo === 'gasto' ? 'Gasto anulado' : 'Retiro anulado');
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };
  return (
    <Modal title={tipo === 'gasto' ? 'Anular gasto' : 'Anular retiro'} onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <p className="cobro-nota">{detalle}</p>
        <label className="field">
          <span>Motivo</span>
          <input
            className="input"
            autoFocus
            maxLength={200}
            placeholder="Ej.: Monto mal cargado"
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
              setError(null);
            }}
          />
        </label>
        <span className="cobro-nota">
          Deja de contar en los totales y en la caja. No se borra: queda tachado con su motivo. Si era en efectivo de un día con la caja
          cerrada, primero hay que reabrirla desde Cierres.
        </span>
        {compraProductos && (
          <div className="cobro-aviso" role="status">
            <IconAlert size={18} sw={2.2} />
            <span>Es una compra de productos: anularla no cambia el stock. Si hace falta, ajustalo desde Productos.</span>
          </div>
        )}
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-s btn-xl" disabled={enviando}>
          {enviando ? 'Anulando…' : tipo === 'gasto' ? 'Anular gasto' : 'Anular retiro'}
        </button>
      </form>
    </Modal>
  );
}

/** Reabrir una caja cerrada: pide motivo. El cierre anterior queda guardado y hay que volver a contar. */
export function ReabrirCajaModal({ dia, onClose, onDone }: { dia: string; onClose: () => void; onDone: (msg: string) => void }) {
  const { today } = useStore();
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!motivo.trim()) return setError('Escribí el motivo de la reapertura.');
    setEnviando(true);
    try {
      await reabrirCaja(dia, motivo.trim());
      onDone(`Caja ${delDia(dia, today)} reabierta · volvé a contar para cerrarla`);
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  };
  return (
    <Modal title={`Reabrir caja · ${dia === today ? 'hoy' : fmtCorta(dia)}`} onClose={onClose}>
      <form className="modal-form cobro-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Motivo</span>
          <input
            className="input"
            autoFocus
            maxLength={200}
            placeholder="Ej.: Faltó cargar un gasto"
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
              setError(null);
            }}
          />
        </label>
        <div className="cobro-aviso" role="status">
          <IconAlert size={18} sw={2.2} />
          <span>
            El cierre anterior queda guardado en el historial. Para cerrarla de nuevo vas a tener que volver a contar el efectivo.
          </span>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-s btn-xl" disabled={enviando}>
          <IconUnlock size={20} sw={2.4} />
          {enviando ? 'Reabriendo…' : 'Reabrir caja'}
        </button>
      </form>
    </Modal>
  );
}
