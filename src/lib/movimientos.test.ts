import { describe, expect, it } from 'vitest';
import type { Member } from '../data/types';
import type { Cobro, Gasto, PagoCaja } from './caja';
import { MOVIMIENTOS_MUESTRA, crearDatos, movimientosDeCaja, type CajaInicio, type ContextoDatos } from './widgetDatos';

describe('movimientos de muestra (editor)', () => {
  it('son fijos y coherentes: cada filtro tiene filas y el resumen suma las filas', () => {
    const { filtros, entradas, salidas } = MOVIMIENTOS_MUESTRA;
    for (const f of ['todos', 'cobro', 'venta', 'gasto'] as const) expect(filtros[f].length).toBeGreaterThan(0);
    expect(entradas).toBe(filtros.todos.filter((m) => m.monto > 0).reduce((s, m) => s + m.monto, 0));
    expect(salidas).toBe(12000);
  });
});

const HOY = '2026-11-20';
// Instante a la hora de Argentina (UTC-3).
const a = (dia: string, h: number, m = 0) => Date.parse(`${dia}T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
const NOMBRES: Record<string, string> = { '1': 'Ana López', '2': 'Beto Ruiz' };
const nombreDe = (dni: string) => NOMBRES[dni];

type Pago = { monto: number; medio: 'efectivo' | 'transferencia' | 'mercadopago'; h?: number; m?: number };
let n = 0;
const cobro = (
  o: { dni?: string | null; items: Cobro['items']; total: number; h: number; m?: number; pagos: Pago[]; anulado?: boolean },
  dia = HOY,
): { cobro: Cobro; pagos: PagoCaja[] } => {
  const id = `c${++n}`;
  const at = a(dia, o.h, o.m ?? 0);
  const pagos: PagoCaja[] = o.pagos.map((p, i) => ({
    id: `${id}p${i}`,
    cobroId: id,
    dni: o.dni ?? null,
    amount: p.monto,
    method: p.medio,
    plan: null,
    at: a(dia, p.h ?? o.h, p.m ?? o.m ?? 0),
    ...(o.pagos.length > 1 ? { group: `${id}g` } : {}),
    anulado: false,
    cobroAt: at,
    por: null,
  }));
  return {
    cobro: {
      id,
      dni: o.dni ?? null,
      at,
      total: o.total,
      por: null,
      anulado: o.anulado ? { at, motivo: 'error', por: null } : null,
      items: o.items,
      pagos: pagos.map((p) => ({ id: p.id, amount: p.amount, method: p.method, at: p.at, anulado: false, group: p.group })),
    },
    pagos,
  };
};
const cuota = (descripcion = 'Mensual'): Cobro['items'][number] => ({
  tipo: 'cuota',
  plan: 'mensual',
  productoId: null,
  descripcion,
  cantidad: 1,
  precioLista: 0,
  precio: 0,
  motivo: null,
});
const producto = (descripcion: string, cantidad = 1): Cobro['items'][number] => ({
  tipo: 'producto',
  plan: null,
  productoId: 'p',
  descripcion,
  cantidad,
  precioLista: 0,
  precio: 0,
  motivo: null,
});
const gasto = (id: string, h: number, monto: number, o: Partial<Gasto> = {}): Gasto => ({
  id,
  fecha: HOY,
  descripcion: 'Luz',
  categoria: 'Servicios',
  method: 'transferencia',
  monto,
  por: null,
  creado: a(HOY, h),
  anulado: null,
  ...o,
});
const armar = (cs: ReturnType<typeof cobro>[], gastos: Gasto[] = []): CajaInicio => ({
  cobros: cs.map((x) => x.cobro),
  cobrosAnteriores: [],
  pagos: cs.flatMap((x) => x.pagos),
  gastos,
});

describe('movimientosDeCaja: unificar cobros, ventas y gastos', () => {
  const cuotaAna = cobro({ dni: '1', items: [cuota()], total: 32000, h: 9, pagos: [{ monto: 32000, medio: 'efectivo' }] });
  const ventaAgua = cobro({ items: [producto('Agua', 2)], total: 3000, h: 11, pagos: [{ monto: 3000, medio: 'mercadopago' }] });
  const luz = gasto('g1', 10, 20000);

  it('un solo listado, del más reciente al más viejo, con signo y tipo', () => {
    const r = movimientosDeCaja(armar([cuotaAna, ventaAgua], [luz]), nombreDe, HOY);
    expect(r.filtros.todos.map((m) => [m.hora, m.tipo, m.monto])).toEqual([
      ['11:00', 'venta', 3000],
      ['10:00', 'gasto', -20000],
      ['09:00', 'cobro', 32000],
    ]);
  });
  it('cobro: nombre del alumno, concepto de la cuota y medio', () => {
    const m = movimientosDeCaja(armar([cuotaAna]), nombreDe, HOY).filtros.cobro[0];
    expect(m).toMatchObject({ nombre: 'Ana López', concepto: 'Mensual', medio: 'Efectivo', to: '/admin/alumnos/1' });
    expect(m.debe).toBeUndefined();
  });
  it('venta: nombre = productos; sin alumno se dice «Sin alumno»', () => {
    const m = movimientosDeCaja(armar([ventaAgua]), nombreDe, HOY).filtros.venta[0];
    expect(m).toMatchObject({ nombre: 'Agua ×2', concepto: 'Sin alumno', medio: 'Mercado Pago', to: '/admin/caja/cobros' });
  });
  it('venta a un alumno muestra su nombre como concepto; cuota + producto cuenta como cobro', () => {
    const v = cobro({ dni: '2', items: [producto('Barra')], total: 1000, h: 12, pagos: [{ monto: 1000, medio: 'efectivo' }] });
    const mixta = cobro({
      dni: '1',
      items: [cuota(), producto('Barra')],
      total: 33000,
      h: 13,
      pagos: [{ monto: 33000, medio: 'efectivo' }],
    });
    const r = movimientosDeCaja(armar([v, mixta]), nombreDe, HOY);
    expect(r.filtros.venta[0]).toMatchObject({ nombre: 'Barra', concepto: 'Beto Ruiz' });
    expect(r.filtros.cobro[0]).toMatchObject({ nombre: 'Ana López', concepto: 'Mensual + Barra' });
  });
  it('gasto: descripción, categoría y medio; la base no guarda proveedor', () => {
    const m = movimientosDeCaja(armar([], [luz]), nombreDe, HOY).filtros.gasto[0];
    expect(m).toMatchObject({ nombre: 'Luz', concepto: 'Servicios', medio: 'Transferencia', monto: -20000, to: '/admin/caja/gastos' });
  });
  it('cobro parcial trae lo que debe; el pago mixto es un solo movimiento', () => {
    const parcial = cobro({ dni: '1', items: [cuota()], total: 32000, h: 9, pagos: [{ monto: 20000, medio: 'efectivo' }] });
    const mixto = cobro({
      dni: '2',
      items: [cuota()],
      total: 32000,
      h: 10,
      pagos: [
        { monto: 20000, medio: 'efectivo' },
        { monto: 12000, medio: 'transferencia' },
      ],
    });
    const r = movimientosDeCaja(armar([parcial, mixto]), nombreDe, HOY).filtros.todos;
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ nombre: 'Beto Ruiz', monto: 32000, medio: 'Mixto' });
    expect(r[0].debe).toBeUndefined();
    expect(r[1]).toMatchObject({ monto: 20000, debe: 12000 });
  });
  it('un cobro anulado, uno sin pagos y un gasto anulado no aparecen', () => {
    const anulado = cobro({ dni: '1', items: [cuota()], total: 1, h: 9, pagos: [{ monto: 1, medio: 'efectivo' }], anulado: true });
    const sinPago = cobro({ dni: '1', items: [cuota()], total: 5000, h: 9, pagos: [] });
    const g = gasto('g2', 9, 500, { anulado: { at: 1, motivo: 'x', por: null } });
    expect(movimientosDeCaja(armar([anulado, sinPago], [g]), nombreDe, HOY).filtros.todos).toEqual([]);
  });
  it('un alumno que no está en la lista se muestra por su DNI', () => {
    const c = cobro({ dni: '99', items: [cuota()], total: 1, h: 9, pagos: [{ monto: 1, medio: 'efectivo' }] });
    expect(movimientosDeCaja(armar([c]), nombreDe, HOY).filtros.todos[0].nombre).toBe('99');
  });
});

describe('movimientosDeCaja: filtros y resumen', () => {
  const muchos = [
    ...Array.from({ length: 7 }, (_, i) =>
      cobro({ dni: '1', items: [cuota()], total: 1000, h: 8 + i, pagos: [{ monto: 1000, medio: 'efectivo' }] }),
    ),
    ...Array.from({ length: 6 }, (_, i) =>
      cobro({ items: [producto('Agua')], total: 500, h: 8 + i, m: 30, pagos: [{ monto: 500, medio: 'efectivo' }] }),
    ),
  ];
  const gastos = Array.from({ length: 6 }, (_, i) => gasto(`g${i}`, 7 + i, 100 * (i + 1)));
  const r = movimientosDeCaja(armar(muchos, gastos), nombreDe, HOY);

  it('cada filtro trae solo las 5 más recientes, del tipo que pide', () => {
    expect(r.filtros.cobro).toHaveLength(5);
    expect(r.filtros.venta).toHaveLength(5);
    expect(r.filtros.gasto).toHaveLength(5);
    expect(r.filtros.todos).toHaveLength(5);
    expect(r.filtros.cobro.every((m) => m.tipo === 'cobro')).toBe(true);
    expect(r.filtros.gasto.every((m) => m.monto < 0)).toBe(true);
    expect(r.filtros.cobro.map((m) => m.hora)).toEqual(['14:00', '13:00', '12:00', '11:00', '10:00']);
  });
  it('«Todos» no pierde un tipo reciente por culpa de otro: son los 5 más nuevos de la lista unificada', () => {
    const ats = r.filtros.todos.map((m) => m.at);
    expect(ats).toEqual([...ats].sort((x, y) => y - x));
    expect(ats[0]).toBe(a(HOY, 14));
  });
  it('el resumen suma todo lo de hoy, no solo lo que se ve', () => {
    expect(r.entradas).toBe(7 * 1000 + 6 * 500);
    expect(r.salidas).toBe(100 + 200 + 300 + 400 + 500 + 600);
  });
  it('el resumen deja afuera lo de otros días', () => {
    const ayer = cobro({ dni: '1', items: [cuota()], total: 9000, h: 9, pagos: [{ monto: 9000, medio: 'efectivo' }] }, '2026-11-19');
    const gAyer = gasto('ga', 9, 700, { fecha: '2026-11-19', creado: a('2026-11-19', 9) });
    const x = movimientosDeCaja(armar([ayer], [gAyer]), nombreDe, HOY);
    expect(x).toMatchObject({ entradas: 0, salidas: 0 });
    expect(x.filtros.todos).toHaveLength(2);
  });
  it('sin movimientos: listas vacías y resumen en cero', () => {
    const x = movimientosDeCaja(armar([]), nombreDe, HOY);
    expect(x.filtros).toEqual({ todos: [], cobro: [], venta: [], gasto: [] });
    expect([x.entradas, x.salidas]).toEqual([0, 0]);
  });
});

describe('widgets «movimientos» y «acciones» en crearDatos', () => {
  const miembro: Member = { dni: '1', name: 'Ana López', paidUntil: '2026-12-30', joined: '2026-01-01', plan: 'mensual' };
  const ctx = (o: Partial<ContextoDatos> = {}): ContextoDatos => ({
    members: [miembro],
    entries: [],
    payments: [],
    today: HOY,
    nowMs: a(HOY, 18),
    precios: null,
    entrenando: 0,
    gente: [],
    plata: (x) => `$${x}`,
    ...o,
  });
  it('con datos de Caja arma los movimientos con el nombre del alumno', () => {
    const c = cobro({ dni: '1', items: [cuota()], total: 32000, h: 9, pagos: [{ monto: 32000, medio: 'efectivo' }] });
    const d = crearDatos(ctx({ caja: armar([c], [gasto('g', 10, 20000)]) }))('movimientos', 'hoy');
    expect(d.kind).toBe('movs');
    expect(d.movs?.filtros.cobro[0].nombre).toBe('Ana López');
    expect([d.movs?.entradas, d.movs?.salidas]).toEqual([32000, 20000]);
  });
  it('sin datos de Caja todavía (cargando o sin permiso) no hay movs', () => {
    expect(crearDatos(ctx())('movimientos', 'hoy').movs).toBeUndefined();
    expect(crearDatos(ctx({ caja: null }))('movimientos', 'hoy').movs).toBeUndefined();
  });
  it('acciones es un bloque de botones sin datos', () => {
    expect(crearDatos(ctx())('acciones', 'hoy')).toMatchObject({ kind: 'acciones', num: '' });
  });
});
