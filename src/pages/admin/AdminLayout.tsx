import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type MouseEvent } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  IconActivity,
  IconCash,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconDumbbell,
  IconHome,
  IconLogIn,
  IconLogOut,
  IconMore,
  IconPackage,
  IconSettings,
  IconUsers,
  IconX,
} from '../../components/Icons';
import { Logo } from '../../components/Logo';
import { ThemeToggle } from '../../components/ThemeToggle';
import { Modal } from '../../components/ui';
import { ROLE_LABEL, ROLE_SHORT, useAuth } from '../../data/auth';
import { StoreProvider, useStore } from '../../data/store';
import { useZonaGimnasio } from '../../lib/zonaGimnasio';
import { CobrarModal } from './caja/CobrarModal';
import { CobroModal } from './modals';
import { AdminCtx, type AdminActions } from './AdminContext';
import './admin.css';

type NavItem = {
  to: string;
  label: string;
  Icon: ComponentType<{ size?: number }>;
  end?: boolean;
  adminOnly?: boolean;
  /** Se abre en otra pestaña (la pantalla de ingreso) y la actual no cambia. */
  nuevaPestana?: string;
  /** Nombre completo para la hoja «Más» del celular (la barra usa el corto). */
  largo?: string;
};
/** Secciones que quedan siempre a la vista en la barra del celular, en este orden; el resto va en «Más». */
const FIJAS_MOVIL = ['/admin', '/admin/alumnos', '/admin/caja', '/admin/rutinas'];
/** Los entrenadores solo ven Alumnos y Rutinas; el resto es del administrador. */
const NAV: NavItem[] = [
  { to: '/admin', label: 'Inicio', Icon: IconHome, end: true, adminOnly: true },
  { to: '/admin/puerta', label: 'Puerta', Icon: DoorIcon, adminOnly: true, nuevaPestana: '/puerta' },
  { to: '/admin/alumnos', label: 'Alumnos', Icon: IconUsers },
  { to: '/admin/rutinas', label: 'Rutinas', Icon: IconDumbbell },
  { to: '/admin/ingresos', label: 'Ingresos', Icon: IconLogIn, adminOnly: true },
  { to: '/admin/caja', label: 'Caja', Icon: IconCash, adminOnly: true },
  { to: '/admin/productos', label: 'Productos', Icon: IconPackage, adminOnly: true },
  { to: '/admin/estadisticas', label: 'Estadíst.', largo: 'Estadísticas', Icon: IconActivity, adminOnly: true },
  { to: '/admin/configuracion', label: 'Config.', largo: 'Configuración', Icon: IconSettings, adminOnly: true },
];

function DoorIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13 4h3a2 2 0 0 1 2 2v14" />
      <path d="M2 20h3" />
      <path d="M13 20h9" />
      <path d="M10 12v.01" />
      <path d="M13 4.56v16.01a.5.5 0 0 1-.62.49L5 19V5.56a2 2 0 0 1 1.51-1.94l4-1A2 2 0 0 1 13 4.56Z" />
    </svg>
  );
}

export { DoorIcon };

/** Puerta de entrada del panel: verifica la sesión y recién ahí carga los datos. */
export default function AdminLayout() {
  const { role, checking } = useAuth();
  if (checking) return <div className="admin-loading">Cargando…</div>;
  if (!role) return <Navigate to="/acceso" replace />;
  return (
    <StoreProvider>
      <AdminShell />
    </StoreProvider>
  );
}

