import './lib/migrarClaves'; // primero de todo: pasa las claves viejas «gymacces.*» a «gymaccess.*»
import './styles.css';
import './lib/pwa'; // escucha el aviso de instalación desde el primer momento
import { StrictMode, Suspense, lazy, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { supabaseConfigured } from './lib/supabase';
import { ZONA_DEFAULT } from './lib/zonas';
import { cargarZonaGimnasio, vigilarZonaGimnasio } from './lib/zonaGimnasio';
import { cargarMarca, vigilarMarca } from './lib/marca';
import SetupNeeded from './pages/SetupNeeded';
import AdminOnly from './pages/admin/AdminOnly';
import SoloAltas from './pages/admin/SoloAltas';
import { AuthProvider, useAuth } from './data/auth';
import { initTheme } from './hooks/useTheme';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PwaUpdate } from './components/PwaUpdate';
import { Logo } from './components/Logo';
import { Offline } from './components/Offline';
import StudentApp from './pages/student/StudentApp';
import StudentHome from './pages/student/StudentHome';
import Workout from './pages/student/Workout';
import History from './pages/student/History';
import MisRutinas from './pages/student/MisRutinas';
import RutinaPropia from './pages/student/RutinaPropia';
import Ajustes from './pages/student/Ajustes';
import Asistente from './pages/student/Asistente';
import './effects.css'; // efectos de aparición y hover (al final para ganar a los estilos de cada pantalla)

/**
 * Pantallas del personal y de la puerta: se bajan recién al entrar, así el alumno no descarga el panel.
 * Cada una con su Suspense, para que el menú del panel no desaparezca mientras llega.
 */
function diferida(cargar: () => Promise<{ default: ComponentType }>) {
  const Pantalla = lazy(cargar);
  return function Diferida() {
    return (
      <Suspense fallback={<main className="page" />}>
        <Pantalla />
      </Suspense>
    );
  };
}
const AdminLayout = diferida(() => import('./pages/admin/AdminLayout'));
const Door = diferida(() => import('./pages/Door'));
const Puerta = diferida(() => import('./pages/admin/Puerta'));
const Inicio = diferida(() => import('./pages/admin/Inicio'));
const Alumnos = diferida(() => import('./pages/admin/Alumnos'));
const AlumnoDetalle = diferida(() => import('./pages/admin/AlumnoDetalle'));
const CajaLayout = diferida(() => import('./pages/admin/caja/CajaLayout'));
const Resumen = diferida(() => import('./pages/admin/caja/Resumen'));
const CobrosCaja = diferida(() => import('./pages/admin/caja/Cobros'));
const Pendientes = diferida(() => import('./pages/admin/caja/Pendientes'));
const Gastos = diferida(() => import('./pages/admin/caja/Gastos'));
const Cierres = diferida(() => import('./pages/admin/caja/Cierres'));
const Productos = diferida(() => import('./pages/admin/Productos'));
const Rutinas = diferida(() => import('./pages/admin/Rutinas'));
const RutinaRuta = diferida(() => import('./pages/admin/RutinaRuta'));
const PlanSemanal = diferida(() => import('./pages/admin/PlanSemanal'));
const Configuracion = diferida(() => import('./pages/admin/Configuracion'));
const PersonalizarInicio = diferida(() => import('./pages/admin/PersonalizarInicio'));
const Credenciales = diferida(() => import('./pages/admin/Credenciales'));
const StaffLogin = diferida(() => import('./pages/staff/StaffLogin'));
const Ingresos = diferida(() => import('./pages/admin/Ingresos'));
// Las estadísticas cargan la librería de gráficos: se baja solo cuando el administrador entra a esa pantalla.
const Estadisticas = diferida(() => import('./pages/admin/Estadisticas'));

/** Inicio del panel: el administrador ve los números del día; el entrenador entra directo a la lista de alumnos. */
function AdminHome() {
  const { role } = useAuth();
  return role === 'admin' ? <Inicio /> : <Navigate to="/admin/alumnos" replace />;
}

/** Mientras llega la zona del gimnasio: solo la marca sobre el fondo del tema. */
function Arranque() {
  return (
    <div className="arranque">
      <Logo kind="mark" height={56} />
    </div>
  );
}

// Tema guardado antes del primer render (sin parpadeo) y sincronizado entre pestañas.
initTheme();

