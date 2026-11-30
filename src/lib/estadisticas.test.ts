import { describe, expect, it } from 'vitest';
import type { Entry, Member } from '../data/types';
import {
  cambioPorcentual,
  diaMasConcurrido,
  ejeHoras,
  frecuenciaSemanal,
  personasDistintas,
  promedioPorHora,
  promedioVisitas,
  sinVenir,
  ultimosDias,
  visitasPorDia,
} from './estadisticas';

/** Un ingreso de `dni` el día `k` a las `h` (hora de Argentina, UTC−3). */
const ing = (k: string, h: number, dni: string, result: Entry['result'] = 'ok'): Entry => {
  const [y, m, d] = k.split('-').map(Number);
  return { id: `${k}-${h}-${dni}-${result}`, dni, at: Date.UTC(y, m - 1, d, h + 3, 0), result };
};
const HOY = '2026-11-24'; // martes

describe('visitas por día', () => {
  const dias = ultimosDias(HOY, 3); // 22, 23 y 24
  it('cuenta personas distintas por día y solo los ingresos que entraron', () => {
    const e = [
      ing('2026-11-22', 9, 'a'),
      ing('2026-11-22', 18, 'a'),
      ing('2026-11-22', 18, 'b'),
      ing('2026-11-23', 10, 'c', 'no'),
      ing('2026-11-24', 8, 'a'),
    ];
    expect(visitasPorDia(e, dias)).toEqual([2, 0, 1]);
  });
  it('el promedio no cuenta hoy (día incompleto), salvo que sea el único', () => {
    expect(promedioVisitas([4, 6, 1], dias, HOY)).toBe(5);
    expect(promedioVisitas([3], [HOY], HOY)).toBe(3);
  });
  it('ultimosDias da n días terminando en hoy', () => {
    expect(ultimosDias(HOY, 3)).toEqual(['2026-11-22', '2026-11-23', '2026-11-24']);
  });
});

describe('cambio contra el período anterior', () => {
  it('es el porcentaje redondeado, positivo o negativo', () => {
    expect(cambioPorcentual(55, 50)).toBe(10);
    expect(cambioPorcentual(45, 50)).toBe(-10);
    expect(cambioPorcentual(50, 50)).toBe(0);
  });
  it('sin dato anterior no hay cambio que mostrar', () => {
    expect(cambioPorcentual(10, 0)).toBeNull();
  });
  it('personas distintas cuenta una vez a cada una en todo el período', () => {
    const e = [ing('2026-11-22', 9, 'a'), ing('2026-11-23', 9, 'a'), ing('2026-11-23', 9, 'b'), ing('2026-11-20', 9, 'z')];
    expect(personasDistintas(e, ultimosDias(HOY, 3))).toBe(2);
  });
});

describe('día más concurrido', () => {
  it('es el día de la semana con más visitas en promedio, sin contar hoy', () => {
    const dias = ultimosDias('2026-11-24', 8); // 17 (mar) … 24 (mar)
    const porDia = [10, 2, 3, 4, 5, 6, 7, 99]; // el 24 (hoy, martes) no cuenta
    expect(diaMasConcurrido(porDia, dias, HOY)).toEqual({ dia: 2, promedio: 10 });
  });
  it('sin visitas no hay día', () => {
    expect(diaMasConcurrido([0, 0], ultimosDias(HOY, 2), HOY)).toBeNull();
  });
});

describe('personas por hora', () => {
  const dias = ultimosDias(HOY, 8); // del 17 al 24
  const e = [
    ing('2026-11-17', 19, 'a'), // martes
    ing('2026-11-17', 19, 'a'), // misma persona, misma hora: cuenta una vez
    ing('2026-11-17', 19, 'b'),
    ing('2026-11-18', 19, 'c'), // miércoles
    ing('2026-11-24', 19, 'd'), // hoy: no cuenta
  ];
  it('promedia sobre todos los días completos', () => {
    const p = promedioPorHora(e, dias, HOY, [18, 19], null);
    expect(p[0]).toBe(0);
    expect(p[1]).toBeCloseTo(3 / 7, 5);
  });
  it('con un día de la semana promedia solo esos días', () => {
    const p = promedioPorHora(e, dias, HOY, [19], 2); // martes: el 17 (el 24 es hoy)
    expect(p[0]).toBe(2);
    expect(promedioPorHora(e, dias, HOY, [19], 3)[0]).toBe(1); // miércoles: el 18
  });
  it('un día de la semana sin datos da ceros', () => {
    expect(promedioPorHora(e, ultimosDias(HOY, 2), HOY, [19], 5)).toEqual([0]);
  });
  it('el eje es de 8 a 22 h y se estira si alguien entró fuera de ese horario', () => {
    expect(ejeHoras([])).toHaveLength(15);
    expect(ejeHoras([ing('2026-11-17', 6, 'a')])[0]).toBe(6);
    expect(ejeHoras([ing('2026-11-17', 23, 'a')]).at(-1)).toBe(23);
  });
});

describe('cuántas veces vienen por semana', () => {
  const dias = ultimosDias(HOY, 14); // 2 semanas
  const dia = (n: number) => dias[n];
  const e = [
    // «a» vino 10 días en 2 semanas = 5 por semana
    ...Array.from({ length: 10 }, (_, i) => ing(dia(i), 9, 'a')),
    // «b» vino 6 días = 3 por semana
    ...Array.from({ length: 6 }, (_, i) => ing(dia(i), 9, 'b')),
    // «c» vino 2 días = 1 por semana
    ing(dia(0), 9, 'c'),
    ing(dia(1), 9, 'c'),
    // «d» vino 1 día = menos de 1 por semana
    ing(dia(0), 9, 'd'),
    // «e» fue rechazado: no cuenta
    ing(dia(0), 9, 'e', 'no'),
  ];
  it('reparte a las personas en cuatro tramos', () => {
    expect(frecuenciaSemanal(e, dias).map((t) => [t.id, t.personas])).toEqual([
      ['cinco', 1],
      ['tres', 1],
      ['uno', 1],
      ['menos', 1],
    ]);
  });
  it('varios ingresos el mismo día cuentan como un día', () => {
    const doble = [ing(dia(0), 9, 'a'), ing(dia(0), 18, 'a')];
    expect(frecuenciaSemanal(doble, dias).find((t) => t.id === 'menos')?.personas).toBe(1);
  });
});

describe('sin venir hace 14+ días', () => {
  const alumno = (dni: string): Member => ({ dni, name: dni, plan: 'mensual', paidUntil: '2026-12-31', joined: '2026-01-01' }) as Member;
  const ms = [alumno('1'), alumno('2'), alumno('3')];
  const e = [ing('2026-11-20', 9, '1'), ing('2026-11-02', 9, '2')];
  it('son los de cuota vigente que no entraron en 14 días', () => {
    expect(sinVenir(ms, e, HOY, () => true).map((m) => m.dni)).toEqual(['2', '3']);
  });
  it('los de cuota vencida no cuentan', () => {
    expect(sinVenir(ms, e, HOY, (m) => m.dni !== '3').map((m) => m.dni)).toEqual(['2']);
  });
  it('los ingresos rechazados no cuentan como haber venido', () => {
    expect(sinVenir(ms, [ing('2026-11-23', 9, '3', 'no')], HOY, () => true).map((m) => m.dni)).toEqual(['1', '2', '3']);
  });
});
