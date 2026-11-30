import { describe, expect, it } from 'vitest';
import type { Exercise } from '../../data/types';
import { etiquetas, nombreGrupo, normalizarGrupos, rangoGrupo } from './grupos';

const ej = (name: string, o: Partial<Exercise> = {}): Exercise => ({ id: name, name, sets: 3, reps: 10, kg: 0, ...o });

describe('rangoGrupo', () => {
  const lista = [ej('a', { superset: true }), ej('b', { superset: true }), ej('c'), ej('d')];
  it('un bloque enlazado va del primero al último ejercicio que lo forma', () => {
    expect(rangoGrupo(lista, 0)).toEqual([0, 2]);
    expect(rangoGrupo(lista, 1)).toEqual([0, 2]);
    expect(rangoGrupo(lista, 2)).toEqual([0, 2]);
  });
  it('un ejercicio sin enlace va solo', () => {
    expect(rangoGrupo(lista, 3)).toEqual([3, 3]);
  });
  it('el último con superset no enlaza con nada', () => {
    expect(rangoGrupo([ej('a'), ej('b', { superset: true })], 1)).toEqual([1, 1]);
  });
});

describe('etiquetas', () => {
  it('etiqueta A1, A2, A3 y B1, B2 solo en los bloques de 2 o más', () => {
    const lista = [ej('a', { superset: true }), ej('b', { superset: true }), ej('c'), ej('d', { superset: true }), ej('e')];
    expect(etiquetas(lista)).toEqual({ 0: 'A1', 1: 'A2', 2: 'A3', 3: 'B1', 4: 'B2' });
  });
  it('dos bloques separados: cada uno con su letra', () => {
    const lista = [ej('a', { superset: true }), ej('b'), ej('c', { superset: true }), ej('d')];
    expect(etiquetas(lista)).toEqual({ 0: 'A1', 1: 'A2', 2: 'B1', 3: 'B2' });
  });
  it('sin bloques de 2 o más no hay etiquetas', () => {
    expect(etiquetas([ej('a'), ej('b', { superset: true })])).toEqual({});
  });
});

describe('nombreGrupo', () => {
  it('nombra según el tamaño', () => {
    expect(nombreGrupo(0)).toBe('');
    expect(nombreGrupo(1)).toBe('');
    expect(nombreGrupo(2)).toBe('Biserie');
    expect(nombreGrupo(3)).toBe('Triserie');
    expect(nombreGrupo(4)).toBe('Serie gigante');
    expect(nombreGrupo(7)).toBe('Serie gigante');
  });
});

describe('normalizarGrupos', () => {
  it('desenlaza el último y no toca al resto', () => {
    const lista = [ej('a', { superset: true }), ej('b', { superset: true })];
    const out = normalizarGrupos(lista);
    expect(out[0].superset).toBe(true);
    expect(out[1].superset).toBe(false);
    expect(lista[1].superset).toBe(true);
  });
  it('un último sin superset queda igual', () => {
    const lista = [ej('a', { superset: true }), ej('b')];
    expect(normalizarGrupos(lista)).toEqual(lista);
  });
});
