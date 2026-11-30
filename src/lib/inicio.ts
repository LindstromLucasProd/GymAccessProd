import { memberStatus } from '../data/store';
import type { Entry, Member, MethodId, Payment, PlanId } from '../data/types';
import { addDays, dayKey, diaSemana } from './dates';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const;
/** Nombre del día de la semana de una fecha 'YYYY-MM-DD' ("viernes"). */
export const nombreDia = (key: string) => DIAS[diaSemana(key)];

/** Personas distintas que entraron (ingreso permitido) en un día. */
export function personasDelDia(entries: Entry[], day: string): number {
  return new Set(entries.filter((e) => e.result === 'ok' && dayKey(e.at) === day).map((e) => e.dni)).size;
}

/** Personas distintas a las que se les rechazó el ingreso en un día (cuota vencida o DNI no registrado). */
export function rechazadosDelDia(entries: Entry[], day: string): number {
  return new Set(entries.filter((e) => e.result !== 'ok' && dayKey(e.at) === day).map((e) => e.dni)).size;
}

export const pagosDelDia = (payments: Payment[], day: string) => payments.filter((p) => dayKey(p.at) === day);
export const sumar = (payments: Payment[]) => payments.reduce((s, p) => s + p.amount, 0);

/** Lo cobrado en el mes de `today` (hasta hoy). */
export function recaudadoDelMes(payments: Payment[], today: string): number {
  const mes = today.slice(0, 7);
  return sumar(payments.filter((p) => dayKey(p.at).slice(0, 7) === mes));
}

export type PorMedio = { method: MethodId; amount: number; count: number; pct: number };

/** Lo cobrado por cada medio. `pct` es la barra: 100 para el medio con más plata, el resto proporcional. */
export function porMedio(payments: Payment[], medios: readonly MethodId[]): PorMedio[] {
  const filas = medios.map((method) => {
    const ps = payments.filter((p) => p.method === method);
    return { method, amount: sumar(ps), count: ps.length };
  });
  const max = Math.max(0, ...filas.map((f) => f.amount));
  return filas.map((f) => ({ ...f, pct: max > 0 ? Math.round((f.amount / max) * 100) : 0 }));
}

/** Plata que falta cobrar: el precio del plan de cada alumno con la cuota vencida. */
export function aCobrar(members: Pick<Member, 'paidUntil' | 'plan'>[], today: string, precios: Record<PlanId, number> | null): number {
  if (!precios) return 0;
  return members.reduce((s, m) => s + (memberStatus(m, today).kind === 'over' ? (precios[m.plan] ?? 0) : 0), 0);
}

export type EstadoIngreso = 'ok' | 'warn' | 'no';

/** Cómo se muestra un ingreso en la puerta: nombre, estado y el texto de la etiqueta. */
export function estadoIngreso(
  e: Pick<Entry, 'result'>,
  m: Pick<Member, 'paidUntil'> | undefined,
  today: string,
): { estado: EstadoIngreso; label: string } {
  if (e.result === 'unk') return { estado: 'no', label: 'DNI no registrado' };
  if (e.result === 'no') return { estado: 'no', label: 'Cuota vencida' };
  if (m) {
    const s = memberStatus(m, today);
    if (s.kind === 'soon')
      return { estado: 'warn', label: s.days === 0 ? 'Vence hoy' : s.days === 1 ? 'Vence mañana' : `Vence en ${s.days} días` };
  }
  return { estado: 'ok', label: 'OK' };
}

/** Los alumnos que vencen hoy o a los que les venció ayer (para cobrarles). */
export function paraCobrar<T extends Pick<Member, 'paidUntil' | 'name'>>(
  members: T[],
  today: string,
): { m: T; dias: number; vencida: boolean }[] {
  return members
    .map((m) => ({ m, s: memberStatus(m, today) }))
    .filter(({ s }) => (s.kind === 'soon' && s.days === 0) || (s.kind === 'over' && s.days === 1))
    .map(({ m, s }) => ({ m, dias: s.days, vencida: s.kind === 'over' }))
    .sort((a, b) => Number(a.vencida) - Number(b.vencida) || a.m.name.localeCompare(b.m.name, 'es'));
}

/** Misma fecha de la semana pasada. */
export const haceUnaSemana = (today: string) => addDays(today, -7);
