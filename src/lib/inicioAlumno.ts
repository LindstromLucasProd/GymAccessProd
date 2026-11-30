// Cuentas de la pantalla Inicio del alumno (puras, para poder probarlas).
import { addDays, dayKey, startOfDayMs } from './dates';

/** La sesión en curso solo cuenta para la tarjeta de la rutina con la que se empezó. */
export function sesionDeRutina<T extends { routineId: string; finished?: unknown }>(session: T | null, routineId: string): T | null {
  return session && !session.finished && session.routineId === routineId ? session : null;
}

/** El último entrenamiento de hoy hecho con esa rutina (o null). */
export function ultimoDeHoy<T extends { routineId: string | null; at: number }>(workouts: T[], routineId: string, today: string): T | null {
  return workouts.filter((w) => w.routineId === routineId && dayKey(w.at) === today).sort((a, b) => b.at - a.at)[0] ?? null;
}

/** Entrenamientos de los últimos 30 días de calendario, incluido hoy (la misma cuenta que Historial). */
export function entrenamientosUltimoMes(workouts: { at: number }[], today: string): number {
  const desde = startOfDayMs(addDays(today, -29));
  return workouts.filter((w) => w.at >= desde).length;
}
