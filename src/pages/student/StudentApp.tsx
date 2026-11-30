import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { IconPlay, IconTimer } from '../../components/Icons';
import { studentGet, studentLogout, studentToken, type StudentData } from '../../lib/api';
import { useNow } from '../../hooks/useNow';
import { borrarCopia, guardarCopia, leerCopia } from '../../lib/cacheAlumno';
import { useZonaGimnasio } from '../../lib/zonaGimnasio';
import { fmtClock } from '../../lib/entreno/formato';
import { SessionProvider, clearSession, useSession } from './session';
import StudentLogin from './StudentLogin';
import './student.css';
import './propias.css';

type Student = {
  member: StudentData;
  /** true si el último pedido falló: lo que se ve puede estar viejo. */
  stale: boolean;
  refresh: () => Promise<void>;
  /** `conservar`: no borra el entrenamiento guardado en el teléfono (el que falta enviar). */
  logout: (opciones?: { conservar?: boolean }) => void;
};
const Ctx = createContext<Student | null>(null);
export const useStudent = () => useContext(Ctx)!;

/**
 * App del alumno: pide DNI + PIN una vez y guarda en el teléfono un token de sesión (no el DNI).
 * Solo ve sus propios datos. Si la sesión vence o activa la cuenta en otro teléfono con un código nuevo, vuelve al ingreso.
 */
export default function StudentApp() {
  // Al cambiar la zona del gimnasio se vuelven a montar solo las pantallas; la sesión del alumno queda.
  const zona = useZonaGimnasio();
  const [logged, setLogged] = useState<boolean>(() => Boolean(studentToken()));
  const [member, setMember] = useState<StudentData | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>(logged ? 'loading' : 'idle');

  /** Datos recién pedidos por el ingreso: no hace falta pedirlos otra vez. */
  const recien = useRef(false);

  const load = useCallback(async () => {
    const token = studentToken();
    try {
      const data = await studentGet();
      if (!data) {
        borrarCopia();
        // Sesión vencida, cerrada o alumno dado de baja: vuelve al ingreso.
        setLogged(false);
        setMember(null);
        setState('idle');
        return;
      }
      // Cerró sesión mientras llegaba la respuesta: no se guarda ni se muestra.
      if (!token || studentToken() !== token) return;
      guardarCopia(token, data);
      setMember(data);
      setState('idle');
    } catch {
      if (!token || studentToken() !== token) return;
      // Sin conexión: se usa la copia del teléfono para poder seguir el entrenamiento.
      setMember((actual) => actual ?? leerCopia(token));
      setState('error');
    }
  }, []);

  useEffect(() => {
    if (!logged) return;
    if (recien.current) recien.current = false;
    else load();
    // Al volver a la app se actualiza (por ejemplo, si el profe cambió la rutina).
    // En el celular (y como app instalada) "focus" no siempre llega: se usa también visibilitychange.
    const onBack = () => document.visibilityState === 'visible' && load();
    window.addEventListener('focus', onBack);
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('online', onBack);
    // Y cada 2 minutos mientras está abierta (en una PC la pestaña puede quedar abierta todo el día).
    const id = setInterval(onBack, 120_000);
    return () => {
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('online', onBack);
      clearInterval(id);
    };
  }, [logged, load]);

  const login = (data: StudentData) => {
    const token = studentToken();
    if (token) guardarCopia(token, data);
    recien.current = true;
    setState('idle');
    setMember(data);
    setLogged(true);
  };
  const logout: Student['logout'] = (opciones) => {
    if (member) {
      if (!opciones?.conservar) clearSession(member.dni);
      try {
        sessionStorage.removeItem(`gymaccess.asistente.${member.dni}`);
      } catch {
        /* ignorar */
      }
    }
    borrarCopia();
    studentLogout();
    setLogged(false);
    setMember(null);
  };

  if (!logged) return <StudentLogin onLogin={login} />;
  if (!member) {
    return (
      <main className="st st-wait">
        {state === 'error' ? (
          <>
            <span>No hay conexión</span>
            <button className="wk-cta" onClick={() => load()}>
              Reintentar
            </button>
          </>
        ) : (
          <span>Cargando…</span>
        )}
      </main>
    );
  }
  return (
    <Ctx.Provider value={{ member, stale: state === 'error', refresh: () => load(), logout }}>
      <SessionProvider key={member.dni} dni={member.dni} onSaved={() => load()} settings={member.settings}>
        {/* La barra va adentro: hay estilos que miran si es hermana de la pantalla. */}
        <main>
          <Outlet key={zona} />
          <WorkoutBar />
        </main>
      </SessionProvider>
    </Ctx.Provider>
  );
}

/** Indicador chico y fijo: hay una rutina en curso → volver de un toque. */
function WorkoutBar() {
  const { session } = useSession();
  const { pathname } = useLocation();
  const now = useNow(250).getTime();
  if (!session || session.finished || pathname === '/entrenar') return null;
  const ex = session.exercises[session.ex];
  const resting = session.restEnd > now;
  return (
    <>
      <div className="wk-bar-space" aria-hidden="true" />
      <Link
        to="/entrenar"
        className="wk-bar"
        aria-label={`Volver al entrenamiento en curso. Tiempo ${fmtClock(now - session.start)}. ${
          resting ? `Descanso ${fmtClock(session.restEnd - now)}` : `${ex.name}, serie ${session.set + 1} de ${ex.sets}`
        }`}
      >
        <span className="wk-bar-play">
          <IconPlay size={20} sw={2.6} />
        </span>
        <span className="num wk-bar-time">{fmtClock(now - session.start)}</span>
        <span className="wk-bar-info">
          {resting ? (
            <>
              <IconTimer size={16} sw={2.6} />
              <span>
                Descanso <b className="num">{fmtClock(session.restEnd - now)}</b>
              </span>
            </>
          ) : (
            <span className="ellipsis">
              {ex.name} · {session.set + 1}/{ex.sets}
            </span>
          )}
        </span>
      </Link>
    </>
  );
}
