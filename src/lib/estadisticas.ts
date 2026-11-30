/**
 * Cuentas de la pantalla Estadísticas: visitas por día, comparación con el período anterior, hora pico por día de la semana,
 * cuántas veces viene cada persona por semana y quiénes dejaron de venir. Todo puro (sin React ni base de datos).
 * Una «visita» es una PERSONA distinta en un día (no cada pasada por la puerta); solo cuentan los ingresos que entraron.
 */
import type { Entry, Member } from '../data/types';
import { addDays, dayKey, diaSemana, horaDe, startOfDayMs } from './dates';

/** Los `n` días que terminan en `hasta` (inclusive), del más viejo al más nuevo. */
export const ultimosDias = (hasta: string, n: number): string[] => Array.from({ length: n }, (_, i) => addDays(hasta, -(n - 1 - i)));

/** Personas distintas que entraron cada día de `dias`. */
export function visitasPorDia(entries: Entry[], dias: string[]): number[] {
  const por = new Map<string, Set<string>>();
  for (const e of entries) {
    if (e.result !== 'ok') continue;
    const k = dayKey(e.at);
    if (!por.has(k)) por.set(k, new Set());
    por.get(k)!.add(e.dni);
  }
  return dias.map((k) => por.get(k)?.size ?? 0);
}

/** Promedio de visitas por día. Hoy (día incompleto) no cuenta, salvo que sea el único día. */
export function promedioVisitas(porDia: number[], dias: string[], today: string): number {
  const idx = dias.map((_, i) => i).filter((i) => dias[i] !== today || dias.length === 1);
  return idx.length ? idx.reduce((s, i) => s + porDia[i], 0) / idx.length : 0;
}

/** Cuánto cambió `actual` respecto de `anterior`, en %. null si no hay con qué comparar. */
export const cambioPorcentual = (actual: number, anterior: number): number | null =>
  anterior > 0 ? Math.round(((actual - anterior) / anterior) * 100) : null;

/** Personas distintas que entraron en `dias`. */
export function personasDistintas(entries: Entry[], dias: string[]): number {
  const desde = startOfDayMs(dias[0]);
  const hasta = startOfDayMs(addDays(dias[dias.length - 1], 1));
  return new Set(entries.filter((e) => e.result === 'ok' && e.at >= desde && e.at < hasta).map((e) => e.dni)).size;
}

/** Día de la semana (0 = domingo) con más visitas en promedio, y ese promedio. null si no hubo visitas. */
export function diaMasConcurrido(porDia: number[], dias: string[], today: string): { dia: number; promedio: number } | null {
  const suma = new Array<number>(7).fill(0);
  const cuenta = new Array<number>(7).fill(0);
  dias.forEach((k, i) => {
    if (k === today && dias.length > 1) return;
    const wd = diaSemana(k);
    suma[wd] += porDia[i];
    cuenta[wd]++;
  });
  let mejor: { dia: number; promedio: number } | null = null;
  for (let wd = 0; wd < 7; wd++) {
    const p = cuenta[wd] ? suma[wd] / cuenta[wd] : 0;
    if (p > 0 && (!mejor || p > mejor.promedio)) mejor = { dia: wd, promedio: p };
  }
  return mejor;
}

/**
 * Personas por hora, en promedio, de los días de `dias` que caen en `diaSemanaElegido` (0 = domingo; null = todos).
 * Una persona cuenta una vez por (día, hora). Hoy no entra (día incompleto).
 */
export function promedioPorHora(
  entries: Entry[],
  dias: string[],
  today: string,
  horas: number[],
  diaSemanaElegido: number | null,
): number[] {
  const validos = new Set(dias.filter((k) => k !== today && (diaSemanaElegido === null || diaSemana(k) === diaSemanaElegido)));
  if (!validos.size) return horas.map(() => 0);
  const vistos = new Set<string>();
  const suma = new Map<number, number>();
  for (const e of entries) {
    if (e.result !== 'ok') continue;
    const k = dayKey(e.at);
    if (!validos.has(k)) continue;
    const h = horaDe(e.at);
    const clave = `${k}|${h}|${e.dni}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    suma.set(h, (suma.get(h) ?? 0) + 1);
  }
  return horas.map((h) => (suma.get(h) ?? 0) / validos.size);
}

export type TramoFrecuencia = { id: 'cinco' | 'tres' | 'uno' | 'menos'; etiqueta: string; personas: number };
/**
 * Cuántas veces viene por semana cada persona que vino en `dias` (días distintos con ingreso ÷ semanas del período):
 * 5 o más, 3 o 4, 1 o 2 y menos de 1.
 */
export function frecuenciaSemanal(entries: Entry[], dias: string[]): TramoFrecuencia[] {
  const set = new Set(dias);
  const diasPorPersona = new Map<string, Set<string>>();
  for (const e of entries) {
    if (e.result !== 'ok') continue;
    const k = dayKey(e.at);
    if (!set.has(k)) continue;
    if (!diasPorPersona.has(e.dni)) diasPorPersona.set(e.dni, new Set());
    diasPorPersona.get(e.dni)!.add(k);
  }
  const semanas = dias.length / 7;
  const t = { cinco: 0, tres: 0, uno: 0, menos: 0 };
  for (const d of diasPorPersona.values()) {
    const porSemana = d.size / semanas;
    if (porSemana >= 5) t.cinco++;
    else if (porSemana >= 3) t.tres++;
    else if (porSemana >= 1) t.uno++;
    else t.menos++;
  }
  return [
    { id: 'cinco', etiqueta: '5 o más', personas: t.cinco },
    { id: 'tres', etiqueta: '3 o 4', personas: t.tres },
    { id: 'uno', etiqueta: '1 o 2', personas: t.uno },
    { id: 'menos', etiqueta: 'Menos de 1', personas: t.menos },
  ];
}

/**
 * Alumnos con la cuota vigente (`vigente`: al día o por vencer) que no entraron en los últimos `dias` días.
 * Solo se guardan 31 días de ingresos, así que `dias` no puede pasar de ahí.
 */
export function sinVenir(members: Member[], entries: Entry[], today: string, vigente: (m: Member) => boolean, dias = 14): Member[] {
  const desde = startOfDayMs(addDays(today, -(dias - 1)));
  const vinieron = new Set(entries.filter((e) => e.result === 'ok' && e.at >= desde).map((e) => e.dni));
  return members.filter((m) => vigente(m) && !vinieron.has(m.dni));
}

/** Eje de horas que cubre los ingresos (de 8 a 23 h como mínimo, más si hay ingresos fuera de ese horario). */
export function ejeHoras(entries: Entry[], desde = 8, hasta = 22): number[] {
  let lo = desde;
  let hi = hasta;
  for (const e of entries) {
    if (e.result !== 'ok') continue;
    const h = horaDe(e.at);
    if (h < lo) lo = h;
    if (h > hi) hi = h;
  }
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}
