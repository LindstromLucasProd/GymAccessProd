/**
 * Asistente «Crear rutina» (una rutina = un solo día): cada ejercicio tiene su lista de series (calentamiento, normales y de
 * descarga, con sus repeticiones y kilos), se puede enlazar en superserie con el siguiente y lleva descanso y nota.
 * Todo puro (sin React ni base de datos) para poder probarlo.
 */
import { DEFAULT_REST, uid, type Exercise, type SetKind, type SetTarget } from '../data/types';
import { BIBLIOTECA } from './biblioteca';
import { MAX_EXERCISES, MAX_SETS, conSeries } from './ejercicios';
import { fmtPeso, type Unit } from './unidades';
import { etiquetas, normalizarGrupos } from './entreno/grupos';

export { MAX_EXERCISES, MAX_SETS };
export const MAX_REPS = 60;
export const MAX_NOTA = 400;
export const MAX_NOMBRE = 60;
/** Descansos que se ofrecen con un toque (segundos). */
export const DESCANSOS = [60, 90, 120] as const;

const POR_NOMBRE = new Map(BIBLIOTECA.map((e) => [e.nombre, e.musculo]));
/** Músculo de un ejercicio de la biblioteca (undefined si es un ejercicio propio). */
export const musculoDe = (nombre: string): string | undefined => POR_NOMBRE.get(nombre);
export const esCardio = (nombre: string) => musculoDe(nombre) === 'Cardio';
/** Músculos de la biblioteca, en el orden en que aparecen. */
export const MUSCULOS = [...new Set(BIBLIOTECA.map((e) => e.musculo))];

/** Un ejercicio nuevo: 3 series normales de 10 (el cardio, una sola serie de 10 minutos). */
export function ejercicioNuevo(nombre: string, descanso: number = DEFAULT_REST): Exercise {
  const series: SetTarget[] = Array.from({ length: esCardio(nombre) ? 1 : 3 }, () => ({ reps: 10, kg: 0 }));
  return conSeries({ id: uid(), name: nombre.trim().slice(0, MAX_NOMBRE), sets: series.length, reps: 10, kg: 0, rest: descanso }, series);
}

/** Las series de un ejercicio (si venía con series iguales se arma la lista, una por serie). */
export const seriesDe = (e: Exercise): SetTarget[] =>
  e.perSet ?? Array.from({ length: Math.max(1, e.sets) }, () => ({ reps: e.reps, kg: e.kg }));
/** true si todas las series piden lo mismo (aunque vengan en lista). */
export const seriesIguales = (e: Exercise): boolean =>
  seriesDe(e).every((s, _, [p]) => s.reps === p.reps && s.kg === p.kg && s.tipo === p.tipo);
/** Deja el ejercicio con su lista de series (y el resumen de `sets`, `reps` y `kg` al día). */
export const conLista = (e: Exercise): Exercise => conSeries(e, seriesDe(e));

const redondeo = (v: number) => Math.round(v / 2.5) * 2.5;
/**
 * Suma una serie: normal (copia de la última, al final), de calentamiento (la mitad del peso, al principio) o de descarga
 * (el 70 % del peso, al final). Con 10 series no suma más.
 */
export function agregarSerie(e: Exercise, tipo: 'normal' | SetKind): Exercise {
  const s = seriesDe(e);
  if (s.length >= MAX_SETS) return conSeries(e, s);
  const base = s[s.length - 1] ?? { reps: 10, kg: 0 };
  if (tipo === 'warm') return conSeries(e, [{ reps: 12, kg: redondeo(base.kg * 0.5), tipo: 'warm' }, ...s]);
  if (tipo === 'drop') return conSeries(e, [...s, { reps: Math.max(base.reps, 12), kg: redondeo(base.kg * 0.7), tipo: 'drop' }]);
  return conSeries(e, [...s, { reps: base.reps, kg: base.kg }]);
}

