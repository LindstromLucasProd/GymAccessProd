// Armado de ejercicios (series divididas, descanso): lo usan el editor del profesor y el del alumno.
import { DEFAULT_REST, uid, type Exercise, type SetTarget } from '../data/types';

/** La base no acepta entrenamientos de más de 30 ejercicios (alumno_guardar_entrenamiento). */
export const MAX_EXERCISES = 30;
export const MAX_SETS = 10;
export const MAX_REST = 600;
export const REST_STEP = 15;
/** Cada alumno puede guardar hasta 8 rutinas propias (lo controla también la base). */
export const MAX_OWN_ROUTINES = 8;

export const blankEx = (rest: number = DEFAULT_REST): Exercise => ({ id: uid(), name: '', sets: 3, reps: 10, kg: 0, rest });
/** Descanso para mostrar: "45s", "1:30" o "—" (sin descanso). */
export const fmtRest = (s: number) => (s === 0 ? '—' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
export const clampReps = (v: number) => Math.max(1, Math.min(100, v));
export const clampRest = (v: number) => Math.max(0, Math.min(MAX_REST, v));

/** Deja el ejercicio coherente: con series divididas, `sets`, `reps` y `kg` siguen a la lista (resumen para pantallas viejas). */
export const conSeries = (e: Exercise, perSet: SetTarget[]): Exercise => ({ ...e, perSet, sets: perSet.length, reps: perSet[0].reps, kg: perSet[0].kg });

/** Cantidad de series: con series divididas agrega una copia de la última o saca la última. */
export const cambiarSeries = (e: Exercise, n: number): Exercise => {
  const v = Math.max(1, Math.min(MAX_SETS, n));
  if (!e.perSet) return { ...e, sets: v };
  const per = e.perSet.slice(0, v);
  while (per.length < v) per.push({ ...per[per.length - 1] });
  return conSeries(e, per);
};
/** Cambia reps o kg de UNA serie (series divididas). */
export const cambiarSerie = (e: Exercise, k: number, patch: Partial<SetTarget>): Exercise =>
  e.perSet ? conSeries(e, e.perSet.map((t, m) => (m === k ? { ...t, ...patch } : t))) : e;
/** Divide las series: arranca con todas iguales a lo que había, y después se ajusta cada una. */
export const dividirSeries = (e: Exercise): Exercise => conSeries(e, Array.from({ length: e.sets }, () => ({ reps: e.reps, kg: e.kg })));
/** Vuelve a series iguales: se queda con la cantidad de series y con los valores de la primera. */
export const juntarSeries = (e: Exercise): Exercise => {
  if (!e.perSet) return e;
  const { perSet, ...resto } = e;
  return { ...resto, sets: perSet.length, reps: perSet[0].reps, kg: perSet[0].kg };
};
