import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { IconEye, IconEyeOff, IconLayout, IconSearch } from '../../components/Icons';
import { ROLE_LABEL, useAuth } from '../../data/auth';
import { useStore } from '../../data/store';
import { useDatosInicio } from '../../hooks/useDatosInicio';
import { useDisenoInicio } from '../../hooks/useDisenoInicio';
import { useMontosOcultos } from '../../hooks/useMontosOcultos';
import { useNow } from '../../hooks/useNow';
import { fmtTime, zonaGimnasio } from '../../lib/dates';
import { fmtMoney, initials } from '../../lib/format';
import { paraSinCaja, sinConexionDesde } from '../../lib/inicioVista';
import { ATAJOS, CATALOGO, enOrden, type Atajo } from '../../lib/widgets';
import { useAdmin } from './AdminContext';
import { GastoModal } from './caja/CajaModals';
import { IngresoManualModal } from './IngresoManual';
import { ATAJO_INFO, WidgetCuerpo, type Acciones, type CtxInicio } from './widgets/Widgets';
import './inicio.css';
import './widgets/widgets.css';

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * En pantallas anchas todo el Inicio se agranda en proporción (letras, números y tarjetas), según el ancho.
 * Así se ve igual que en una pantalla normal; si no entra a lo alto, la página scrollea.
 */
