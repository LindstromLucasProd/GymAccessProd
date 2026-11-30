/**
 * Núcleo de la sesión de entrenamiento del alumno: estado y reglas, sin React ni almacenamiento.
 * `reducir` devuelve una sesión nueva y nunca muta la que recibe. El tiempo (`ahora`, en ms) siempre llega por
 * parámetro: este módulo no mira el reloj, así se puede probar con tiempos fijos.
 */
import { restOf, targetOf, uid, type Exercise, type LoggedExercise, type Routine } from '../../data/types';
import { volumenDe } from '../sesionAlumno';
import { rangoGrupo } from './grupos';

/** Entrenamiento en curso. Se guarda con marcas de tiempo, así el reloj es real aunque se salga de la pantalla. */
export type WorkoutSession = {
  routineId: string;
  title: string;
  /** Copia de la rutina al empezar (si el personal la edita a mitad de sesión, no se rompe). */
  exercises: Exercise[];
  ex: number;
  set: number;
  reps: number;
  kg: number;
  /** Series hechas, por ejercicio (mismo índice que `exercises`). */
  done: [number, number][][];
  /** Duración del descanso que se está usando (la define el profe en cada ejercicio). */
  restSec: number;
  /** Momento en que termina el descanso (0 = sin descanso). */
  restEnd: number;
  start: number;
  /** Resumen al terminar la rutina. `saved` = false si no se pudo guardar (sin conexión). */
  finished?: {
    /** Id del registro: si un reintento llega dos veces, la base lo guarda una sola vez. */
    id: string;
    at: number;
    sets: number;
    volume: number;
    minutes: number;
    saved: boolean;
    items: LoggedExercise[];
  };
  /** Versión del formato de la sesión. 2 = con `hechoEn`. Las sesiones viejas no lo traen. */
  v?: 2;
  /** Marca de tiempo (ms) de cada serie hecha, mismo índice que `done`. */
  hechoEn?: number[][];
};

/** Resumen de una sesión terminada. */
export type Terminada = NonNullable<WorkoutSession['finished']>;

/** Lo que el alumno puede hacer con la sesión. */
export type Accion =
  | { t: 'completar' }
  | { t: 'deshacer' }
  | { t: 'corregir'; ex: number; k: number; reps?: number; kg?: number }
  | { t: 'irA'; ex: number }
  | { t: 'ajustar'; reps?: number; kg?: number }
  | { t: 'descanso'; delta?: number; fijar?: number }
  | { t: 'saltarDescanso' }
  | { t: 'terminar' };

/** Límites de lo que el alumno puede escribir. */
const MAX_REPS = 999;
const MAX_KG = 2000;
/** Descanso máximo, en segundos. */
const MAX_DESCANSO = 600;

const entre = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const finito = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x);
const repsDe = (x: number | undefined) => (finito(x) ? entre(Math.round(x), 0, MAX_REPS) : undefined);
const kgDe = (x: number | undefined) => (finito(x) ? entre(x, 0, MAX_KG) : undefined);

/** ¿Le queda al ejercicio `j` alguna serie por hacer? */
const pendiente = (exs: Exercise[], done: [number, number][][], j: number) => done[j].length < exs[j].sets;

/**
 * Marcas de tiempo de cada serie hecha. Una sesión vieja (sin `hechoEn`) no las trae: se arman crecientes
 * en el orden de los ejercicios y de las series, así deshacer sigue funcionando.
 */
function marcasDe(s: WorkoutSession): number[][] {
  let n = 0;
  return s.done.map((d, i) =>
    d.map((_, k) => {
      n++;
      const real = s.hechoEn?.[i]?.[k];
      return typeof real === 'number' && Number.isFinite(real) ? real : s.start + n;
    }),
  );
}

/** Copia de la sesión con el formato al día y las marcas de tiempo escritas. */
const conMarcas = (s: WorkoutSession): WorkoutSession => ({ ...s, v: 2, hechoEn: marcasDe(s) });

/** Reps y kg con los que arranca el ejercicio `j`: el objetivo de la serie siguiente, o lo último hecho si no hay detalle por serie. */
function posicion(exs: Exercise[], done: [number, number][][], j: number): { set: number; reps: number; kg: number } {
  const e = exs[j];
  const set = done[j].length;
  if (!e.perSet && set > 0) {
    const [reps, kg] = done[j][set - 1];
    return { set, reps, kg };
  }
  const t = targetOf(e, set);
  return { set, reps: t.reps, kg: t.kg };
}

/** Adónde va la sesión después de una serie. `done` ya incluye esa serie. */
type Salto = { fin: true } | { fin: false; j: number; descansa: boolean; segundos: number };

