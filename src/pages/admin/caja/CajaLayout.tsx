import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  IconAlert,
  IconCash,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconEye,
  IconEyeOff,
  IconLock,
  IconReceipt,
  IconUnlock,
} from '../../../components/Icons';
import { useAuth } from '../../../data/auth';
import { useDatosCaja } from '../../../data/caja';
import { useStore } from '../../../data/store';
import { useMontosOcultos } from '../../../hooks/useMontosOcultos';
import {
  etiquetaPeriodo,
  delDia,
  moverPeriodo,
  nombreMesLargo,
  periodoDe,
  periodoPersonalizado,
  plural,
  puedeAvanzar,
  type Periodo,
  type TipoPeriodo,
} from '../../../lib/caja';
import { fmtMoney } from '../../../lib/format';
import { descargarInformeCobros, nombreMes } from '../../../lib/informeCobros';
import { useAdmin } from '../AdminContext';
import { AbrirCajaModal, CerrarCajaModal, GastoModal, ReabrirCajaModal } from './CajaModals';
import type { CajaCtx } from './contexto';
import './caja.css';

const TIPOS: { id: Exclude<TipoPeriodo, 'personalizado'>; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
  { id: 'año', label: 'Año' },
];

const TABS = [
  { to: '/admin/caja', label: 'Resumen', end: true },
  { to: '/admin/caja/cobros', label: 'Cobros' },
  { to: '/admin/caja/pendientes', label: 'Pendientes', cuenta: true },
  { to: '/admin/caja/gastos', label: 'Gastos' },
  { to: '/admin/caja/cierres', label: 'Cierres' },
];

