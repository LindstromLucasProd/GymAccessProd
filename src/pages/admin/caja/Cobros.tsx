import { useMemo, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { IconBan, IconCheck, IconSearch, IconX } from '../../../components/Icons';
import { Comprobante } from '../../../components/Archivos';
import { Modal, StatusDot } from '../../../components/ui';
import { memberStatus, useStore } from '../../../data/store';
import { METHODS, PLANS, type MethodId } from '../../../data/types';
import { fijarComprobanteCobro } from '../../../lib/archivos';
import { sinDni } from '../../../lib/pagos';
import { estadoCuota, filasDeCobros, fmtCorta, fmtDia, montoDeFila, type Cobro, type FilaCobro } from '../../../lib/caja';
import { dayKey, fmtTime } from '../../../lib/dates';
import { fmtDni, fmtMoney, initials, norm } from '../../../lib/format';
import { coincideNombre } from '../../../lib/nombres';
import { useAdmin } from '../AdminContext';
import { AnularModal } from './CajaModals';
import { useCaja } from './contexto';

type Filtros = {
  medio: MethodId | null;
  concepto: 'membresias' | 'productos' | null;
  estado: 'pagado' | 'parcial' | null;
  anulados: boolean;
};
const SIN_FILTROS: Filtros = { medio: null, concepto: null, estado: null, anulados: false };

// El mismo corte que caja.css: en celular el detalle se abre como hoja en vez de panel al costado.
const CELULAR = '(max-width: 760px)';
const escucharCelular = (avisar: () => void) => {
  const mq = window.matchMedia(CELULAR);
  mq.addEventListener('change', avisar);
  return () => mq.removeEventListener('change', avisar);
};
const esCelularAhora = () => window.matchMedia(CELULAR).matches;

function Estado({ f, plata }: { f: FilaCobro; plata: (n: number) => string }) {
  if (f.estado === 'anulado') return <span className="tag">Anulado</span>;
  if (f.estado === 'pagado')
    return (
      <span className="caja-pagado">
        <IconCheck size={15} sw={2.8} />
        Pagado
      </span>
    );
  return (
    <span className="caja-debe-txt">
      <small>{f.estado === 'parcial' ? 'Parcial' : 'Sin pago'}</small>
      <span className="cobro-rojo">Debe {plata(f.debe)}</span>
    </span>
  );
}

function ComprobanteCobro({ cobro }: { cobro: Cobro }) {
  const { recargar } = useCaja();
  const { toast } = useAdmin();
  const [ocupado, setOcupado] = useState(false);
  const cambiar = async (file: File | null) => {
    if (ocupado) return;
    setOcupado(true);
    try {
      await fijarComprobanteCobro({ cobro: cobro.id }, file);
      await recargar();
      toast(file ? 'Comprobante guardado' : 'Comprobante quitado');
    } catch (e) {
      toast(`No se pudo guardar el comprobante: ${(e as Error).message}`, true);
    }
    setOcupado(false);
  };
  return (
    <div className="caja-detalle-bloque">
      <span className="cobro-label">Comprobante</span>
      <Comprobante ruta={cobro.comprobante} ocupado={ocupado} onElegir={(f) => void cambiar(f)} onQuitar={() => void cambiar(null)} />
    </div>
  );
}

function Detalle({
  f,
  enHoja = false,
  onClose,
  onAnular,
}: {
  f: FilaCobro;
  /** Dentro de `Modal`: el diálogo ya lleva el nombre y su botón de cerrar recibe el foco inicial. */
  enHoja?: boolean;
  onClose: () => void;
  onAnular: () => void;
}) {
  const { byDni, today } = useStore();
  const { plata, quien } = useCaja();
  const m = f.dni ? byDni.get(f.dni) : undefined;
  const c = f.cobro;
  const s = m && !m.baja ? memberStatus(m, today) : null;
  const Contenedor = enHoja ? 'div' : 'aside';
  return (
    <Contenedor className={`card caja-detalle${enHoja ? ' caja-detalle-hoja' : ''}`} aria-label={enHoja ? undefined : 'Detalle del cobro'}>
      <div className="tile-label">
        <span>Detalle del cobro</span>
        <button type="button" className="icon-btn tile-actions" onClick={onClose} aria-label="Cerrar detalle">
          <IconX size={18} sw={2.4} />
        </button>
      </div>
      <div className="caja-detalle-alumno">
        <span className="cobro-avatar" aria-hidden="true">
          {m ? initials(m.name) : '—'}
        </span>
        <span className="row-main">
          {m ? (
            <Link to={`/admin/alumnos/${m.dni}`} className="row-title ellipsis">
              {m.name}
            </Link>
          ) : (
            <span className="row-title">{f.dni ? `DNI ${fmtDni(f.dni)}` : sinDni(f.esMembresia)}</span>
          )}
          {m && (
            <span className="row-sub">
              DNI {fmtDni(m.dni)} · {PLANS[m.plan].short}
            </span>
          )}
        </span>
        {s && (
          <span className="cobro-estado">
            <StatusDot kind={s.kind} size={22} />
            {estadoCuota(s)}
          </span>
        )}
      </div>
      <div className="caja-detalle-total">
        <span className={`num${f.estado === 'anulado' ? ' is-tachado' : ''}`}>{plata(f.total)}</span>
        <Estado f={f} plata={plata} />
      </div>
      <span className="caja-kpi-nota">
        {fmtDia(dayKey(f.at), today)} · {fmtTime(f.at)}
        {f.deudaAnterior && ` · en este período entraron ${plata(f.pagadoPeriodo)}`}
      </span>

      {c ? (
        <>
          <div className="caja-detalle-bloque">
            <span className="cobro-label">Ítems</span>
            {c.items.map((i, n) => (
              <div key={n} className="caja-detalle-linea">
                <span className="row-main">
                  <span className="row-title">
                    {i.descripcion}
                    {i.cantidad > 1 ? ` ×${i.cantidad}` : ''}
                  </span>
                  {i.motivo && (
                    <span className="row-sub">
                      {i.motivo} · lista {fmtMoney(i.precioLista)}
                    </span>
                  )}
                </span>
                <span className="num">{plata(i.precio * i.cantidad)}</span>
              </div>
            ))}
          </div>
          <div className="caja-detalle-bloque">
            <span className="cobro-label">Pagos</span>
            {c.pagos.map((p) => (
              <div key={p.id} className="caja-detalle-linea">
                <span className="row-main">
                  <span className="row-title">{METHODS[p.method].label}</span>
                  <span className="row-sub">
                    {fmtDia(dayKey(p.at), today)} {fmtTime(p.at)}
                  </span>
                </span>
                <span className={`num${p.anulado ? ' is-tachado' : ''}`}>{plata(p.amount)}</span>
              </div>
            ))}
            {!c.pagos.length && <span className="caja-kpi-nota">Todavía no pagó nada</span>}
          </div>
          {(c.comprobante || c.pagos.some((p) => p.method !== 'efectivo')) && <ComprobanteCobro key={c.id} cobro={c} />}
          <div className="caja-detalle-bloque">
            <span className="cobro-label">Cargado por</span>
            <span className="row-title">{quien(c.por)}</span>
          </div>
          {c.anulado ? (
            <div className="caja-detalle-bloque">
              <span className="cobro-label">Anulado</span>
              <span className="row-title">{c.anulado.motivo}</span>
              <span className="row-sub">
                {quien(c.anulado.por)} · {fmtDia(dayKey(c.anulado.at), today)} {fmtTime(c.anulado.at)}
              </span>
            </div>
          ) : (
            <div className="caja-detalle-bloque">
              <button type="button" className="btn btn-s" onClick={onAnular}>
                <IconBan size={18} sw={2.2} />
                Anular cobro
              </button>
              <span className="caja-kpi-nota">Te pide un motivo. El cobro queda tachado en Anulados; nunca se borra.</span>
            </div>
          )}
        </>
      ) : (
        <span className="caja-kpi-nota">Cobro anterior a la Caja: no tiene detalle de ítems ni se puede anular desde acá.</span>
      )}
    </Contenedor>
  );
}

export default function Cobros() {
  const { datos, plata, quien, recargar } = useCaja();
  const { byDni, today, refresh } = useStore();
  const { toast } = useAdmin();
  const d = datos!;
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filtros>(SIN_FILTROS);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [anulando, setAnulando] = useState<FilaCobro | null>(null);
  const esCelular = useSyncExternalStore(escucharCelular, esCelularAhora);

  const filas = useMemo(() => filasDeCobros(d.cobros, d.pagos, (p) => PLANS[p].short, d.cobrosAnteriores), [d]);
  const texto = norm(q.trim());
  const digitos = q.replace(/\D/g, '');
  const visibles = filas.filter((x) => {
    if (f.anulados !== (x.estado === 'anulado')) return false;
    if (f.medio && !montoDeFila(x, f.medio)) return false;
    if (f.concepto === 'membresias' && !x.esMembresia) return false;
    if (f.concepto === 'productos' && !x.esProducto) return false;
    if (f.estado === 'pagado' && x.estado !== 'pagado') return false;
    if (f.estado === 'parcial' && x.estado !== 'parcial' && x.estado !== 'sin_pago') return false;
    if (!texto) return true;
    const m = x.dni ? byDni.get(x.dni) : undefined;
    if (m && coincideNombre(m.name, q)) return true;
    if (!m && !x.dni && norm(sinDni(x.esMembresia)).includes(texto)) return true;
    if (!digitos) return false;
    return (x.dni ?? '').includes(digitos) || (digitos.length >= 3 && (m?.phone ?? '').replace(/\D/g, '').includes(digitos));
  });
  const anulados = filas.filter((x) => x.estado === 'anulado').length;
  const sel = filas.find((x) => x.id === abierto) ?? null;
  const total = visibles.reduce((s, x) => s + montoDeFila(x, f.medio), 0);

  const toggle = <K extends keyof Filtros>(k: K, v: Filtros[K]) =>
    setF((x) => ({ ...x, [k]: x[k] === v ? (k === 'anulados' ? false : null) : v }));
  const chip = (on: boolean, label: string, onClick: () => void, n?: number) => (
    <button type="button" className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={onClick}>
      {n !== undefined && <span className="num">{n}</span>}
      <span>{label}</span>
    </button>
  );

  return (
    <>
      <div className="caja-filtros">
        <label className="search-box">
          <IconSearch size={20} sw={2.4} />
          <input
            placeholder="Buscar por nombre, DNI o teléfono"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Buscar cobro"
          />
          {q && (
            <button className="icon-btn" onClick={() => setQ('')} aria-label="Borrar búsqueda">
              <IconX size={18} sw={2.4} />
            </button>
          )}
        </label>
        <div className="caja-chips-grupos">
          <div role="group" aria-label="Medio">
            <span className="caja-chips-label">Medio</span>
            {(['efectivo', 'transferencia', 'mercadopago'] as MethodId[]).map((m) =>
              chip(f.medio === m, METHODS[m].label, () => toggle('medio', m)),
            )}
          </div>
          <div role="group" aria-label="Concepto">
            <span className="caja-chips-label">Concepto</span>
            {chip(f.concepto === 'membresias', 'Membresías', () => toggle('concepto', 'membresias'))}
            {chip(f.concepto === 'productos', 'Productos', () => toggle('concepto', 'productos'))}
          </div>
          <div role="group" aria-label="Estado">
            <span className="caja-chips-label">Estado</span>
            {chip(f.estado === 'pagado', 'Pagado', () => toggle('estado', 'pagado'))}
            {chip(f.estado === 'parcial', 'Parcial', () => toggle('estado', 'parcial'))}
          </div>
          {chip(f.anulados, 'Anulados', () => toggle('anulados', true), anulados)}
        </div>
      </div>

      <div className="caja-lista-y-detalle">
        <div className="caja-lista">
          <span className="sort-note">
            {visibles.length} {visibles.length === 1 ? 'cobro' : 'cobros'} · {plata(total)}{' '}
            {f.medio ? `en ${METHODS[f.medio].label}` : 'pagado'} · del más reciente al más viejo
          </span>
          <div className="caja-tabla">
            <div className="caja-tabla-head caja-cols-cobros" aria-hidden="true">
              <span>Fecha</span>
              <span>Alumno</span>
              <span>Concepto</span>
              <span>Medio</span>
              <span>Cargado por</span>
              <span className="a-der">Monto</span>
              <span>Estado</span>
            </div>
            {visibles.map((x) => {
              const m = x.dni ? byDni.get(x.dni) : undefined;
              return (
                <button
                  key={x.id}
                  type="button"
                  className={`caja-tabla-fila caja-cols-cobros${abierto === x.id ? ' is-on' : ''}${x.estado === 'anulado' ? ' is-anulado' : ''}`}
                  aria-pressed={esCelular ? undefined : abierto === x.id}
                  aria-haspopup={esCelular ? 'dialog' : undefined}
                  onClick={() => setAbierto(abierto === x.id ? null : x.id)}
                >
                  <span className="caja-fecha">
                    <small>{fmtDia(dayKey(x.ultimoAt), today)}</small>
                    <span className="num">{fmtTime(x.ultimoAt)}</span>
                  </span>
                  <span className={`row-title ellipsis${x.dni ? '' : ' is-suave'}`}>
                    {m?.name ?? (x.dni ? `DNI ${fmtDni(x.dni)}` : sinDni(x.esMembresia))}
                  </span>
                  <span className="row-main">
                    <span className="ellipsis">{x.concepto}</span>
                    {x.deudaAnterior && <span className="tag caja-tag-deuda">Deuda del {fmtCorta(dayKey(x.at))}</span>}
                  </span>
                  <span className="is-suave ellipsis">{x.medios.map((mm) => METHODS[mm].short).join(' + ') || '—'}</span>
                  <span className="is-suave ellipsis">{quien(x.por)}</span>
                  <span className="num a-der caja-monto">{plata(montoDeFila(x, f.medio))}</span>
                  <span>
                    <Estado f={x} plata={plata} />
                  </span>
                </button>
              );
            })}
            {!visibles.length && (
              <div className="empty">
                {f.anulados
                  ? 'No hay cobros anulados en este período'
                  : texto
                    ? `Ningún cobro coincide con «${q.trim()}»`
                    : 'No hay cobros en este período'}
              </div>
            )}
          </div>
        </div>
        {sel && !esCelular && <Detalle f={sel} onClose={() => setAbierto(null)} onAnular={() => setAnulando(sel)} />}
      </div>

      {/* Se oculta mientras se anula: dos Modal a la vez cerrarían juntos con Escape. */}
      {sel && esCelular && !anulando && (
        <Modal title="Detalle del cobro" onClose={() => setAbierto(null)}>
          <Detalle f={sel} enHoja onClose={() => setAbierto(null)} onAnular={() => setAnulando(sel)} />
        </Modal>
      )}

      {anulando?.cobro && (
        <AnularModal
          cobroId={anulando.cobro.id}
          detalle={`${anulando.dni ? (byDni.get(anulando.dni)?.name ?? anulando.dni) : sinDni(anulando.esMembresia)} · ${anulando.concepto} · ${fmtMoney(anulando.total)}`}
          onClose={() => setAnulando(null)}
          onDone={(msg) => {
            setAnulando(null);
            if (esCelular) setAbierto(null);
            toast(msg);
            void recargar();
            void refresh();
          }}
        />
      )}
    </>
  );
}