function siguiente(exs: Exercise[], done: [number, number][][], ex: number): Salto {
  const [inicio, fin] = rangoGrupo(exs, ex);
  // El descanso lo define el profe en el último ejercicio del bloque (el del ejercicio solo, si va solo).
  const dur = restOf(exs[fin]);
  const conDescanso = dur > 0;
  const hacia = (j: number, descansa: boolean): Salto => ({ fin: false, j, descansa, segundos: descansa ? dur : 0 });
  // a) Dentro de la superserie, el siguiente del bloque: sin descanso.
  for (let j = ex + 1; j <= fin; j++) if (pendiente(exs, done, j)) return hacia(j, false);
  // b) Cerró la vuelta del bloque: vuelve al primero del bloque que tenga series, con descanso.
  for (let j = inicio; j <= fin; j++) if (pendiente(exs, done, j)) return hacia(j, conDescanso);
  // c) El bloque ya está completo: primero de toda la rutina que tenga series, con descanso.
  for (let j = 0; j < exs.length; j++) if (pendiente(exs, done, j)) return hacia(j, conDescanso);
  return { fin: true };
}

/** Resumen de la sesión al terminar. */
function cerrar(exs: Exercise[], done: [number, number][][], start: number, ahora: number): Terminada {
  const items: LoggedExercise[] = exs.map((e, i) => ({ name: e.name, sets: [...done[i]] })).filter((it) => it.sets.length > 0);
  const sets = items.reduce((t, it) => t + it.sets.length, 0);
  return {
    id: uid(),
    at: ahora,
    sets,
    volume: volumenDe(items),
    minutes: Math.max(1, Math.round((ahora - start) / 60000)),
    saved: false,
    items,
  };
}

/** Arranca una sesión con la rutina. null si la rutina no tiene ejercicios. */
export function empezar(r: Routine, descansoPorDefecto: number | null, ahora: number): WorkoutSession | null {
  if (!r.exercises.length) return null;
  // Los ejercicios sin descanso propio toman el descanso promedio del alumno (si lo tiene).
  const exs = r.exercises.map((e) => (e.rest === undefined && descansoPorDefecto !== null ? { ...e, rest: descansoPorDefecto } : { ...e }));
  const t = targetOf(exs[0], 0);
  return {
    routineId: r.id,
    title: r.title,
    exercises: exs,
    ex: 0,
    set: 0,
    reps: t.reps,
    kg: t.kg,
    done: exs.map(() => []),
    hechoEn: exs.map(() => []),
    restSec: restOf(exs[0]),
    restEnd: 0,
    start: ahora,
    v: 2,
  };
}

/** ¿Hay un descanso corriendo? (Una sesión terminada no descansa.) */
export function descansando(s: WorkoutSession, ahora: number): boolean {
  return !s.finished && s.restEnd > ahora;
}

/** Hecho: todas las series. Medias: alguna. Pendiente: ninguna. */
export function estadoEjercicio(s: WorkoutSession, j: number): 'hecho' | 'medias' | 'pendiente' {
  const n = s.done[j]?.length ?? 0;
  if (n === 0) return 'pendiente';
  return n >= s.exercises[j].sets ? 'hecho' : 'medias';
}

/**
 * Qué pasaría al completar la serie actual, sin cambiar nada (para el texto del botón).
 * Ignora el descanso vigente: no depende del reloj.
 * `completo`: el ejercicio actual ya no tiene series pendientes (se llegó desde la lista). Entonces completar no
 * hace nada y `ex` es el primer ejercicio con pendientes desde arriba, o `fin` si no queda ninguno.
 */
export function vistaPrevia(s: WorkoutSession): { fin: boolean; ex: number; descansa: boolean; segundos: number; completo: boolean } {
  if (s.finished) return { fin: true, ex: s.ex, descansa: false, segundos: 0, completo: false };
  if (!pendiente(s.exercises, s.done, s.ex)) {
    const j = s.exercises.findIndex((_, i) => pendiente(s.exercises, s.done, i));
    if (j < 0) return { fin: true, ex: s.ex, descansa: false, segundos: 0, completo: true };
    return { fin: false, ex: j, descansa: false, segundos: 0, completo: true };
  }
  const done = s.done.map((d, i) => (i === s.ex ? [...d, [s.reps, s.kg] as [number, number]] : d));
  const sig = siguiente(s.exercises, done, s.ex);
  if (sig.fin) return { fin: true, ex: s.ex, descansa: false, segundos: 0, completo: false };
  return { fin: false, ex: sig.j, descansa: sig.descansa, segundos: sig.segundos, completo: false };
}

function completar(s: WorkoutSession, ahora: number): WorkoutSession {
  if (descansando(s, ahora)) return s;
  // Sin reps no hay serie que guardar, y un ejercicio con todas sus series no admite más.
  if (s.reps < 1 || !pendiente(s.exercises, s.done, s.ex)) return s;
  const marcas = marcasDe(s);
  const done = s.done.map((d, i) => (i === s.ex ? [...d, [s.reps, s.kg] as [number, number]] : d));
  const hechoEn = marcas.map((m, i) => (i === s.ex ? [...m, ahora] : m));
  const sig = siguiente(s.exercises, done, s.ex);
  if (sig.fin) {
    return { ...s, v: 2, done, hechoEn, restEnd: 0, finished: cerrar(s.exercises, done, s.start, ahora) };
  }
  const p = posicion(s.exercises, done, sig.j);
  return {
    ...s,
    v: 2,
    done,
    hechoEn,
    ex: sig.j,
    set: p.set,
    reps: p.reps,
    kg: p.kg,
    restSec: sig.descansa ? sig.segundos : s.restSec,
    restEnd: sig.descansa ? ahora + sig.segundos * 1000 : 0,
  };
}

