import type { Status } from '../data/store';
import { PLAN_LIST, type Member } from '../data/types';

/** Un alumno con el estado de su cuota ya calculado. */
export type FilaAlumno = { m: Member; s: Status };

const porNombre = (a: FilaAlumno, b: FilaAlumno) => a.m.name.localeCompare(b.m.name, 'es');

/** Posición de cada categoría en el orden por estado: al día, por vencer y vencidos. */
const CATEGORIA: Record<Status['kind'], number> = { ok: 0, soon: 1, over: 2 };

export type OrdenId = 'categoria' | 'vence' | 'vence-desc' | 'nombre' | 'nombre-desc' | 'nuevos' | 'antiguos' | 'plan' | 'dni';

/** El orden con el que se abre la lista (y el de las búsquedas): por estado y, dentro de cada uno, por apellido. Los demás se eligen desde el menú. */
export const ORDEN_INICIAL: OrdenId = 'categoria';

/** Las formas de ordenar la lista. Los ids son los que van en la dirección (`?o=`), así que no se cambian. */
export const ORDENES: Record<OrdenId, { label: string; sub?: string; cmp: (a: FilaAlumno, b: FilaAlumno) => number }> = {
  categoria: {
    label: 'Estado y apellido',
    sub: 'Al día, por vencer y vencidos',
    cmp: (a, b) => CATEGORIA[a.s.kind] - CATEGORIA[b.s.kind] || porNombre(a, b),
  },
  vence: { label: 'Vence primero', cmp: (a, b) => a.m.paidUntil.localeCompare(b.m.paidUntil) || porNombre(a, b) },
  'vence-desc': { label: 'Vence más tarde', cmp: (a, b) => b.m.paidUntil.localeCompare(a.m.paidUntil) || porNombre(a, b) },
  nombre: { label: 'Apellido A→Z', cmp: porNombre },
  'nombre-desc': { label: 'Apellido Z→A', cmp: (a, b) => porNombre(b, a) },
  nuevos: { label: 'Más nuevos', cmp: (a, b) => b.m.joined.localeCompare(a.m.joined) || porNombre(a, b) },
  antiguos: { label: 'Más antiguos', cmp: (a, b) => a.m.joined.localeCompare(b.m.joined) || porNombre(a, b) },
  plan: {
    label: 'Plan',
    cmp: (a, b) => PLAN_LIST.findIndex((p) => p.id === b.m.plan) - PLAN_LIST.findIndex((p) => p.id === a.m.plan) || porNombre(a, b),
  },
  dni: { label: 'DNI', cmp: (a, b) => a.m.dni.localeCompare(b.m.dni) },
};

export const esOrden = (x: string | null): x is OrdenId => x !== null && x in ORDENES;
