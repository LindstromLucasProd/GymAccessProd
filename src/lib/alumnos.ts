import { memberStatus } from '../data/store';
import type { Member } from '../data/types';
import { diffDays } from './dates';

/** Cuántos alumnos hay en cada estado de cuota (misma regla que la lista de Alumnos). */
export type ResumenAlumnos = {
  total: number;
  /** Cuota vigente (al día + por vencer). */
  activos: number;
  /** Cuota vigente que vence en los próximos días: también cuentan como activos. */
  porVencer: number;
  vencidos: number;
};

export function resumenAlumnos(members: Pick<Member, 'paidUntil'>[], today: string): ResumenAlumnos {
  const r: ResumenAlumnos = { total: members.length, activos: 0, porVencer: 0, vencidos: 0 };
  for (const m of members) {
    const { kind } = memberStatus(m, today);
    if (kind === 'over') r.vencidos++;
    else {
      r.activos++;
      if (kind === 'soon') r.porVencer++;
    }
  }
  return r;
}

/** Los alumnos dados de alta más recientemente (la base guarda solo el día: el empate se desempata por nombre). */
export function alumnosNuevos<T extends Pick<Member, 'joined' | 'name'>>(members: T[], limite: number): T[] {
  return [...members].sort((a, b) => b.joined.localeCompare(a.joined) || a.name.localeCompare(b.name, 'es')).slice(0, limite);
}

/** Altas de los últimos `dias` días (incluyendo hoy). */
export function altasRecientes(members: Pick<Member, 'joined'>[], today: string, dias: number): number {
  return members.filter((m) => diffDays(today, m.joined) < dias).length;
}

/** "hoy", "ayer", "hace 5 días", "hace 3 semanas", "hace 2 meses". */
export function haceCuanto(joined: string, today: string): string {
  const d = Math.max(0, diffDays(today, joined));
  if (d === 0) return 'hoy';
  if (d === 1) return 'ayer';
  if (d < 14) return `hace ${d} días`;
  if (d < 60) return `hace ${Math.floor(d / 7)} semanas`;
  return `hace ${Math.floor(d / 30)} meses`;
}
