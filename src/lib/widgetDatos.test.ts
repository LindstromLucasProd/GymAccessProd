import { describe, expect, it } from 'vitest';
import type { Entry, Member, Payment } from '../data/types';
import { TIPOS, type TipoWidget } from './widgets';
import {
  barrasDe,
  crearDatos,
  diasDelPeriodo,
  inactivos,
  montoPorDia,
  porSemanas,
  sumaDias,
  visitasPorDia,
  type ContextoDatos,
} from './widgetDatos';

const HOY = '2026-11-20'; // viernes
// Instante a la hora de Argentina (UTC-3) de un día dado
const a = (dia: string, h = 18, m = 0) => Date.parse(`${dia}T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
const NOW = a(HOY, 18, 42);
const ing = (id: string, dni: string, dia: string, h = 18, result: Entry['result'] = 'ok'): Entry => ({ id, dni, at: a(dia, h), result });
const pago = (id: string, dia: string, amount: number, h = 10, method: Payment['method'] = 'efectivo'): Payment => ({
  id,
  dni: '1',
  amount,
  method,
  plan: 'mensual',
  at: a(dia, h),
});
const mem = (dni: string, name: string, paidUntil: string, joined = '2026-01-01'): Member => ({
  dni,
  name,
  paidUntil,
  joined,
  plan: 'mensual',
});

const MEMBERS = [
  mem('1', 'Ana', '2026-12-30'), // activa
  mem('2', 'Beto', '2026-11-22'), // por vencer (2 d)
  mem('3', 'Carla', '2026-11-10'), // vencida (10 d)
  mem('4', 'Dani', '2026-11-19'), // venció ayer
  mem('5', 'Eli', '2026-11-20'), // vence hoy
  mem('6', 'Fede', '2026-12-30', '2026-11-18'), // activa y nueva
];
const PRECIOS = { mensual: 32000, trimestral: 85000, anual: 300000, dia: 6000 };
const ctx = (o: Partial<ContextoDatos> = {}): ContextoDatos => ({
  members: MEMBERS,
  entries: [],
  payments: [],
  today: HOY,
  nowMs: NOW,
  precios: PRECIOS,
  entrenando: 2,
  gente: [
    { dni: '1', name: 'Ana López', since: a(HOY, 18, 10) },
    { dni: '2', name: 'Beto Ruiz', since: a(HOY, 17, 55) },
  ],
  plata: (n) => `$${n}`,
  ...o,
});

describe('períodos', () => {
  it('hoy, semana (7 días) y mes (desde el 1.°)', () => {
    expect(diasDelPeriodo('hoy', HOY)).toEqual([HOY]);
    expect(diasDelPeriodo('semana', HOY)).toEqual([
      '2026-11-14',
      '2026-11-15',
      '2026-11-16',
      '2026-11-17',
      '2026-11-18',
      '2026-11-19',
      HOY,
    ]);
    const mes = diasDelPeriodo('mes', HOY);
    expect(mes).toHaveLength(20);
    expect(mes[0]).toBe('2026-11-01');
    expect(mes.at(-1)).toBe(HOY);
  });
  it('el mes cruza bien los fines de mes', () => {
    expect(diasDelPeriodo('mes', '2026-03-01')).toEqual(['2026-03-01']);
    expect(diasDelPeriodo('semana', '2026-03-03')[0]).toBe('2026-02-25');
  });
});

describe('series', () => {
  it('visitas por día: personas distintas, solo ingresos permitidos', () => {
    const m = visitasPorDia([
      ing('1', 'A', HOY),
      ing('2', 'A', HOY, 19),
      ing('3', 'B', HOY),
      ing('4', 'C', HOY, 18, 'no'),
      ing('5', 'A', '2026-11-19'),
    ]);
    expect(m.get(HOY)).toBe(2);
    expect(m.get('2026-11-19')).toBe(1);
  });
  it('monto por día y suma de varios días', () => {
    const m = montoPorDia([pago('1', HOY, 100), pago('2', HOY, 50), pago('3', '2026-11-19', 7)]);
    expect(sumaDias(m, [HOY])).toBe(150);
    expect(sumaDias(m, [HOY, '2026-11-19', '2026-11-18'])).toBe(157);
  });
  it('barras: la actual resaltada, las siguientes "futuras", alto mínimo', () => {
    const b = barrasDe([10, 5, 0, 20], ['a', 'b', 'c', 'd'], 1);
    expect(b.map((x) => x.estado)).toEqual(['pasada', 'actual', 'futura', 'futura']);
    expect(b[3].pct).toBe(100);
    expect(b[2].pct).toBe(5);
  });
  it('semanas del mes: grupos de 7 días', () => {
    const dias = diasDelPeriodo('mes', HOY);
    const m = new Map(dias.map((d) => [d, 1]));
    const s = porSemanas(dias, m);
    expect(s.valores).toEqual([7, 7, 6]);
    expect(s.etiquetas).toEqual(['Sem 1', 'Sem 2', 'Sem 3']);
  });
});

describe('inactivos', () => {
  const es = [ing('1', '1', '2026-11-19'), ing('2', '2', '2026-11-01'), ing('3', '5', '2026-11-18', 18, 'no')];
  it('cuota vigente y más de 14 días sin entrar; los vencidos no cuentan', () => {
    const r = inactivos(MEMBERS, es, HOY);
    // Ana entró ayer: no. Beto hace 19 días: sí. Carla/Dani vencidos: no. Eli sin ingresos permitidos: sí (null). Fede sin ingresos: sí (null).
    expect(r.map((x) => x.m.name)).toEqual(['Eli', 'Fede', 'Beto']);
    expect(r.map((x) => x.dias)).toEqual([null, null, 19]);
  });
});

describe('datos de cada widget', () => {
  it('todos los widgets responden en cada período sin romper (con y sin datos)', () => {
    const lleno = ctx({
      entries: [
        ing('1', '1', HOY),
        ing('2', '2', HOY, 17),
        ing('3', '3', HOY, 16, 'no'),
        ing('4', '1', '2026-11-13'),
        ing('5', '99', HOY, 15, 'unk'),
      ],
      payments: [pago('1', HOY, 32000), pago('2', '2026-11-19', 32000)],
    });
    for (const c of [ctx(), lleno]) {
      const d = crearDatos(c);
      for (const t of TIPOS) for (const p of ['hoy', 'semana', 'mes'] as const) expect(() => d(t as TipoWidget, p)).not.toThrow();
    }
  });
  it('ingresos hoy: personas y comparación con el mismo día de la semana pasada', () => {
    const d = crearDatos(ctx({ entries: [ing('1', '1', HOY), ing('2', '2', HOY), ing('3', '1', '2026-11-13')] }));
    const r = d('ingresos', 'hoy');
    expect(r.num).toBe('2');
    expect(r.sub).toBe('1 el viernes pasado');
  });
  it('ingresos semana y mes', () => {
    const entries = [ing('1', '1', HOY), ing('2', '1', '2026-11-19'), ing('3', '2', '2026-11-19'), ing('4', '1', '2026-11-12')];
    const d = crearDatos(ctx({ entries }));
    expect(d('ingresos', 'semana')).toMatchObject({ num: '3', sub: '1 la semana pasada' });
    expect(d('ingresos', 'mes').num).toBe('4');
  });
  it('recaudación: hoy, semana y mes', () => {
    const payments = [pago('1', HOY, 30000), pago('2', '2026-11-19', 20000), pago('3', '2026-11-05', 10000), pago('4', '2026-10-31', 999)];
    const d = crearDatos(ctx({ payments }));
    expect(d('recaudacion', 'hoy')).toMatchObject({ num: '$30000', sub: '1 pago' });
    expect(d('recaudacion', 'semana').num).toBe('$50000');
    expect(d('recaudacion', 'mes')).toMatchObject({ num: '$60000', sub: '3 pagos este mes' });
  });
  it('últimos pagos: los más recientes primero, de hoy o de antes, con el último arriba en el número', () => {
    const d = crearDatos(
      ctx({ payments: [pago('1', HOY, 30000, 9), pago('2', HOY, 2000, 11, 'transferencia'), pago('3', '2026-11-19', 10000)] }),
    );
    const r = d('pagosHoy', 'hoy');
    expect(r.kind).toBe('list');
    expect(r.num).toBe('$2000');
    expect(r.filas?.map((f) => f.d)).toEqual(['$2000', '$30000', '$10000']);
    expect(r.filas?.[0].a).toBe('11:00'); // de hoy: solo la hora
    expect(r.filas?.[2].a).toBe('Ayer 10:00'); // de otro día: cuándo fue
  });
  it('últimos pagos sin cobros', () => {
    const r = crearDatos(ctx({ payments: [] }))('pagosHoy', 'hoy');
    expect(r).toMatchObject({ kind: 'list', filas: [], vacio: 'Todavía no hay cobros' });
  });
  it('cuotas: vencidas, por vencer y para cobrar', () => {
    const d = crearDatos(ctx());
    expect(d('vencidas', 'hoy')).toMatchObject({ num: '2', numTono: 'no', sub: '$64000 a cobrar' });
    expect(d('vencidas', 'hoy').filas?.map((f) => f.b)).toEqual(['Dani', 'Carla']); // la que venció hace menos, primero
    expect(d('porVencer', 'hoy').num).toBe('2'); // Beto (2 d) y Eli (hoy)
    expect(d('paraCobrar', 'hoy').filas?.map((f) => [f.b, f.c])).toEqual([
      ['Eli', 'vence hoy'],
      ['Dani', 'venció ayer'],
    ]);
  });
  it('un entrenador sin precios no ve plata en las vencidas', () => {
    expect(crearDatos(ctx({ precios: null }))('vencidas', 'hoy').sub).toBe('$0 a cobrar');
  });
  it('activos y nuevos', () => {
    const d = crearDatos(ctx());
    expect(d('activos', 'hoy')).toMatchObject({ num: '4', sub: '2 por vencer' });
    expect(d('nuevos', 'hoy')).toMatchObject({ num: '1', sub: 'en los últimos 30 días' });
    expect(d('nuevos', 'hoy').filas?.[0].b).toBe('Fede');
  });
  it('en el gimnasio ahora: cantidad y nombres', () => {
    expect(crearDatos(ctx())('adentro', 'hoy')).toMatchObject({ num: '2', sub: 'Ana y Beto' });
    expect(crearDatos(ctx({ entrenando: null, gente: [] }))('adentro', 'hoy')).toMatchObject({ num: '–', sub: 'nadie entrenando ahora' });
  });
  it('últimos ingresos: los de las últimas 2 horas, el más reciente primero y con su estado', () => {
    // ahora son las 18:42
    const entries = [ing('1', '1', HOY, 17), ing('2', '2', HOY, 18), ing('3', '3', HOY, 18, 'no'), ing('4', '77', HOY, 15, 'unk')];
    const r = crearDatos(ctx({ entries }))('ultimos', 'hoy');
    expect(r.filas?.map((f) => [f.b, f.c, f.tono])).toEqual([
      ['Beto', 'Vence en 2 días', 'warn'],
      ['Carla', 'Cuota vencida', 'no'],
      ['Ana', 'OK', 'ok'],
    ]); // el de las 15:00 ya pasó las 2 horas
    expect(r).toMatchObject({ num: '3', sub: 'en las últimas 2 h' });
  });
  it('últimos ingresos: quien terminó de entrenar después de entrar ya no aparece', () => {
    const entries = [ing('1', '1', HOY, 17), ing('2', '2', HOY, 18), ing('3', '3', HOY, 18, 'no')];
    const workouts = [
      { dni: '1', at: a(HOY, 18, 30) }, // Ana terminó a las 18:30 → sale
      { dni: '2', at: a(HOY, 10) }, // Beto entrenó a la mañana, antes de este ingreso → sigue
      { dni: '3', at: a(HOY, 18, 30) }, // Carla fue rechazada: no cuenta
    ];
    const r = crearDatos(ctx({ entries, workouts }))('ultimos', 'hoy');
    expect(r.filas?.map((f) => f.b)).toEqual(['Beto', 'Carla']);
  });
  it('últimos ingresos: si alguien entró dos veces, queda solo el último', () => {
    const r = crearDatos(ctx({ entries: [ing('1', '1', HOY, 17), ing('2', '1', HOY, 18)] }))('ultimos', 'hoy');
    expect(r.filas?.map((f) => f.a)).toEqual(['18:00']);
  });
  it('últimos ingresos: a las 2 horas justas sale', () => {
    const r = crearDatos(ctx({ entries: [ing('1', '1', HOY, 16, 'ok')], nowMs: a(HOY, 18, 0) }))('ultimos', 'hoy');
    expect(r.filas).toEqual([]);
    expect(r.vacio).toBe('Nadie entró en las últimas 2 horas');
    const r2 = crearDatos(ctx({ entries: [ing('1', '1', HOY, 16, 'ok')], nowMs: a(HOY, 17, 59) }))('ultimos', 'hoy');
    expect(r2.filas).toHaveLength(1);
  });
  it('alertas suma lo que necesita atención', () => {
    const r = crearDatos(ctx())('alertas', 'hoy');
    expect(r.filas?.map((f) => f.d)).toEqual(['2', '2', '4']); // 2 vencidas, 2 por vencer, 4 vigentes sin ingresos en los datos
    expect(r.num).toBe('8');
  });
  it('asistencia de hoy: hora pico esperada con lo que suele pasar los mismos días', () => {
    const entries = [
      ing('1', '1', HOY, 18),
      ing('2', '2', HOY, 18),
      // los viernes anteriores la gente venía a las 19
      ing('3', '1', '2026-11-13', 19),
      ing('4', '2', '2026-11-13', 19),
      ing('5', '3', '2026-11-13', 19),
      ing('6', '1', '2026-11-06', 19),
      ing('7', '4', '2026-11-13', 19),
    ];
    const r = crearDatos(ctx({ entries }))('asistencia', 'hoy');
    expect(r.num).toBe('19 h');
    expect(r.sub).toBe('pico esperado');
    expect(r.barras?.find((b) => b.estado === 'actual')?.v).toBe(2);
  });
  it('asistencia de la semana: el día con más gente', () => {
    const entries = [ing('1', '1', HOY), ing('2', '1', '2026-11-18'), ing('3', '2', '2026-11-18')];
    expect(crearDatos(ctx({ entries }))('asistencia', 'semana')).toMatchObject({ num: 'Mié', sub: 'día con más gente' });
  });
});
