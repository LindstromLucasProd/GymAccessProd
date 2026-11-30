import { addDays, dayKey, horaDe } from './dates';

/** Horario en que se muestra la asistencia (hora del gimnasio): de las 8 a las 23 h. Fuera de él, «fuera de horario». */
export const HORA_APERTURA = 8;
export const HORA_CIERRE = 23;
/** Las horas del eje de Asistencia en el Inicio: fijas, de la apertura al cierre (un ingreso fuera de horario no estira el eje). */
export const HORAS_DE_ATENCION: number[] = Array.from({ length: HORA_CIERRE - HORA_APERTURA + 1 }, (_, i) => HORA_APERTURA + i);
export const fueraDeHorario = (hora: number) => hora < HORA_APERTURA || hora > HORA_CIERRE;

/**
 * Cuántos instantes caen en cada hora de `horas` (hora del gimnasio, 0–23).
 * Una sola pasada: `horaDe` se llama una vez por instante y se acumula en 24 buckets.
 */
export function ingresosPorHora(ats: number[], horas: number[]): number[] {
  const buckets = new Array<number>(24).fill(0);
  for (const at of ats) {
    const h = horaDe(at);
    if (h >= 0 && h < 24) buckets[h]++;
  }
  return horas.map((h) => buckets[h] ?? 0);
}

/**
 * Rango contiguo de horas [desde..hasta] que cubre todos los instantes (hora del gimnasio).
 * Si algún instante cae antes de `desde` o después de `hasta`, el rango se extiende hasta incluirlo.
 */
export function rangoHoras(ats: number[], desde = 7, hasta = 22): number[] {
  let lo = desde;
  let hi = hasta;
  for (const at of ats) {
    const h = horaDe(at);
    if (h < lo) lo = h;
    if (h > hi) hi = h;
  }
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/**
 * Cuántos ingresos suele haber en cada hora de `horas`, según el MISMO día de la semana de las últimas `semanas` semanas
 * (ej.: hoy es viernes → promedio de los 4 viernes anteriores). Solo cuentan los días que tuvieron ingresos.
 * Devuelve null si no hay ningún dato para estimar.
 */
export function promedioPorHora(ats: number[], hoy: string, horas: number[], semanas = 4): number[] | null {
  const porDia = new Map<string, number[]>();
  for (let k = 1; k <= semanas; k++) porDia.set(addDays(hoy, -7 * k), []);
  for (const at of ats) porDia.get(dayKey(at))?.push(at);
  const conDatos = [...porDia.values()].filter((v) => v.length > 0);
  if (!conDatos.length) return null;
  const sumas = new Array<number>(horas.length).fill(0);
  for (const v of conDatos) ingresosPorHora(v, horas).forEach((n, i) => (sumas[i] += n));
  return sumas.map((s) => Math.round(s / conDatos.length));
}

/** La hora con más ingresos (la primera si hay empate). null si no hay ninguno. */
export function horaPico(valores: number[], horas: number[]): number | null {
  let mejor = -1;
  let hora: number | null = null;
  valores.forEach((v, i) => {
    if (v > mejor && v > 0) {
      mejor = v;
      hora = horas[i];
    }
  });
  return hora;
}
