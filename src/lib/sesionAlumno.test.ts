import { describe, expect, it } from 'vitest';
import { leerSesion, volumenDe } from './sesionAlumno';

const sinDatos = [undefined, undefined] as unknown as [number, number];
const terminada = {
  routineId: 'r',
  title: 'T',
  exercises: [{ id: 'a', name: 'A', sets: 2 }],
  done: [[]],
  ex: 0,
  set: 1,
  restSec: 90,
  restEnd: 0,
  start: 0,
  finished: { id: 'f', at: 120_000, sets: 2, volume: NaN, minutes: 2, saved: false, items: [{ name: 'A', sets: [sinDatos, [10, 20]] }] },
};

describe('volumenDe', () => {
  it('una serie sin reps ni peso suma 0', () => {
    expect(volumenDe([{ name: 'A', sets: [sinDatos, [10, 20]] }])).toBe(200);
  });
});

describe('leerSesion', () => {
  it('no descarta un entrenamiento sin enviar cuyo volumen quedó en null al guardarlo', () => {
    const s = leerSesion(JSON.parse(JSON.stringify(terminada)));
    expect(s?.finished).toMatchObject({ id: 'f', saved: false, sets: 2, volume: 200, minutes: 2 });
  });
  it('recalcula los totales que falten', () => {
    const { id, at, saved, items } = terminada.finished;
    const s = leerSesion({ ...terminada, finished: { id, at, saved, items } });
    expect(s?.finished).toMatchObject({ sets: 2, volume: 200, minutes: 2 });
  });
  it('descarta lo que no es una sesión', () => {
    expect(leerSesion(null)).toBeNull();
    expect(leerSesion({ routineId: 'r' })).toBeNull();
  });
});
