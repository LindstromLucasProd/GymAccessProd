import { describe, expect, it } from 'vitest';
import type { Member } from '../data/types';
import { memberStatus } from '../data/store';
import { ORDENES, ORDEN_INICIAL, esOrden, type FilaAlumno } from './ordenAlumnos';

const HOY = '2026-11-22';
const fila = (name: string, paidUntil: string, extra: Partial<Member> = {}): FilaAlumno => {
  const m: Member = { dni: name.replace(/\D/g, '') || '1', name, plan: 'mensual', paidUntil, joined: '2026-01-01', ...extra };
  return { m, s: memberStatus(m, HOY) };
};
const nombres = (lista: FilaAlumno[]) => lista.map((x) => x.m.name);

describe('«Estado y apellido»', () => {
  it('es el orden inicial', () => {
    expect(ORDEN_INICIAL).toBe('categoria');
  });

  it('deja primero los al día, después los por vencer y al final los vencidos, cada grupo por apellido', () => {
    const lista = [
      fila('Alfa, Vera', '2026-11-10'),
      fila('Zeta, Ana', '2026-12-30'),
      fila('Beta, Pablo', '2026-11-25'),
      fila('Bravo, Luz', '2027-03-01'),
      fila('Acosta, Juan', '2026-11-24'),
      fila('Zárate, Vito', '2026-11-01'),
    ];
    expect(nombres(lista.sort(ORDENES.categoria.cmp))).toEqual([
      'Bravo, Luz',
      'Zeta, Ana',
      'Acosta, Juan',
      'Beta, Pablo',
      'Alfa, Vera',
      'Zárate, Vito',
    ]);
  });
});

describe('«Vence primero»', () => {
  it('deja primero los vencidos, después los por vencer y al final los al día', () => {
    const al = fila('Al día, Ana', '2026-12-30');
    const porV = fila('Por vencer, Pablo', '2026-11-25');
    const venc = fila('Vencida, Vera', '2026-11-10');
    expect(nombres([al, porV, venc].sort(ORDENES.vence.cmp))).toEqual(['Vencida, Vera', 'Por vencer, Pablo', 'Al día, Ana']);
  });

  it('entre los vencidos, los que vencieron antes (más atrasados) van arriba', () => {
    const hace1 = fila('Uno, Ana', '2026-11-21');
    const hace9 = fila('Nueve, Beto', '2026-11-13');
    const hace3 = fila('Tres, Carla', '2026-11-19');
    expect(nombres([hace1, hace9, hace3].sort(ORDENES.vence.cmp))).toEqual(['Nueve, Beto', 'Tres, Carla', 'Uno, Ana']);
  });

  it('con el mismo vencimiento se ordena por apellido', () => {
    const b = fila('Zeta, Ana', '2026-11-20');
    const a = fila('Alfa, Ana', '2026-11-20');
    expect(nombres([b, a].sort(ORDENES.vence.cmp))).toEqual(['Alfa, Ana', 'Zeta, Ana']);
  });
});

describe('«Vence más tarde» es el inverso', () => {
  it('deja arriba al que tiene la cuota más lejana', () => {
    const lejos = fila('Lejos, Ana', '2027-03-01');
    const cerca = fila('Cerca, Beto', '2026-11-25');
    const venc = fila('Vencida, Vera', '2026-11-10');
    expect(nombres([cerca, venc, lejos].sort(ORDENES['vence-desc'].cmp))).toEqual(['Lejos, Ana', 'Cerca, Beto', 'Vencida, Vera']);
  });
});

describe('ORDENES', () => {
  it('ordena por apellido con «Apellido, Nombre»', () => {
    const lista = [fila('Traversaro, Nicolás', '2027-01-01'), fila('Álvarez, Delfina', '2027-01-01'), fila('Bianchi, Lucía', '2027-01-01')];
    expect(nombres([...lista].sort(ORDENES.nombre.cmp))).toEqual(['Álvarez, Delfina', 'Bianchi, Lucía', 'Traversaro, Nicolás']);
    expect(nombres([...lista].sort(ORDENES['nombre-desc'].cmp))).toEqual(['Traversaro, Nicolás', 'Bianchi, Lucía', 'Álvarez, Delfina']);
  });

  it('esOrden reconoce solo los ids válidos (los links viejos con ?o=urgencia o ?o=estado vuelven al inicial)', () => {
    expect(esOrden('vence')).toBe(true);
    expect(esOrden('urgencia')).toBe(false);
    expect(esOrden('estado')).toBe(false);
    expect(esOrden(null)).toBe(false);
  });
});