/** Cambia reps, kg o tipo de la serie `k`. `tipo: undefined` la deja como normal. */
export function cambiarSerie(e: Exercise, k: number, patch: Partial<SetTarget>): Exercise {
  return conSeries(
    e,
    seriesDe(e).map((s, i) => {
      if (i !== k) return s;
      const { tipo, ...resto } = { ...s, ...patch };
      return tipo ? { ...resto, tipo } : resto;
    }),
  );
}
/** El tipo que sigue al tocar el botón de la serie: normal → calentamiento → descarga → normal. */
export const siguienteTipo = (t: SetKind | undefined): SetKind | undefined =>
  t === undefined ? 'warm' : t === 'warm' ? 'drop' : undefined;

/** Saca la serie `k` (siempre queda al menos una). */
export function quitarSerie(e: Exercise, k: number): Exercise {
  const s = seriesDe(e);
  return s.length > 1
    ? conSeries(
        e,
        s.filter((_, i) => i !== k),
      )
    : conSeries(e, s);
}
export const clampReps = (v: number) => Math.max(1, Math.min(MAX_REPS, Math.round(v)));

/** El último ejercicio no tiene siguiente: no puede quedar enlazado en superserie. */
export const normalizarSuperseries = normalizarGrupos;

/** Mueve el ejercicio `i` a la posición `j` (intercambia con el vecino). */
export function mover(ex: Exercise[], i: number, j: number): Exercise[] {
  if (j < 0 || j >= ex.length || i === j) return ex;
  const l = ex.slice();
  [l[i], l[j]] = [l[j], l[i]];
  return normalizarSuperseries(l);
}

/** Etiqueta de cada ejercicio que forma parte de una superserie (A1, A2, B1…), por posición. */
export const etiquetasSuperserie = etiquetas;

/** Series de la rutina, sin contar el cardio. */
export const totalSeries = (ex: Exercise[]) => ex.reduce((a, e) => a + (esCardio(e.name) ? 0 : seriesDe(e).length), 0);
/** Minutos estimados: 40 s por serie más el descanso (30 s en las de calentamiento); el cardio dura lo que dicen sus minutos. */
export function minutosRutina(ex: Exercise[]): number {
  const seg = ex.reduce(
    (a, e) =>
      a + seriesDe(e).reduce((b, s) => b + (esCardio(e.name) ? s.reps * 60 : 40 + (s.tipo === 'warm' ? 30 : (e.rest ?? DEFAULT_REST))), 0),
    0,
  );
  return Math.round(seg / 60);
}

const TIPO_CORTO: Record<SetKind, string> = { warm: 'calent.', drop: 'descarga' };
/** Resumen de las series para la pantalla de revisión: «5 series: 15 × 20 kg (calent.) · 8 × 60 kg …». */
export function resumenSeries(e: Exercise, unit: Unit = 'kg'): string {
  const s = seriesDe(e);
  const cardio = esCardio(e.name);
  const txt = s.map((x) =>
    cardio ? `${x.reps} min` : `${x.reps}${x.kg ? ` × ${fmtPeso(x.kg, unit)} ${unit}` : ''}${x.tipo ? ` (${TIPO_CORTO[x.tipo]})` : ''}`,
  );
  return `${s.length} ${s.length === 1 ? 'serie' : 'series'}: ${txt.join(' · ')}`;
}

export type Chequeo = { ok: boolean; texto: string };
/** Lo que se muestra en «Revisar»: qué está listo y qué falta. */
export function chequeos(nombre: string, ex: Exercise[]): Chequeo[] {
  return [
    nombre.trim() ? { ok: true, texto: 'Tiene nombre' } : { ok: false, texto: 'Falta el nombre' },
    ex.length
      ? { ok: true, texto: `${ex.length} ${ex.length === 1 ? 'ejercicio' : 'ejercicios'}` }
      : { ok: false, texto: 'Todavía no tiene ejercicios' },
  ];
}

/** Lo que impide publicar (null si se puede). */
export function errorParaPublicar(nombre: string, ex: Exercise[]): string | null {
  if (!nombre.trim()) return 'Poné un nombre a la rutina';
  if (nombre.trim().length > 80) return 'El nombre puede tener hasta 80 letras';
  if (!ex.length) return 'Agregá al menos un ejercicio';
  if (ex.some((e) => !e.name.trim())) return 'Hay un ejercicio sin nombre';
  if (ex.length > MAX_EXERCISES) return `Una rutina puede tener hasta ${MAX_EXERCISES} ejercicios`;
  return null;
}