function escalaDe(ancho: number) {
  if (ancho <= 1920) return 1;
  return Math.round(Math.min(1.8, ancho / 1920) * 100) / 100;
}
function useEscala() {
  const [e, setE] = useState(() => escalaDe(window.innerWidth));
  useEffect(() => {
    const onResize = () => setE(escalaDe(window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return e;
}

/**
 * Si el navegador perdió la conexión, o las consultas fallan aun estando online, y a qué hora llegó el último dato
 * cargado con éxito (`ultimoOk`, no el reloj local).
 */
function useConexion(fallo: boolean, ultimoOk: number): string | null {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  const desde = sinConexionDesde(online, fallo, ultimoOk);
  return desde === null ? null : fmtTime(desde);
}

/** Inicio del administrador: los widgets que armó cada uno (Configuración → Personalizar inicio), con la puerta en vivo. */
export default function Inicio() {
  const now = useNow(15000);
  const { name, role } = useAuth();
  const { byDni, refreshEntries, refreshMembers, refresh, loading, error: errorCarga } = useStore();
  const { openCobro, openAlta, openPayment, refrescar, toast } = useAdmin();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [manual, setManual] = useState(false);
  const [gasto, setGasto] = useState(false);
  const [ocultos, alternarMontos] = useMontosOcultos();
  const { diseno } = useDisenoInicio();
  const { datos, caja } = useDatosInicio(ocultos);
  // Última carga exitosa de datos y si alguna de las consultas en vivo está fallando.
  const [ultimoOk, setUltimoOk] = useState(() => Date.now());
  const [fallo, setFallo] = useState(false);
  const fallos = useRef({ ingresos: false, alumnos: false });
  const sinConexion = useConexion(fallo || Boolean(errorCarga) || caja.error !== null, ultimoOk);
  const buscador = useRef<HTMLInputElement>(null);
  const escala = useEscala();

  // En vivo: los ingresos se vuelven a pedir cada 6 s y los alumnos cada 15 s, mientras la pestaña está a la vista.
  useEffect(() => {
    const marcar = (cual: 'ingresos' | 'alumnos', ok: boolean) => {
      fallos.current[cual] = !ok;
      if (ok) setUltimoOk(Date.now());
      setFallo(fallos.current.ingresos || fallos.current.alumnos);
    };
    const ingresos = setInterval(() => {
      if (!document.hidden) void refreshEntries().then((ok) => marcar('ingresos', ok));
    }, 6000);
    const alumnos = setInterval(() => {
      if (!document.hidden) void refreshMembers().then((ok) => marcar('alumnos', ok));
    }, 15000);
    return () => {
      clearInterval(ingresos);
      clearInterval(alumnos);
    };
  }, [refreshEntries, refreshMembers]);

  // Ctrl K (o ⌘ K) lleva al buscador.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        buscador.current?.focus();
        buscador.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const acciones = useMemo<Acciones>(() => {
    const enfocar = () => {
      buscador.current?.focus();
      buscador.current?.select();
    };
    const run: Record<Atajo, () => void> = {
      pago: openCobro,
      nuevo: openAlta,
      manual: () => setManual(true),
      puerta: () => navigate('/admin/puerta'),
      buscar: enfocar,
      cobros: () => navigate('/admin/caja/cobros'),
    };
    return Object.fromEntries(ATAJOS.map((k) => [k, { ...ATAJO_INFO[k], run: run[k] }])) as Acciones;
  }, [openCobro, openAlta, navigate]);

  const buscar = (e: FormEvent) => {
    e.preventDefault();
    const s = q.trim();
    if (!s) return;
    const digits = s.replace(/\D/g, '');
    if (digits.length >= 7 && byDni.has(digits)) navigate(`/admin/alumnos/${digits}`);
    else navigate(`/admin/alumnos?q=${encodeURIComponent(s)}`);
  };

  const zona = zonaGimnasio();
  const fecha = mayuscula(
    now.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: zona }).replace(',', ''),
  );

  const ctx: CtxInicio = {
    plata: (n) => (ocultos ? '$ •••••' : fmtMoney(n)),
    mes: now.toLocaleDateString('es-AR', { month: 'long', timeZone: zona }),
    errorDatos: Boolean(errorCarga) && !loading,
    reintentar: () => void refresh(),
    caja: {
      permiso: caja.permiso,
      cargando: caja.cargando,
      error: caja.error,
      cargada: caja.cargada,
      recargar: () => void caja.recargar(),
    },
    abrirGasto: () => setGasto(true),
    sinConexion,
  };
  // Sin permiso de Caja (el entrenador) no hay widgets de plata y el resto ocupa su lugar.
  const lista = useMemo(() => (caja.permiso ? diseno : paraSinCaja(diseno)), [caja.permiso, diseno]);

  const ojo = (
    <button
      type="button"
      className="dash-eye"
      onClick={alternarMontos}
      aria-pressed={ocultos}
      data-tip={ocultos ? 'Mostrar montos' : 'Ocultar montos'}
      aria-label={ocultos ? 'Mostrar montos' : 'Ocultar montos'}
    >
      {ocultos ? <IconEyeOff size={20} sw={1.8} /> : <IconEye size={20} sw={1.8} />}
    </button>
  );

  return (
    <main className="dash" style={escala > 1 ? { zoom: escala } : undefined}>
      <header className="dash-top">
        <form className="dash-search" onSubmit={buscar} role="search">
          <IconSearch size={24} sw={2.2} />
          <input
            ref={buscador}
            placeholder="Buscar alumno por DNI o nombre"
            aria-label="Buscar alumno por DNI o nombre"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd className="dash-kbd" aria-hidden="true">
            Ctrl K
          </kbd>
        </form>
        <div className="dash-date">
          <b>{fecha}</b>
          <span>{fmtTime(now.getTime())} h</span>
        </div>
        <Link
          to="/admin/configuracion/inicio"
          className="dash-personalizar"
          title="Personalizar el inicio"
          aria-label="Personalizar el inicio"
        >
          <IconLayout size={22} sw={2.2} />
        </Link>
        <div className="dash-user">
          <span className="dash-avatar" aria-hidden="true">
            {initials(name ?? 'Administrador')}
          </span>
          <div>
            <b>{name ?? 'Administrador'}</b>
            <span>{role ? ROLE_LABEL[role] : ''}</span>
          </div>
        </div>
      </header>

      {lista.length > 0 ? (
        <div className="wg-grid is-inicio" data-sin-caja={caja.permiso ? undefined : ''}>
          {enOrden(lista).map((w) => {
            const d = datos(w.type, w.period ?? 'hoy');
            const info = CATALOGO[w.type];
            // El enlace cubre toda la tarjeta salvo en las que tienen sus propios botones o filas.
            const cubierta = d.to && !['btns', 'acciones', 'movs'].includes(d.kind) && !['recaudacion', 'ultimos'].includes(w.type);
            return (
              <section
                key={w.id}
                className="wg"
                data-tipo={w.type}
                aria-busy={loading || undefined}
                style={
                  {
                    ['--gx' as string]: w.x,
                    ['--gy' as string]: w.y,
                    ['--gw' as string]: w.w,
                    ['--gh' as string]: w.h,
                  } as CSSProperties
                }
              >
                {cubierta && !loading && !ctx.errorDatos && (
                  <Link to={d.to!} className="wg-enlace" aria-label={`${info.nombre}: ver más`} />
                )}
                <ErrorBoundary
                  resetKey={`${w.id}-${w.w}x${w.h}`}
                  fallback={(e) => (
                    <div className="wg-error" role="alert">
                      <b>{info.nombre}</b>
                      <span>No se pudo mostrar este widget: {e.message}</span>
                    </div>
                  )}
                >
                  <WidgetCuerpo
                    widget={w}
                    datos={d}
                    acciones={acciones}
                    onCobrar={openPayment}
                    ojo={info.dinero ? ojo : undefined}
                    cargando={loading}
                    ctx={ctx}
                  />
                </ErrorBoundary>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="wg-vacio-inicio">
          <b>Tu Inicio está vacío</b>
          <span>Sumá los widgets que quieras ver desde Configuración.</span>
          <Link to="/admin/configuracion/inicio" className="btn btn-y">
            Personalizar inicio
          </Link>
        </div>
      )}

      {gasto && (
        <GastoModal
          tipoInicial="gasto"
          efectivo={caja.efectivo}
          onClose={() => setGasto(false)}
          onDone={(msg) => {
            setGasto(false);
            toast(msg);
            refrescar();
          }}
        />
      )}

      {manual && (
        <IngresoManualModal
          onClose={() => setManual(false)}
          onDone={() => {
            void refreshEntries();
          }}
        />
      )}
    </main>
  );
}
