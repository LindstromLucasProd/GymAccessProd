import type { SetTarget } from '../../data/types';
import { fmtPeso, type Unit } from '../unidades';

/** Cronómetro en texto: «1:01», o «1:01:01» desde la hora. Negativo se muestra como 0:00. */
export const fmtClock = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

/** Reps y kilos de una serie, cortos: «8×42,5». Sin peso, solo las reps. */
export function repsKg(t: SetTarget, unit: Unit): string {
  return t.kg > 0 ? `${t.reps}×${fmtPeso(t.kg, unit)}` : `${t.reps}`;
}
