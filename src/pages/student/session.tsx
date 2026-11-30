import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { avisarActividad } from '../../hooks/useActividad';
import { useAvisoDescanso, usePantallaEncendida } from '../../hooks/useAvisoDescanso';
import { studentLogWorkout, type StudentSettings } from '../../lib/api';
import { prepararAudio } from '../../lib/entreno/aviso';
import { empezar, reducir, type Accion, type WorkoutSession } from '../../lib/entreno/sesion';
import { leerSesion } from '../../lib/sesionAlumno';
import { uid, type Routine } from '../../data/types';

export type { WorkoutSession } from '../../lib/entreno/sesion';

type Ctx = {
  session: WorkoutSession | null;
  /** true mientras se está mandando el entrenamiento terminado a la base. */
  saving: boolean;
  /** Motivo del último intento fallido de guardado (null si no falló). */
  saveError: string | null;
  /** Aplica una acción del reducer a la sesión en curso. */
  dispatch: (a: Accion) => void;
  /** false si no arrancó porque hay un entrenamiento terminado que todavía no se guardó. */
  begin: (r: Routine) => boolean;
  discard: () => void;
  /** Reintenta guardar un entrenamiento terminado que falló. */
  retrySave: () => void;
};

const C = createContext<Ctx | null>(null);
export const useSession = () => useContext(C)!;

const keyFor = (dni: string) => `gymaccess.workout.${dni}`;

function load(dni: string): WorkoutSession | null {
  try {
    const raw = localStorage.getItem(keyFor(dni));
    const dato: unknown = raw ? JSON.parse(raw) : null;
    // Campo de una versión anterior (apagar el descanso): ya no existe, se descarta.
    if (dato && typeof dato === 'object') delete (dato as { noRest?: unknown }).noRest;
    const s = leerSesion(dato);
    if (!s) return null;
    // Sesiones guardadas por una versión anterior (sin id): se les asigna uno fijo ahora.
    if (s.finished && !s.finished.id) s.finished.id = uid();
    return s;
  } catch {
    return null;
  }
}

export function SessionProvider({
  dni,
  onSaved,
  settings,
  children,
}: {
  dni: string;
  onSaved: () => void;
  settings: StudentSettings;
  children: ReactNode;
}) {
  const [session, setSession] = useState<WorkoutSession | null>(() => load(dni));
  const ref = useRef(session);
  ref.current = session;
  // Ajustes del alumno: el descanso promedio y los avisos. Se leen por ref para que las acciones no cambien de identidad.
  const ajustesRef = useRef(settings);
  ajustesRef.current = settings;

  useEffect(() => {
    try {
      if (session) localStorage.setItem(keyFor(dni), JSON.stringify(session));
      else localStorage.removeItem(keyFor(dni));
    } catch {
      /* sin almacenamiento: el progreso vive mientras la pestaña esté abierta */
    }
  }, [session, dni]);

  /** Manda el entrenamiento a la base; si falla queda marcado para reintentar (no se pierde). Nunca dos envíos a la vez. */
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const inflight = useRef(false);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const save = useCallback((s: WorkoutSession) => {
    const f = s.finished!;
    if (inflight.current || f.saved) return;
    inflight.current = true;
    setSaving(true);
    setSaveError(null);
    studentLogWorkout({
      id: f.id,
      routineId: s.routineId,
      title: s.title,
      sets: f.sets,
      volume: f.volume,
      minutes: f.minutes,
      items: f.items,
      end: f.at,
    })
      .then(() => {
        setSession((cur) => (cur?.finished?.id === f.id ? { ...cur, finished: { ...cur.finished, saved: true } } : cur));
        onSavedRef.current();
        avisarActividad(); // ya no cuenta como entrenando
      })
      .catch((e: Error) => {
        // queda saved: false → la pantalla muestra el motivo y ofrece reintentar o descartar
        setSaveError(e.message);
      })
      .finally(() => {
        inflight.current = false;
        setSaving(false);
      });
  }, []);
  const retrySave = useCallback(() => {
    if (ref.current?.finished && !ref.current.finished.saved) save(ref.current);
  }, [save]);

  // Cada vez que aparece un resumen nuevo (o se carga uno que quedó sin guardar al cerrar la app) se intenta guardar.
  const finId = session?.finished?.id;
  useEffect(() => {
    retrySave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finId]);

  // Si el resumen no se pudo guardar (sin conexión), se reintenta cada vez que vuelve internet.
  useEffect(() => {
    window.addEventListener('online', retrySave);
    return () => window.removeEventListener('online', retrySave);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dispatch = useCallback((a: Accion) => {
    const s = ref.current;
    if (!s) return;
    // El sonido del fin de descanso necesita un gesto del usuario: se prepara al completar una serie.
    if (a.t === 'completar' && !s.finished && ajustesRef.current.sound) prepararAudio();
    const next = reducir(s, a, Date.now());
    if (next === s) return;
    ref.current = next;
    setSession(next);
  }, []);

  const begin = useCallback<Ctx['begin']>((r) => {
    const cur = ref.current;
    if (cur && !cur.finished) return true; // ya hay una en curso: se sigue esa
    if (cur?.finished && !cur.finished.saved) return false; // no se pisa un entrenamiento sin guardar
    const nueva = empezar(r, ajustesRef.current.rest, Date.now());
    if (!nueva) return false;
    ref.current = nueva;
    setSession(nueva);
    return true;
  }, []);

  const discard = useCallback(() => {
    ref.current = null;
    setSession(null);
    setSaveError(null);
  }, []);

  // Avisos y pantalla: viven en el provider, así funcionan aunque el alumno esté en otra pantalla de la app.
  const restEnd = session?.restEnd ?? 0;
  useAvisoDescanso(restEnd, { sonido: settings.sound, vibracion: settings.vibration });
  usePantallaEncendida(!!session && !session.finished && settings.screen);

  const value = useMemo(
    () => ({ session, saving, saveError, dispatch, begin, discard, retrySave }),
    [session, saving, saveError, dispatch, begin, discard, retrySave],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

export const clearSession = (dni: string) => {
  try {
    localStorage.removeItem(keyFor(dni));
  } catch {
    /* ignorar */
  }
};
