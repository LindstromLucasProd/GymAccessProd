/** Carpetas de rutinas: filtrar, buscar y resumir una rutina para la lista. Todo puro (sin React ni base de datos). */
import type { Folder, Routine } from '../data/types';
import { ejercicioDe } from './biblioteca';
import { filasDe, minutosDia, resumenPlan } from './planRutina';

/** Las rutinas de una carpeta (`null` = las que están sueltas, sin carpeta). Una carpeta que ya no existe cuenta como «sin carpeta». */
export function rutinasDe(routines: Routine[], folders: Folder[], folderId: string | null): Routine[] {
  const hay = new Set(folders.map((f) => f.id));
  return routines.filter((r) => (r.folderId && hay.has(r.folderId) ? r.folderId : null) === folderId);
}

const norm = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Los músculos que más trabaja la rutina (hasta `max`), del que tiene más series al que tiene menos. */
export function musculosDe(r: Routine, max = 3): string[] {
  if (!r.plan) return [];
  const series = new Map<string, number>();
  for (const d of r.plan.dias)
    for (const f of filasDe(d)) {
      const m = ejercicioDe(f.ex)?.musculo;
      if (m) series.set(m, (series.get(m) ?? 0) + f.series);
    }
  return [...series.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([m]) => m);
}

/** Busca por nombre de la rutina, músculo o nombre de un ejercicio (sin importar mayúsculas ni tildes). */
export function buscarRutinas(routines: Routine[], q: string): Routine[] {
  const t = norm(q).trim();
  if (!t) return routines;
  return routines.filter((r) => norm([r.title, ...musculosDe(r, 20), ...r.exercises.map((e) => e.name)].join(' ')).includes(t));
}

export type ResumenRutina = { ejercicios: number; series: number; dias: number; minutos: number | null };
/** Cantidad de ejercicios, series y días; los minutos son los del primer día (solo si la rutina tiene plan). */
export function resumenRutina(r: Routine): ResumenRutina {
  if (r.plan) {
    const res = resumenPlan(r.plan);
    return { ejercicios: res.ejercicios, series: res.series, dias: res.dias, minutos: minutosDia(r.plan.dias[0]) };
  }
  return { ejercicios: r.exercises.length, series: r.exercises.reduce((s, e) => s + e.sets, 0), dias: 1, minutos: null };
}

/** Texto de vista previa de una carpeta: los nombres de sus primeras rutinas. */
export const vistaPreviaCarpeta = (rs: Routine[], max = 3) =>
  rs.length
    ? rs
        .slice(0, max)
        .map((r) => r.title)
        .join(' · ')
    : 'Vacía';

export const nombreCarpetaRepetido = (folders: Folder[], nombre: string) => {
  const n = norm(nombre).trim();
  return folders.some((f) => norm(f.name).trim() === n);
};
