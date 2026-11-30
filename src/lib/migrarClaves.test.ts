import { describe, expect, it } from 'vitest';
import { migrarClaves } from './migrarClaves';

function almacenFalso(inicial: Record<string, string>) {
  const datos = new Map(Object.entries(inicial));
  return {
    datos,
    get length() {
      return datos.size;
    },
    key: (i: number) => [...datos.keys()][i] ?? null,
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('migrarClaves', () => {
  it('pasa las claves viejas al prefijo nuevo, también las que llevan DNI o usuario', () => {
    const a = almacenFalso({ 'gymacces.alumno.token': 'T', 'gymacces.workout.12345678': 'W', 'gymacces.mode': 'dark', otra: 'x' });
    migrarClaves(a);
    expect(Object.fromEntries(a.datos)).toEqual({
      'gymaccess.alumno.token': 'T',
      'gymaccess.workout.12345678': 'W',
      'gymaccess.mode': 'dark',
      otra: 'x',
    });
  });

  it('si la clave nueva ya existe, no la pisa y descarta la vieja', () => {
    const a = almacenFalso({ 'gymacces.mode': 'dark', 'gymaccess.mode': 'light' });
    migrarClaves(a);
    expect(Object.fromEntries(a.datos)).toEqual({ 'gymaccess.mode': 'light' });
  });

  it('es idempotente y no toca las claves que ya tienen el prefijo nuevo', () => {
    const a = almacenFalso({ 'gymaccess.navPlegada': '1' });
    migrarClaves(a);
    migrarClaves(a);
    expect(Object.fromEntries(a.datos)).toEqual({ 'gymaccess.navPlegada': '1' });
  });
});
