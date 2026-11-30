import { describe, expect, it } from 'vitest';
import type { Entry, Payment } from '../data/types';
import { promedioPorHora, horaPico } from './horas';
import {
  aCobrar,
  estadoIngreso,
  haceUnaSemana,
  nombreDia,
  paraCobrar,
  pagosDelDia,
  personasDelDia,
  porMedio,
  rechazadosDelDia,
  recaudadoDelMes,
  sumar,
} from './inicio';

const HOY = '2026-11-20'; // viernes
// 18:30 en Argentina (UTC-3) del día dado
const a = (dia: string, h = 18, m = 30) => Date.parse(`${dia}T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
const ing = (id: string, dni: string, at: number, result: Entry['result'] = 'ok'): Entry => ({ id, dni, at, result });
const pago = (id: string, at: number, amount: number, method: Payment['method'], group?: string): Payment => ({
  id,
  dni: '1',
  amount,
  method,
  plan: 'mensual',
  at,
  ...(group ? { group } : {}),
});

describe('días', () => {
  it('nombre del día y misma fecha de la semana pasada', () => {
    expect(nombreDia(HOY)).toBe('viernes');
    expect(haceUnaSemana(HOY)).toBe('2026-11-13');
  });
});

describe('ingresos del día', () => {
  const es = [
    ing('1', 'A', a(HOY)),
    ing('2', 'A', a(HOY, 19)),
    ing('3', 'B', a(HOY)),
    ing('4', 'C', a(HOY), 'no'),
    ing('5', 'D', a(HOY), 'unk'),
    ing('6', 'E', a('2026-11-19')),
  ];
  it('cuenta personas distintas que entraron', () => {
    expect(personasDelDia(es, HOY)).toBe(2);
    expect(personasDelDia(es, '2026-11-19')).toBe(1);
  });
  it('cuenta personas distintas rechazadas', () => {
    expect(rechazadosDelDia(es, HOY)).toBe(2);
  });
});

describe('pagos', () => {
  const ps = [
    pago('1', a(HOY), 32000, 'efectivo'),
    pago('2', a(HOY), 85000, 'transferencia'),
    pago('3', a(HOY), 6000, 'efectivo'),
    pago('4', a('2026-11-19'), 50000, 'efectivo'),
    pago('5', a('2026-10-31'), 9999, 'efectivo'),
  ];
  it('separa lo de hoy y suma', () => {
    expect(sumar(pagosDelDia(ps, HOY))).toBe(123000);
  });
  it('recaudado del mes: solo noviembre', () => {
    expect(recaudadoDelMes(ps, HOY)).toBe(173000);
  });
  it('por medio: monto, cantidad y barra relativa al mayor', () => {
    const r = porMedio(pagosDelDia(ps, HOY), ['transferencia', 'efectivo', 'mercadopago']);
    expect(r).toEqual([
      { method: 'transferencia', amount: 85000, count: 1, pct: 100 },
      { method: 'efectivo', amount: 38000, count: 2, pct: 45 },
      { method: 'mercadopago', amount: 0, count: 0, pct: 0 },
    ]);
  });
  it('sin pagos las barras quedan en cero', () => {
    expect(porMedio([], ['efectivo']).at(0)?.pct).toBe(0);
  });
});

describe('cuotas', () => {
  const ms = [
    { paidUntil: '2026-11-10', plan: 'mensual' as const }, // vencida
    { paidUntil: '2026-11-19', plan: 'trimestral' as const }, // venció ayer
    { paidUntil: '2026-12-30', plan: 'anual' as const },
  ];
  const precios = { mensual: 32000, trimestral: 85000, anual: 300000, dia: 6000 };
  it('suma el precio de los planes vencidos', () => {
    expect(aCobrar(ms, HOY, precios)).toBe(117000);
  });
  it('sin precios (entrenador sin permiso) es cero', () => {
    expect(aCobrar(ms, HOY, null)).toBe(0);
  });
  it('para cobrar: vencen hoy primero, luego los que vencieron ayer', () => {
    const lista = paraCobrar(
      [
        { name: 'Zoe', paidUntil: '2026-11-19' }, // venció ayer
        { name: 'Ana', paidUntil: '2026-11-20' }, // vence hoy
        { name: 'Beto', paidUntil: '2026-11-25' }, // no
        { name: 'Cris', paidUntil: '2026-11-10' }, // vencida hace tiempo: no
      ],
      HOY,
    );
    expect(lista.map((x) => x.m.name)).toEqual(['Ana', 'Zoe']);
    expect(lista.map((x) => x.vencida)).toEqual([false, true]);
  });
});

describe('estado de un ingreso', () => {
  it('DNI no registrado y cuota vencida', () => {
    expect(estadoIngreso({ result: 'unk' }, undefined, HOY)).toEqual({ estado: 'no', label: 'DNI no registrado' });
    expect(estadoIngreso({ result: 'no' }, { paidUntil: '2026-11-01' }, HOY)).toEqual({ estado: 'no', label: 'Cuota vencida' });
  });
  it('entró con la cuota por vencer: advertencia con los días', () => {
    expect(estadoIngreso({ result: 'ok' }, { paidUntil: '2026-11-20' }, HOY).label).toBe('Vence hoy');
    expect(estadoIngreso({ result: 'ok' }, { paidUntil: '2026-11-21' }, HOY).label).toBe('Vence mañana');
    expect(estadoIngreso({ result: 'ok' }, { paidUntil: '2026-11-23' }, HOY)).toEqual({ estado: 'warn', label: 'Vence en 3 días' });
  });
  it('al día: OK', () => {
    expect(estadoIngreso({ result: 'ok' }, { paidUntil: '2026-12-30' }, HOY)).toEqual({ estado: 'ok', label: 'OK' });
  });
});

describe('estimación por hora', () => {
  const horas = [17, 18, 19];
  // viernes anteriores: 13/11 (2 a las 18, 1 a las 19) y 6/11 (4 a las 18)
  const ats = [
    a('2026-11-13', 18),
    a('2026-11-13', 18, 50),
    a('2026-11-13', 19),
    a('2026-11-06', 18),
    a('2026-11-06', 18),
    a('2026-11-06', 18),
    a('2026-11-06', 18),
    a('2026-11-14', 18),
  ];
  it('promedia los mismos días de la semana (ignora los otros días)', () => {
    expect(promedioPorHora(ats, HOY, horas)).toEqual([0, 3, 1]); // 18 h: (2+4)/2 = 3; 19 h: 1/2 → 1 (redondeo)
  });
  it('sin datos devuelve null', () => {
    expect(promedioPorHora([a('2026-11-14', 18)], HOY, horas)).toBeNull();
  });
  it('hora pico: la de más ingresos; sin ingresos, null', () => {
    expect(horaPico([1, 5, 3], [17, 18, 19])).toBe(18);
    expect(horaPico([0, 0], [17, 18])).toBeNull();
  });
});