/** Saca la serie hecha más reciente (por marca de tiempo) y vuelve a ella. */
function deshacer(s: WorkoutSession): WorkoutSession {
  const marcas = marcasDe(s);
  let ex = -1;
  let k = -1;
  let t = -Infinity;
  // Con empate, gana la última en el orden de ejercicios y series.
  for (let i = 0; i < marcas.length; i++) {
    for (let j = 0; j < marcas[i].length; j++) {
      if (marcas[i][j] >= t) {
        ex = i;
        k = j;
        t = marcas[i][j];
      }
    }
  }
  if (ex < 0) return s;
  const [reps, kg] = s.done[ex][k];
  const done = s.done.map((d, i) => (i === ex ? d.filter((_, j) => j !== k) : d));
  const hechoEn = marcas.map((m, i) => (i === ex ? m.filter((_, j) => j !== k) : m));
  return { ...s, v: 2, done, hechoEn, ex, set: done[ex].length, reps, kg, restEnd: 0 };
}

/** Corrige reps y/o kg de una serie hecha. No mueve al alumno ni el descanso. */
function corregir(s: WorkoutSession, a: Extract<Accion, { t: 'corregir' }>): WorkoutSession {
  const actual = s.done[a.ex]?.[a.k];
  if (!actual) return s;
  const reps = repsDe(a.reps) ?? actual[0];
  const kg = kgDe(a.kg) ?? actual[1];
  const done = s.done.map((d, i) => (i === a.ex ? d.map((x, j) => (j === a.k ? ([reps, kg] as [number, number]) : x)) : d));
  return { ...conMarcas(s), done };
}

/** Va a un ejercicio. Si el bloque tiene series pendientes, va a la primera; no toca el descanso. */
function irA(s: WorkoutSession, ex: number): WorkoutSession {
  if (!Number.isInteger(ex) || ex < 0 || ex >= s.exercises.length) return s;
  const [inicio, fin] = rangoGrupo(s.exercises, ex);
  let destino = ex;
  if (!pendiente(s.exercises, s.done, ex)) {
    for (let j = inicio; j <= fin; j++) {
      if (pendiente(s.exercises, s.done, j)) {
        destino = j;
        break;
      }
    }
  }
  const p = posicion(s.exercises, s.done, destino);
  return { ...s, ex: destino, set: p.set, reps: p.reps, kg: p.kg };
}

/** Descanso: lo que queda se mueve con `delta` o se fija con `fijar` (segundos). Nunca baja de 0 ni pasa de 600. */
function descanso(s: WorkoutSession, a: Extract<Accion, { t: 'descanso' }>, ahora: number): WorkoutSession {
  if (!descansando(s, ahora)) return s;
  if (finito(a.fijar)) {
    const seg = entre(Math.round(a.fijar), 0, MAX_DESCANSO);
    return seg ? { ...s, restSec: seg, restEnd: ahora + seg * 1000 } : { ...s, restEnd: 0 };
  }
  if (finito(a.delta)) {
    const restante = entre(s.restEnd - ahora + a.delta * 1000, 0, MAX_DESCANSO * 1000);
    return {
      ...s,
      restEnd: restante ? ahora + restante : 0,
      restSec: Math.max(s.restSec, Math.ceil(restante / 1000)),
    };
  }
  return s;
}

/** Termina la rutina con lo hecho hasta ahora (hace falta al menos una serie). */
function terminar(s: WorkoutSession, ahora: number): WorkoutSession {
  if (!s.done.some((d) => d.length > 0)) return s;
  return { ...conMarcas(s), restEnd: 0, finished: cerrar(s.exercises, s.done, s.start, ahora) };
}

/** Aplica una acción a la sesión y devuelve la sesión nueva. Con la sesión terminada no hace nada. */
export function reducir(s: WorkoutSession, a: Accion, ahora: number): WorkoutSession {
  if (s.finished) return s;
  switch (a.t) {
    case 'completar':
      return completar(s, ahora);
    case 'deshacer':
      return deshacer(s);
    case 'corregir':
      return corregir(s, a);
    case 'irA':
      return irA(s, a.ex);
    case 'ajustar':
      return { ...s, reps: repsDe(a.reps) ?? s.reps, kg: kgDe(a.kg) ?? s.kg };
    case 'descanso':
      return descanso(s, a, ahora);
    case 'saltarDescanso':
      return { ...s, restEnd: 0 };
    case 'terminar':
      return terminar(s, ahora);
  }
}
