import { toUnit, type Unit } from './unidades';

export const fmtDni = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const fmtMoney = (n: number) => '$' + Math.round(n).toLocaleString('es-AR');
export const fmtKg = (n: number) => String(n).replace('.', ',');
export const fmtInt = (n: number) => Math.round(n).toLocaleString('es-AR');
/** es-AR con un decimal como máximo: 5151.82 → "5.151,8". */
export const fmtDecimal = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 });
/** Volumen levantado (guardado en kg) en la unidad del alumno, sin la unidad. */
export const fmtVolumen = (kg: number, u: Unit) => fmtDecimal(toUnit(kg, u));
export const firstName = (name: string) => name.split(' ')[0];
export const initials = (name: string) =>
  name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

/** Para buscar sin importar tildes ni mayúsculas. */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
