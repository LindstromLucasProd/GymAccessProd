import { describe, expect, it } from 'vitest';
import type { StudentData } from './api';
import { borrarCopia, guardarCopia, leerCopia } from './cacheAlumno';

function almacen() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}
const CLAVE = 'gymaccess.alumno.datos';
const alumno = {
  dni: '30123456',
  name: 'Ana',
  plan: 'mensual',
  planLabel: 'Mensual',
  paidUntil: '2026-12-01',
  routine: null,
  myRoutines: [],
  settings: { unit: 'kg' },
  workouts: [],
} as unknown as StudentData;

describe('copia sin conexión del alumno', () => {
  it('devuelve lo guardado solo con el mismo token', () => {
    const a = almacen();
    guardarCopia('token-1', alumno, a);
    expect(leerCopia('token-1', a)).toEqual(alumno);
    expect(leerCopia('token-2', a)).toBeNull();
    expect(a.m.get(CLAVE)).not.toContain('token-1');
  });

  it('descarta copias rotas, de otra versión o con otro DNI', () => {
    const a = almacen();
    guardarCopia('t', alumno, a);
    const buena = JSON.parse(a.m.get(CLAVE)!);
    for (const mala of ['{', 'null', { ...buena, v: 2 }, { ...buena, dni: '1' }, { ...buena, data: { dni: buena.dni } }]) {
      a.m.set(CLAVE, typeof mala === 'string' ? mala : JSON.stringify(mala));
      expect(leerCopia('t', a)).toBeNull();
    }
  });

  it('se borra', () => {
    const a = almacen();
    guardarCopia('t', alumno, a);
    borrarCopia(a);
    expect(leerCopia('t', a)).toBeNull();
  });
});
