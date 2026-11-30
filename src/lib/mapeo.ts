// Traducción entre la base de datos (nombres en español) y los tipos internos de la app.
import type { Role } from '../data/auth';
import type { EntryResult, Exercise, LoggedExercise, SetKind, SetTarget } from '../data/types';

// Roles
export const rolDesdeBase = (r: string | null | undefined): Role | null =>
  r === 'administrador' ? 'admin' : r === 'personal' ? 'coach' : null;

// Resultado de un ingreso por la puerta
const RESULTADO: Record<string, EntryResult> = { permitido: 'ok', rechazado: 'no', no_registrado: 'unk' };
export const resultadoDesdeBase = (r: string): EntryResult => RESULTADO[r] ?? 'unk';

// Ejercicios de una rutina
export type EjercicioBase = {
  id: string;
  nombre: string;
  series: number;
  reps: number;
  kg: number;
  /** Series divididas: lo que hay que hacer en cada una. */
  detalle?: { reps: number; kg: number; tipo?: string }[];
  /** Descanso en segundos. */
  descanso?: number;
  fotos?: { inicio?: string; final?: string };
  /** Enlazado con el siguiente en una superserie. */
  superserie?: boolean;
  /** Nota del profe para el alumno. */
  nota?: string;
};
const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
export const ejercicioDesdeBase = (e: EjercicioBase): Exercise => {
  const photos =
    e.fotos && (e.fotos.inicio || e.fotos.final)
      ? { ...(e.fotos.inicio ? { start: e.fotos.inicio } : {}), ...(e.fotos.final ? { end: e.fotos.final } : {}) }
      : undefined;
  // Solo se toma el detalle si es una lista válida: una rutina rara no puede romper la pantalla del alumno.
  const perSet: SetTarget[] | undefined =
    Array.isArray(e.detalle) && e.detalle.length
      ? e.detalle.slice(0, 20).map((d): SetTarget => {
          const tipo: SetKind | undefined = d?.tipo === 'warm' || d?.tipo === 'drop' ? d.tipo : undefined;
          return { reps: num(d?.reps, 0), kg: num(d?.kg, 0), ...(tipo ? { tipo } : {}) };
        })
      : undefined;
  const rest = typeof e.descanso === 'number' && e.descanso >= 0 ? Math.min(e.descanso, 3600) : undefined;
  return {
    id: e.id,
    name: e.nombre,
    sets: perSet ? perSet.length : e.series,
    reps: perSet ? perSet[0].reps : e.reps,
    kg: perSet ? perSet[0].kg : e.kg,
    ...(perSet ? { perSet } : {}),
    ...(rest !== undefined ? { rest } : {}),
    ...(photos ? { photos } : {}),
    ...(e.superserie === true ? { superset: true } : {}),
    ...(typeof e.nota === 'string' && e.nota.trim() ? { note: e.nota.slice(0, 400) } : {}),
  };
};
export const ejercicioHaciaBase = (e: Exercise): EjercicioBase => ({
  id: e.id,
  nombre: e.name,
  // Se guarda el resumen (cantidad y primera serie) además del detalle: las pantallas viejas siguen entendiendo la rutina.
  series: e.perSet ? e.perSet.length : e.sets,
  reps: e.perSet ? e.perSet[0].reps : e.reps,
  kg: e.perSet ? e.perSet[0].kg : e.kg,
  ...(e.perSet ? { detalle: e.perSet.map((d) => ({ reps: d.reps, kg: d.kg, ...(d.tipo ? { tipo: d.tipo } : {}) })) } : {}),
  ...(e.superset ? { superserie: true } : {}),
  ...(e.note?.trim() ? { nota: e.note.trim().slice(0, 400) } : {}),
  ...(e.rest !== undefined ? { descanso: e.rest } : {}),
  // Sin fotos no se guarda la clave: las rutinas de antes quedan igual.
  ...(e.photos && (e.photos.start || e.photos.end)
    ? { fotos: { ...(e.photos.start ? { inicio: e.photos.start } : {}), ...(e.photos.end ? { final: e.photos.end } : {}) } }
    : {}),
});

// Ejercicios registrados en un entrenamiento
export type EjercicioHechoBase = { nombre: string; series: [number, number][] };
const esSerie = (s: unknown): s is [number, number] => Array.isArray(s) && s.length === 2 && s.every((n) => Number.isFinite(n));
/** Tolerante: una fila mal formada en la base no puede romper el panel ni la app. Lo que no es un objeto se descarta. */
export const hechosDesdeBase = (lista: unknown): LoggedExercise[] =>
  (Array.isArray(lista) ? lista : []).flatMap((e: unknown) => {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return [];
    const { nombre, series } = e as Record<string, unknown>;
    return [{ name: typeof nombre === 'string' ? nombre : '', sets: Array.isArray(series) ? series.filter(esSerie) : [] }];
  });
// La base rechaza lo que no sea texto y pares de números: un dato raro se normaliza para que la sesión se pueda guardar.
export const hechoHaciaBase = (e: LoggedExercise): EjercicioHechoBase => ({
  nombre: String(e.name ?? ''),
  series: e.sets.map(([reps, kg]) => [num(reps, 0), num(kg, 0)]),
});
