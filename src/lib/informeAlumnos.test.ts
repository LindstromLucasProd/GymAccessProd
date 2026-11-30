import { describe, expect, it } from 'vitest';
import type { Member } from '../data/types';
import { memberStatus } from '../data/store';
import { nombreArchivoAlumnos, renglonesAlumnos } from './informeAlumnos';

const HOY = '2026-11-22';
const base: Member = {
  dni: '46516206',
  name: 'Traversaro, Nicolás',
  firstName: 'Nicolás',
  lastName: 'Traversaro',
  plan: 'mensual',
  paidUntil: '2026-12-01',
  joined: '2026-11-12',
};
const fila = (extra: Partial<Member>) => {
  const m = { ...base, ...extra };
  return { m, s: memberStatus(m, HOY) };
};

describe('renglonesAlumnos', () => {
  it('arma apellido y nombre por separado, con fechas dd/mm/aaaa', () => {
    const [r] = renglonesAlumnos([fila({ phone: '3794265109' })]);
    expect(r).toMatchObject({
      dni: '46516206',
      apellido: 'Traversaro',
      nombre: 'Nicolás',
      telefono: '3794265109',
      plan: 'Mensual',
      vence: '01/12/2026',
      alta: '12/11/2026',
    });
  });

  it('marca el estado y los días con signo (negativo = vencida)', () => {
    const rs = renglonesAlumnos([fila({ paidUntil: '2026-12-30' }), fila({ paidUntil: '2026-11-25' }), fila({ paidUntil: '2026-11-19' })]);
    expect(rs.map((r) => [r.estado, r.dias])).toEqual([
      ['Al día', 38],
      ['Por vencer', 3],
      ['Vencido', -3],
    ]);
  });

  it('un alumno viejo sin apellido separado va solo con su nombre y el teléfono vacío', () => {
    const [r] = renglonesAlumnos([fila({ lastName: undefined, firstName: undefined, name: 'Maximiliano', phone: undefined })]);
    expect(r).toMatchObject({ apellido: '', nombre: 'Maximiliano', telefono: '' });
  });
});

describe('nombreArchivoAlumnos', () => {
  it('lleva el día', () => {
    expect(nombreArchivoAlumnos('2026-11-22')).toBe('alumnos-22-11-2026.xlsx');
  });
});
