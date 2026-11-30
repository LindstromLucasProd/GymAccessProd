/** Entrenamiento guardado en el teléfono: cuentas y validación (puro, para poder probarlo). */
import type { LoggedExercise } from '../data/types';
import type { WorkoutSession } from './entreno/sesion';

/** Kilos levantados en total. Una serie sin reps o sin peso (rutina incompleta) suma 0, nunca NaN. */
export const volumenDe = (items: LoggedExercise[]): number =>
  items.reduce((t, it) => t + it.sets.reduce((u, [r, k]) => u + (r || 0) * (k || 0), 0), 0);

const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const numeros = (o: Record<string, unknown>, claves: string[]) => claves.every((k) => Number.isFinite(o[k]));

/** Lo mínimo que la app necesita para mostrar y guardar una sesión sin romperse. */
function sesionValida(x: unknown): x is WorkoutSession {
  if (!objeto(x) || typeof x.routineId !== 'string' || typeof x.title !== 'string') return false;
  const { exercises, done, finished: f, ex } = x;
  if (
    !Array.isArray(exercises) ||
    !exercises.every(objeto) ||
    !Array.isArray(done) ||
    !done.every(Array.isArray) ||
    done.length !== exercises.length
  )
    return false;
  if (!numeros(x, ['ex', 'set', 'restSec', 'restEnd', 'start']) || !exercises[ex as number]) return false;
  // `reps` y `kg` no se exigen: una rutina incompleta los deja vacíos y la sesión igual se puede usar.
  // Tampoco los totales del final: se recalculan, así un entrenamiento sin enviar no se pierde por ellos.
  return f === undefined || (objeto(f) && numeros(f, ['at']) && typeof f.saved === 'boolean' && Array.isArray(f.items));
}

/** La sesión leída del teléfono, con los totales que falten recalculados; null si no se puede usar. */
export function leerSesion(x: unknown): WorkoutSession | null {
  if (!sesionValida(x)) return null;
  const f = x.finished;
  if (!f) return x;
  const items = f.items.filter((it) => Array.isArray(it?.sets));
  return {
    ...x,
    finished: {
      ...f,
      items,
      sets: Number.isFinite(f.sets) ? f.sets : items.reduce((t, it) => t + it.sets.length, 0),
      volume: Number.isFinite(f.volume) ? f.volume : volumenDe(items),
      minutes: Number.isFinite(f.minutes) ? f.minutes : Math.max(1, Math.round((f.at - x.start) / 60000)),
    },
  };
}
