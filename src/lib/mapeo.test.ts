import { describe, expect, it } from 'vitest';
import { hechoHaciaBase, hechosDesdeBase } from './mapeo';

describe('hechosDesdeBase', () => {
  it('descarta lo que no es un objeto', () => {
    expect(hechosDesdeBase([null])).toEqual([]);
    expect(hechosDesdeBase([1, 'x', [], undefined])).toEqual([]);
  });

  it('completa lo que falta o viene con otra forma', () => {
    expect(hechosDesdeBase([{ series: 'x' }])).toEqual([{ name: '', sets: [] }]);
    expect(hechosDesdeBase([{ nombre: 7, series: [[10, 20], null, [1], ['8', 2], [8, null]] }])).toEqual([{ name: '', sets: [[10, 20]] }]);
  });

  it('devuelve lista vacía si no llega un array', () => {
    for (const x of [null, undefined, {}, 'x', 3]) expect(hechosDesdeBase(x)).toEqual([]);
  });

  it('conserva un registro bien formado', () => {
    const base = [{ nombre: 'Sentadilla', series: [[10, 22.5]] }];
    expect(hechosDesdeBase(base)).toEqual([{ name: 'Sentadilla', sets: [[10, 22.5]] }]);
    expect(hechosDesdeBase(base).map(hechoHaciaBase)).toEqual(base);
  });
});

describe('hechoHaciaBase', () => {
  it('manda siempre texto y pares de números', () => {
    const raro = { name: undefined as unknown as string, sets: [[NaN, undefined as unknown as number] as [number, number]] };
    expect(hechoHaciaBase(raro)).toEqual({ nombre: '', series: [[0, 0]] });
  });
});
