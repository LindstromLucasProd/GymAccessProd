import { describe, expect, it } from 'vitest';
import { PERIODOS, TIPOS } from './widgets';
import { crearDatos, type ContextoDatos } from './widgetDatos';

const base = (o: Partial<ContextoDatos>): ContextoDatos => ({
  members: [],
  entries: [],
  payments: [],
  today: '2026-11-21',
  nowMs: Date.parse('2026-11-21T05:00:00Z'),
  precios: null,
  entrenando: null,
  gente: [],
  plata: (n) => `$${n}`,
  ...o,
});
const at = Date.parse('2026-11-20T15:00:00Z');
const casos: [string, Partial<ContextoDatos>][] = [
  ['vacío', {}],
  ['pago con plan desconocido', { payments: [{ id: '1', dni: '1', amount: 1, method: 'efectivo', plan: 'raro' as never, at }] }],
  ['pago con medio desconocido', { payments: [{ id: '1', dni: '1', amount: 1, method: 'cripto' as never, plan: 'mensual', at }] }],
  [
    'pago con grupo',
    {
      payments: [
        { id: '1', dni: '1', amount: 1, method: 'efectivo', plan: 'mensual', at, group: 'g' } as never,
        { id: '2', dni: '1', amount: 1, method: 'transferencia', plan: 'mensual', at, group: 'g' } as never,
      ],
    },
  ],
  ['ingresos de dni desconocido', { entries: [{ id: 'e', dni: '9', at: Date.parse('2026-11-21T04:00:00Z'), result: 'ok' }] }],
  ['hoy 1 de mes', { today: '2026-12-01', nowMs: Date.parse('2026-12-01T05:00:00Z') }],
  ['hoy 31', { today: '2026-12-31', nowMs: Date.parse('2026-12-31T05:00:00Z') }],
  [
    'alumno con plan desconocido',
    { members: [{ dni: '1', name: 'X', paidUntil: '2026-12-01', joined: '2026-01-01', plan: 'raro' as never }] },
  ],
];
/** Ningún widget se rompe con datos raros (planes o medios de pago que no conocemos, días de cambio de mes, sin datos). */
describe('widgets con datos raros', () => {
  for (const [n, o] of casos)
    it(n, () => {
      const d = crearDatos(base(o));
      for (const t of TIPOS) for (const p of PERIODOS) expect(() => d(t, p.id), `${t}/${p.id}`).not.toThrow();
    });
});
