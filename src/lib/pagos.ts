import type { MethodId, Payment, PlanId } from '../data/types';

/** Una operación de cobro: un pago simple, o un pago mixto (dos medios) que cuenta como UN cobro. */
export type Operation = {
  id: string;
  /** null = venta sin alumno. */
  dni: string | null;
  /** null = cobro solo de productos. */
  plan: PlanId | null;
  at: number;
  /** Lo que pagó en total. */
  total: number;
  /** Cómo lo pagó: un medio, o dos si es mixto (el de mayor monto primero). */
  parts: { method: MethodId; amount: number }[];
};

/** Cómo se nombra un cobro sin DNI. Una cuota siempre es de alguien: si no lo tiene, es de un alumno que se borró. */
export const sinDni = (esCuota: boolean) => (esCuota ? 'Alumno borrado' : 'Venta sin alumno');

/** Junta las filas de pago en operaciones (las dos filas de un pago mixto son una sola). Respeta el orden de entrada. */
export function operaciones(payments: Payment[]): Operation[] {
  const out: Operation[] = [];
  const byGroup = new Map<string, Operation>();
  for (const p of payments) {
    const part = { method: p.method, amount: p.amount };
    const g = p.group ? byGroup.get(p.group) : undefined;
    if (g) {
      const mismo = g.parts.find((x) => x.method === p.method);
      if (mismo) mismo.amount += p.amount;
      else g.parts.push(part);
      g.parts.sort((a, b) => b.amount - a.amount || a.method.localeCompare(b.method));
      g.total += p.amount;
      continue;
    }
    const op: Operation = { id: p.group ?? p.id, dni: p.dni, plan: p.plan, at: p.at, total: p.amount, parts: [part] };
    if (p.group) byGroup.set(p.group, op);
    out.push(op);
  }
  return out;
}