// La zona del gimnasio se carga antes del primer render: ninguna hora sale con la zona equivocada.
/** Si una pantalla falla al dibujarse, se muestra el motivo en vez de dejar todo en negro; al cambiar de pantalla se reintenta. */
function Pantallas({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

// Mientras espera se muestra la marca, no una pantalla vacía.
const root = createRoot(document.getElementById('root')!);
if (supabaseConfigured) root.render(<Arranque />);
// Sin Supabase configurado no se llama a la base (cargarZonaGimnasio nunca tira error).
// La marca (nombre, color, logos) se carga en paralelo: con una guardada resuelve enseguida; sin ella, espera hasta 1,5 s.
const zonaLista = supabaseConfigured ? Promise.all([cargarZonaGimnasio(), cargarMarca()]) : Promise.resolve(ZONA_DEFAULT);
// Mientras la app está abierta, la zona se vuelve a consultar al volver la pestaña a primer plano.
if (supabaseConfigured) {
  vigilarZonaGimnasio();
  vigilarMarca();
}
void zonaLista.then(() => {
  root.render(
    <StrictMode>
      <PwaUpdate />
      <Offline />
      {!supabaseConfigured ? (
        <SetupNeeded />
      ) : (
        <AuthProvider>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Pantallas>
              <Routes>
                {/* Entrada principal: el alumno. */}
                <Route path="/" element={<StudentApp />}>
                  <Route index element={<StudentHome />} />
                  <Route path="entrenar" element={<Workout />} />
                  <Route path="historial" element={<History />} />
                  <Route path="rutinas" element={<MisRutinas />} />
                  <Route path="rutinas/:id" element={<RutinaPropia />} />
                  <Route path="ajustes" element={<Ajustes />} />
                  <Route path="asistente" element={<Asistente />} />
                  <Route path="progreso" element={<Navigate to="/historial" replace />} />
                </Route>
                <Route path="/alumno" element={<Navigate to="/" replace />} />
                <Route path="/alumno/entrenar" element={<Navigate to="/entrenar" replace />} />

                {/* Personal del gimnasio / administrador. */}
                <Route path="/acceso" element={<StaffLogin />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminHome />} />
                  <Route path="alumnos" element={<Alumnos />} />
                  <Route
                    path="alumnos/credenciales"
                    element={
                      <SoloAltas>
                        <Credenciales />
                      </SoloAltas>
                    }
                  />
                  <Route path="alumnos/:dni" element={<AlumnoDetalle />} />
                  <Route path="rutinas" element={<Rutinas />} />
                  <Route path="rutinas/plan" element={<PlanSemanal />} />
                  <Route path="rutinas/:id" element={<RutinaRuta />} />
                  <Route
                    path="ingresos"
                    element={
                      <AdminOnly>
                        <Ingresos />
                      </AdminOnly>
                    }
                  />
                  <Route
                    path="caja"
                    element={
                      <AdminOnly>
                        <CajaLayout />
                      </AdminOnly>
                    }
                  >
                    <Route index element={<Resumen />} />
                    <Route path="cobros" element={<CobrosCaja />} />
                    <Route path="pendientes" element={<Pendientes />} />
                    <Route path="gastos" element={<Gastos />} />
                    <Route path="cierres" element={<Cierres />} />
                  </Route>
                  <Route path="cobros" element={<Navigate to="/admin/caja/cobros" replace />} />
                  <Route
                    path="productos"
                    element={
                      <AdminOnly>
                        <Productos />
                      </AdminOnly>
                    }
                  />
                  <Route
                    path="estadisticas"
                    element={
                      <AdminOnly>
                        <Estadisticas />
                      </AdminOnly>
                    }
                  />
                  <Route
                    path="puerta"
                    element={
                      <AdminOnly>
                        <Puerta />
                      </AdminOnly>
                    }
                  />
                  <Route
                    path="configuracion"
                    element={
                      <AdminOnly>
                        <Configuracion />
                      </AdminOnly>
                    }
                  />
                  <Route
                    path="configuracion/:seccion"
                    element={
                      <AdminOnly>
                        <Configuracion />
                      </AdminOnly>
                    }
                  />
                  <Route
                    path="configuracion/inicio"
                    element={
                      <AdminOnly>
                        <PersonalizarInicio />
                      </AdminOnly>
                    }
                  />
                  <Route path="seguimiento" element={<Navigate to="/admin/alumnos" replace />} />
                  <Route path="*" element={<Navigate to="/admin" replace />} />
                </Route>
                <Route path="/puerta" element={<Door />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Pantallas>
          </BrowserRouter>
        </AuthProvider>
      )}
    </StrictMode>,
  );
});
