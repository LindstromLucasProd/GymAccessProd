import { describe, expect, it } from 'vitest';
import { altasRecientes, alumnosNuevos, haceCuanto, resumenAlumnos } from './alumnos';

const HOY = '2026-11-18';
const m = (paidUntil: string, joined = '2026-01-01', name = 'A') => ({ paidUntil, joined, name });

describe('resumenAlumnos', () => {
  it('cuenta activos (vigentes), por vencer y vencidos', () => {
    const r = resumenAlumnos(
      [
        m('2026-12-30'), // al día
        m('2026-11-18'), // vence hoy: por vencer
        m('2026-11-25'), // 7 días: por vencer
        m('2026-11-26'), // 8 días: al día
        m('2026-11-17'), // venció ayer
      ],
      HOY,
    );
    expect(r).toEqual({ total: 5, activos: 4, porVencer: 2, vencidos: 1 });
  });

  it('sin alumnos todo es cero', () => {
    expect(resumenAlumnos([], HOY)).toEqual({ total: 0, activos: 0, porVencer: 0, vencidos: 0 });
  });
});

describe('alumnosNuevos', () => {
  it('ordena por alta (el más reciente primero) y desempata por nombre', () => {
    const lista = [m('x', '2026-11-01', 'Zoe'), m('x', '2026-11-17', 'Beto'), m('x', '2026-11-17', 'Ana'), m('x', '2026-10-01', 'Lia')];
    expect(alumnosNuevos(lista, 3).map((a) => a.name)).toEqual(['Ana', 'Beto', 'Zoe']);
  });

  it('no modifica la lista original', () => {
    const lista = [m('x', '2026-01-01', 'B'), m('x', '2026-02-01', 'A')];
    alumnosNuevos(lista, 5);
    expect(lista[0].name).toBe('B');
  });
});

describe('altasRecientes', () => {
  it('cuenta las altas de los últimos N días, hoy incluido', () => {
    const lista = [m('x', '2026-11-18'), m('x', '2026-10-20'), m('x', '2026-10-19'), m('x', '2026-01-01')];
    expect(altasRecientes(lista, HOY, 30)).toBe(2); // 18/11 y 20/10 (29 días atrás)
  });
});

describe('haceCuanto', () => {
  it.each([
    ['2026-11-18', 'hoy'],
    ['2026-11-17', 'ayer'],
    ['2026-11-13', 'hace 5 días'],
    ['2026-11-04', 'hace 2 semanas'],
    ['2026-09-18', 'hace 2 meses'],
  ])('%s → %s', (joined, esperado) => {
    expect(haceCuanto(joined, HOY)).toBe(esperado);
  });
});