/** Elegir mes y año (y un rango personalizado) desde el nombre del período. */
function SelectorPeriodo({
  periodo,
  today,
  onChange,
  onClose,
}: {
  periodo: Periodo;
  today: string;
  onChange: (p: Periodo) => void;
  onClose: () => void;
}) {
  const [año, setAño] = useState(Number(periodo.desde.slice(0, 4)));
  const [desde, setDesde] = useState(periodo.desde);
  const [hasta, setHasta] = useState(periodo.hasta > today ? today : periodo.hasta);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fuera = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', fuera);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fuera);
      window.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  const actualY = Number(today.slice(0, 4));
  const actualM = Number(today.slice(5, 7));
  return (
    <div ref={ref} className="periodo-pop" role="dialog" aria-label="Elegir período">
      <div className="periodo-pop-año">
        <button type="button" className="icon-btn" onClick={() => setAño((y) => y - 1)} aria-label="Año anterior">
          <IconChevronLeft size={18} sw={2.6} />
        </button>
        <span className="num">{año}</span>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setAño((y) => y + 1)}
          disabled={año >= actualY}
          aria-label="Año siguiente"
        >
          <IconChevronRight size={18} sw={2.6} />
        </button>
      </div>
      <div className="periodo-pop-meses">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((mes) => {
          const futuro = año > actualY || (año === actualY && mes > actualM);
          const on = periodo.tipo === 'mes' && Number(periodo.desde.slice(0, 4)) === año && Number(periodo.desde.slice(5, 7)) === mes;
          return (
            <button
              key={mes}
              type="button"
              className={on ? 'is-on' : ''}
              disabled={futuro}
              onClick={() => {
                onChange(periodoDe('mes', `${año}-${String(mes).padStart(2, '0')}-01`));
                onClose();
              }}
            >
              {nombreMesLargo(mes).slice(0, 3)}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-chico"
        onClick={() => {
          onChange(periodoDe('año', `${año}-01-01`));
          onClose();
        }}
      >
        Todo {año}
      </button>
      <div className="periodo-pop-rango">
        <span className="cobro-label">Personalizado</span>
        <div>
          <label>
            <span className="sr-only">Desde</span>
            <input type="date" className="input" value={desde} max={today} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label>
            <span className="sr-only">Hasta</span>
            <input type="date" className="input" value={hasta} max={today} onChange={(e) => setHasta(e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          className="btn btn-s"
          disabled={!desde || !hasta}
          onClick={() => {
            onChange(periodoPersonalizado(desde, hasta));
            onClose();
          }}
        >
          Ver ese rango
        </button>
      </div>
    </div>
  );
}

/** Caja (solo el administrador): encabezado fijo con el período compartido por las pestañas. */
export default function CajaLayout() {
  const { today, db } = useStore();
  const { name } = useAuth();
  const { openCobro, toast, cambios } = useAdmin();
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoDe('mes', today));
  const [eligiendo, setEligiendo] = useState(false);
  const [oculto, alternarOculto] = useMontosOcultos();
  const [modal, setModal] = useState<{ tipo: 'gasto' | 'retiro' } | { tipo: 'abrir' } | { tipo: 'cerrar' | 'reabrir'; dia: string } | null>(
    null,
  );
  const [bajando, setBajando] = useState(false);
  const { pathname } = useLocation();
  const { datos, cargando, error, recargar } = useDatosCaja(periodo, today, cambios);

  const plata = useCallback((n: number) => (oculto ? '$ •••' : n < 0 ? `−${fmtMoney(-n)}` : fmtMoney(n)), [oculto]);
  const quien = useCallback((id: string | null) => (id && datos?.personal.get(id)) || '—', [datos]);
  const cerrarModal = useCallback(() => setModal(null), []);
  const listo = useCallback(
    (msg: string) => {
      setModal(null);
      toast(msg);
      void recargar();
    },
    [toast, recargar],
  );

  const ctx = useMemo<CajaCtx>(
    () => ({
      periodo,
      datos,
      cargando,
      plata,
      quien,
      recargar,
      abrirGasto: (tipo = 'gasto') => setModal({ tipo }),
      abrirCierre: (dia) => setModal({ tipo: 'cerrar', dia }),
      abrirReapertura: (dia) => setModal({ tipo: 'reabrir', dia }),
    }),
    [periodo, datos, cargando, plata, quien, recargar],
  );

  const elegirTipo = (t: Exclude<TipoPeriodo, 'personalizado'>) => setPeriodo(periodoDe(t, periodo.hasta < today ? periodo.hasta : today));

  /** El informe contable es mensual: se baja el del mes en que termina el período, sin pasar del mes en curso. */
  const finInforme = periodo.hasta < today ? periodo.hasta : today;
  const mesInforme = { año: Number(finInforme.slice(0, 4)), mes: Number(finInforme.slice(5, 7)) };
  const descargar = async () => {
    setBajando(true);
    try {
      const n = await descargarInformeCobros(mesInforme, {
        emitidoPor: name ?? 'Administrador',
        alumnos: new Map([...db.members, ...db.bajas].map((m) => [m.dni, m.name])),
      });
      toast(
        n
          ? `Informe de ${nombreMes(mesInforme)} descargado · ${n} ${n === 1 ? 'cobro' : 'cobros'}`
          : `No hay cobros en ${nombreMes(mesInforme)}`,
        !n,
      );
    } catch (e) {
      toast(`No se pudo armar el informe: ${(e as Error).message}`, true);
    } finally {
      setBajando(false);
    }
  };

  const hoy = datos?.hoy;
  const abierta = Boolean(hoy?.abiertaEn) && !hoy?.cerradaEn;
  const cerrada = Boolean(hoy?.cerradaEn);
  const enPendientes = pathname.startsWith('/admin/caja/pendientes');
  const otrosSinCerrar = (datos?.diasSinCerrar.length ?? 1) - 1;

  return (
    <main className="page caja">
      <header className="caja-head">
        <div className="caja-head-fila">
          <h1>Caja</h1>
          <div className="caja-acciones">
            <button
              type="button"
              className="theme-toggle"
              onClick={alternarOculto}
              aria-label={oculto ? 'Mostrar montos' : 'Ocultar montos'}
              aria-pressed={oculto}
            >
              {oculto ? <IconEyeOff size={20} sw={2.2} /> : <IconEye size={20} sw={2.2} />}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={descargar}
              disabled={bajando}
              title={`Informe de cobros de ${nombreMes(mesInforme)} en Excel`}
            >
              <IconDownload size={18} sw={2.4} />
              {bajando ? 'Armando…' : 'Excel'}
            </button>
            <button type="button" className="btn btn-s" onClick={() => setModal({ tipo: 'gasto' })}>
              <IconReceipt size={18} sw={2.2} />
              Registrar gasto
            </button>
            <button type="button" className="btn btn-y caja-cobrar" onClick={openCobro}>
              <IconCash size={20} sw={2.2} />
              Registrar cobro
            </button>
          </div>
        </div>

        <div className="caja-head-fila">
          <div className={`caja-periodo${enPendientes ? ' is-off' : ''}`}>
            <div className="chips caja-chips" role="group" aria-label="Período">
              {TIPOS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`chip${periodo.tipo === t.id ? ' is-on' : ''}`}
                  aria-pressed={periodo.tipo === t.id}
                  onClick={() => elegirTipo(t.id)}
                >
                  <span>{t.label}</span>
                </button>
              ))}
              <button
                type="button"
                className={`chip${periodo.tipo === 'personalizado' ? ' is-on' : ''}`}
                aria-pressed={periodo.tipo === 'personalizado'}
                onClick={() => setEligiendo(true)}
              >
                <span>Personalizado</span>
              </button>
            </div>
            <div className="caja-nav-periodo">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPeriodo(moverPeriodo(periodo, -1))}
                aria-label="Período anterior"
              >
                <IconChevronLeft size={20} sw={2.6} />
              </button>
              <button
                type="button"
                className="caja-nombre-periodo"
                onClick={() => setEligiendo((x) => !x)}
                aria-expanded={eligiendo}
                aria-haspopup="dialog"
              >
                {etiquetaPeriodo(periodo, today)}
                <IconChevronDown size={16} sw={2.6} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPeriodo(moverPeriodo(periodo, 1))}
                disabled={!puedeAvanzar(periodo, today)}
                aria-label="Período siguiente"
              >
                <IconChevronRight size={20} sw={2.6} />
              </button>
              {eligiendo && <SelectorPeriodo periodo={periodo} today={today} onChange={setPeriodo} onClose={() => setEligiendo(false)} />}
            </div>
            {enPendientes && <span className="caja-nota">Pendientes no depende del período</span>}
          </div>

          {hoy && (
            <div className="caja-estado">
              <span className={`caja-punto${abierta ? ' is-on' : ''}`} aria-hidden="true" />
              {abierta ? (
                <>
                  <span className="caja-estado-txt">Caja abierta</span>
                  <span className="num">{plata(hoy.esperado)}</span>
                  <span className="caja-estado-sub">en efectivo</span>
                  <button type="button" className="btn btn-s btn-chico" onClick={() => setModal({ tipo: 'cerrar', dia: today })}>
                    <IconLock size={16} sw={2.4} />
                    Cerrar caja
                  </button>
                </>
              ) : cerrada ? (
                <>
                  <span className="caja-estado-txt">Caja de hoy cerrada</span>
                  <button type="button" className="btn btn-s btn-chico" onClick={() => setModal({ tipo: 'reabrir', dia: today })}>
                    <IconUnlock size={16} sw={2.4} />
                    Reabrir caja
                  </button>
                </>
              ) : (
                <>
                  <span className="caja-estado-txt">Caja sin abrir</span>
                  <button type="button" className="btn btn-s btn-chico" onClick={() => setModal({ tipo: 'abrir' })}>
                    <IconUnlock size={16} sw={2.4} />
                    Abrir caja
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {datos?.sinCerrar && (
          <div className="caja-aviso" role="status">
            <IconAlert size={18} sw={2.2} />
            <span>
              <b>La caja {delDia(datos.sinCerrar.dia, today)} quedó sin cerrar.</b> Hay {plata(datos.sinCerrar.esperado)} en efectivo para
              contar.{otrosSinCerrar > 0 && ` Además, hay ${plural(otrosSinCerrar, 'día más', 'días más')} sin cerrar.`}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-chico"
              onClick={() => setModal({ tipo: 'cerrar', dia: datos.sinCerrar!.dia })}
            >
              Cerrarla
            </button>
          </div>
        )}
      </header>

      <nav className="caja-tabs" aria-label="Secciones de la caja">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => (isActive ? 'is-on' : '')}>
            {t.label}
            {t.cuenta && datos && datos.deudas.length > 0 && <span className="num caja-tab-cuenta">{datos.deudas.length}</span>}
          </NavLink>
        ))}
      </nav>

      {error && (
        <div className="admin-banner" role="alert">
          <span>{error}</span>
          <button className="btn btn-s" onClick={() => void recargar()}>
            Reintentar
          </button>
        </div>
      )}
      {!datos && !error && <div className="admin-banner admin-banner-soft">Cargando la caja…</div>}
      {datos && <Outlet context={ctx} />}

      {modal && (modal.tipo === 'gasto' || modal.tipo === 'retiro') && datos && (
        <GastoModal tipoInicial={modal.tipo} efectivo={datos.hoy.esperado} onClose={cerrarModal} onDone={listo} />
      )}
      {modal?.tipo === 'abrir' && <AbrirCajaModal sinCerrar={datos?.sinCerrar ?? null} onClose={cerrarModal} onDone={listo} />}
      {modal?.tipo === 'cerrar' && <CerrarCajaModal dia={modal.dia} onClose={cerrarModal} onDone={listo} />}
      {modal?.tipo === 'reabrir' && <ReabrirCajaModal dia={modal.dia} onClose={cerrarModal} onDone={listo} />}
    </main>
  );
}