function AdminShell() {
  const { role, canCreate, logout } = useAuth();
  // Al cambiar la zona del gimnasio se vuelven a montar solo las pantallas; el toast y la navegación quedan.
  const zona = useZonaGimnasio();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [payFor, setPayFor] = useState<{ dni: string; deudaId?: string } | null>(null); // dni '' = sin alumno elegido
  // Alta de un alumno nuevo (con su primer pago), con el DNI si ya se escribió en el cobro.
  const [alta, setAlta] = useState<{ dni: string } | null>(null);
  const [cambios, setCambios] = useState(0);
  // Salida protegida: el mensaje vigente (ref, para que los clics lo lean sin volver a dibujar) y la acción esperando confirmación.
  const protegida = useRef<string | null>(null);
  const [salida, setSalida] = useState<{ mensaje: string; accion: () => void } | null>(null);
  // Celular: hoja «Más» con las secciones que no entran en la barra.
  const [masAbierto, setMasAbierto] = useState(false);
  const protegerSalida = useCallback((mensaje: string | null) => {
    protegida.current = mensaje;
  }, []);
  const pedirSalida = useCallback((accion: () => void) => {
    if (protegida.current) setSalida({ mensaje: protegida.current, accion });
    else accion();
  }, []);
  // Barra lateral: desplegada (con nombres) por defecto; la elección queda guardada en este navegador.
  const [plegada, setPlegada] = useState(() => {
    try {
      return localStorage.getItem('gymaccess.navPlegada') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('gymaccess.navPlegada', plegada ? '1' : '0');
    } catch {
      /* sin almacenamiento: queda solo para esta sesión */
    }
  }, [plegada]);
  // Objeto nuevo en cada aviso: si se repite el mismo texto, el temporizador arranca de nuevo.
  const [toastMsg, setToast] = useState<{ msg: string; error: boolean } | null>(null);
  const setToastMsg = useCallback((msg: string, error = false) => setToast({ msg, error }), []);

  useEffect(() => {
    if (!toastMsg) return;
    const id = setTimeout(() => setToast(null), toastMsg.error ? 6000 : 3200);
    return () => clearTimeout(id);
  }, [toastMsg]);

  // Volver arriba al cambiar de pantalla.
  useEffect(() => {
    document.querySelector('.admin-scroll')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    setMasAbierto(false);
  }, [pathname]);
  // Esc cierra la hoja «Más» y, abierta, la pantalla de atrás no se desplaza.
  useEffect(() => {
    if (!masAbierto) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMasAbierto(false);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [masAbierto]);

  const actions = useMemo<AdminActions>(
    () => ({
      openPayment: (dni) => setPayFor({ dni: dni ?? '' }),
      openDeuda: (dni, cobroId) => setPayFor({ dni, deudaId: cobroId }),
      openCobro: () => setPayFor({ dni: '' }),
      // Algunos botones le pasan el clic como argumento: solo vale un DNI (texto).
      openAlta: (dni) => setAlta({ dni: typeof dni === 'string' ? dni : '' }),
      toast: setToastMsg,
      cambios,
      refrescar: () => setCambios((n) => n + 1),
      protegerSalida,
      pedirSalida,
    }),
    [setToastMsg, cambios, protegerSalida, pedirSalida],
  );

  const closePay = useCallback(() => setPayFor(null), []);
  const closeAlta = useCallback(() => setAlta(null), []);

  if (!role) return <Navigate to="/acceso" replace />;
  const nav = NAV.filter((n) => !n.adminOnly || role === 'admin');
  // Celular: las fijas en su orden y el resto en «Más» (si no sobra ninguna, no hay botón «Más»).
  const fijas = FIJAS_MOVIL.map((to) => nav.find((n) => n.to === to)).filter((n): n is NavItem => !!n);
  const resto = nav.filter((n) => !FIJAS_MOVIL.includes(n.to));
  const masActivo = resto.some((n) => !n.nuevaPestana && (pathname === n.to || pathname.startsWith(`${n.to}/`)));
  /** Va a una sección respetando la salida protegida (Ctrl, Meta, Shift, Alt o clic medio abren un enlace común). */
  const irA = (e: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (!protegida.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    pedirSalida(() => navigate(to));
  };
  // «Registrar cobro» flotante: en todas las pantallas menos Inicio, que ya tiene el botón arriba.
  const showFab =
    canCreate &&
    pathname !== '/admin' &&
    pathname !== '/admin/' &&
    !pathname.startsWith('/admin/configuracion') &&
    !pathname.startsWith('/admin/puerta') &&
    !pathname.startsWith('/admin/rutinas/');
  // En la Caja el botón ya está arriba: el flotante queda solo en el celular.
  const fabSoloCelular = pathname.startsWith('/admin/caja');

  return (
    <AdminCtx.Provider value={actions}>
      <div className={`admin${showFab ? ' has-fab' : ''}`}>
        <header className="admin-topbar">
          <Logo kind="mark" height={36} />
          <span className="admin-topbar-title">{ROLE_SHORT[role]}</span>
          <ThemeToggle />
          <button className="theme-toggle" onClick={() => pedirSalida(logout)} aria-label="Cerrar sesión">
            <IconLogOut size={22} sw={2.2} />
          </button>
        </header>

        <nav className={`admin-nav${plegada ? ' is-plegada' : ''}`} aria-label="Secciones">
          {/* Siempre el mismo logo en el mismo lugar: plegada solo se recorta y queda la "G". */}
          <div className="admin-nav-brand">
            <Logo height={40} className="admin-nav-logo" />
          </div>
          {nav.map(({ to, label, Icon, end, nuevaPestana }) =>
            nuevaPestana ? (
              <a
                key={to}
                href={nuevaPestana}
                target="_blank"
                className="admin-nav-item"
                title={plegada ? label : undefined}
                onClick={(e) => {
                  // window.open conserva el opener: la puerta lo usa para cerrarse sola al salir.
                  e.preventDefault();
                  window.open(nuevaPestana, '_blank');
                }}
              >
                <span className="admin-nav-icon">
                  <Icon size={26} />
                </span>
                <span>{label}</span>
              </a>
            ) : (
              <NavLink
                key={to}
                to={to}
                end={end}
                title={plegada ? label : undefined}
                className={({ isActive }) => `admin-nav-item${isActive ? ' is-active' : ''}`}
                onClick={(e) => irA(e, to)}
              >
                <span className="admin-nav-icon">
                  <Icon size={26} />
                </span>
                <span>{label}</span>
              </NavLink>
            ),
          )}
          <div className="admin-nav-foot">
            <button
              className="theme-toggle admin-nav-toggle"
              onClick={() => setPlegada((v) => !v)}
              aria-label={plegada ? 'Mostrar los nombres del menú' : 'Mostrar solo los iconos del menú'}
              title={plegada ? 'Desplegar menú' : 'Plegar menú'}
              aria-expanded={!plegada}
            >
              {plegada ? <IconChevronRight size={22} sw={2.2} /> : <IconChevronLeft size={22} sw={2.2} />}
            </button>
            <ThemeToggle />
            <button
              className="theme-toggle"
              onClick={() => pedirSalida(logout)}
              aria-label={`Cerrar sesión de ${ROLE_LABEL[role].toLowerCase()}`}
              title="Cerrar sesión"
            >
              <IconLogOut size={22} sw={2.2} />
            </button>
          </div>
        </nav>

        {/* Celular: las secciones de uso diario siempre a la vista y el resto en «Más». */}
        <nav className="admin-tabs" aria-label="Secciones">
          {fijas.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `admin-tab${isActive ? ' is-active' : ''}`}
              onClick={(e) => irA(e, to)}
            >
              <Icon size={24} />
              <span>{label}</span>
            </NavLink>
          ))}
          {resto.length > 0 && (
            <button
              type="button"
              className={`admin-tab${masActivo || masAbierto ? ' is-active' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={masAbierto}
              onClick={() => setMasAbierto((v) => !v)}
            >
              <IconMore size={24} />
              <span>Más</span>
            </button>
          )}
        </nav>
        {masAbierto && (
          <div className="admin-mas-fondo" onClick={() => setMasAbierto(false)}>
            <div className="admin-mas" role="dialog" aria-modal="true" aria-label="Más secciones" onClick={(e) => e.stopPropagation()}>
              <span className="admin-mas-asa" aria-hidden="true" />
              {resto.map(({ to, label, largo, Icon, nuevaPestana }) =>
                nuevaPestana ? (
                  <a
                    key={to}
                    href={nuevaPestana}
                    target="_blank"
                    className="admin-mas-item"
                    onClick={(e) => {
                      e.preventDefault();
                      window.open(nuevaPestana, '_blank');
                      setMasAbierto(false);
                    }}
                  >
                    <span className="admin-mas-icono">
                      <Icon size={24} />
                    </span>
                    <span>{largo ?? label}</span>
                  </a>
                ) : (
                  <NavLink
                    key={to}
                    to={to}
                    className={({ isActive }) => `admin-mas-item${isActive ? ' is-active' : ''}`}
                    onClick={(e) => {
                      setMasAbierto(false);
                      irA(e, to);
                    }}
                  >
                    <span className="admin-mas-icono">
                      <Icon size={24} />
                    </span>
                    <span>{largo ?? label}</span>
                  </NavLink>
                ),
              )}
            </div>
          </div>
        )}

        <div className="admin-scroll">
          <LoadState />
          <Outlet key={zona} />
        </div>
      </div>

      {showFab && (
        <button
          className={`fab${fabSoloCelular ? ' fab-celular' : ''}`}
          onClick={() => setPayFor({ dni: '' })}
          aria-label="Registrar cobro"
          title="Registrar cobro"
        >
          <IconCash size={28} sw={2.4} />
        </button>
      )}
      {canCreate && payFor !== null && (
        <CobrarModal
          dni={payFor.dni || undefined}
          deudaId={payFor.deudaId}
          onClose={closePay}
          onDone={(msg) => {
            setPayFor(null);
            setCambios((n) => n + 1);
            setToastMsg(msg);
          }}
          onAlta={(dni) => {
            setPayFor(null);
            setAlta({ dni: dni ?? '' });
          }}
        />
      )}
      {canCreate && alta && (
        <CobroModal
          initialTipo="alta"
          initialDni={alta.dni}
          onClose={closeAlta}
          onRenewed={(msg) => {
            setAlta(null);
            setCambios((n) => n + 1);
            setToastMsg(msg);
          }}
          onCreated={(dni, msg) => {
            setAlta(null);
            setCambios((n) => n + 1);
            setToastMsg(`${msg} · generale su código de activación`);
            pedirSalida(() => navigate(`/admin/alumnos/${dni}`, { state: { nuevo: true } }));
          }}
        />
      )}
      {salida && (
        <Modal title="¿Salir sin entregar los códigos?" onClose={() => setSalida(null)}>
          <p className="row-sub">{salida.mensaje}</p>
          <div className="tile-actions">
            <button className="btn btn-y" onClick={() => setSalida(null)}>
              Quedarme acá
            </button>
            <button
              className="btn btn-s"
              onClick={() => {
                const { accion } = salida;
                setSalida(null);
                protegida.current = null;
                accion();
              }}
            >
              Salir igual
            </button>
          </div>
        </Modal>
      )}
      {toastMsg && (
        <div className="toast" role={toastMsg.error ? 'alert' : 'status'}>
          {toastMsg.error ? (
            <IconX size={20} sw={3} style={{ color: 'var(--noTx)' }} />
          ) : (
            <IconCheck size={20} sw={3} style={{ color: 'var(--ok)' }} />
          )}
          <span>{toastMsg.msg}</span>
        </div>
      )}
    </AdminCtx.Provider>
  );
}

/** Aviso de carga / error de conexión con la base. */
function LoadState() {
  const { loading, error, refresh } = useStore();
  if (error) {
    return (
      <div className="admin-banner" role="alert">
        <span>{error}</span>
        <button className="btn btn-s" onClick={refresh}>
          Reintentar
        </button>
      </div>
    );
  }
  return loading ? <div className="admin-banner admin-banner-soft">Cargando datos…</div> : null;
}
