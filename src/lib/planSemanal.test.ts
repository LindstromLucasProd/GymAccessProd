import { describe, expect, it } from 'vitest';
import type { Routine } from '../data/types';
import { diaNuevo, filaNueva, planNuevo } from './planRutina';
import {
  avisosSemana,
  cambiarModo,
  cambiosEntre,
  diaVacio,
  generoDe,
  indiceDia,
  lunesDe,
  normalizarSemana,
  planDeSemana,
  poner,
  quitar,
  rutinaDeSesion,
  semanaVacia,
  sesionPara,
  sesionesDe,
  type FilaSemana,
  type Semana,
} from './planSemanal';

const S = (rutina: string, dia = 0) => ({ rutina, dia });

describe('semanas', () => {
  it('el lunes de cada día (la semana va de lunes a domingo)', () => {
    expect(lunesDe('2026-11-21')).toBe('2026-11-16'); // sábado
    expect(lunesDe('2026-11-16')).toBe('2026-11-16'); // lunes
    expect(lunesDe('2026-11-22')).toBe('2026-11-16'); // domingo
    expect(indiceDia('2026-11-16')).toBe(0);
    expect(indiceDia('2026-11-22')).toBe(6);
  });
  it('una semana sin plan propio usa la última anterior con «repetir»', () => {
    const a = poner(semanaVacia(), 0, 'todos', { tipo: 'sesion', sesion: S('A') });
    const b = poner(semanaVacia(), 0, 'todos', { tipo: 'sesion', sesion: S('B') });
    const filas: FilaSemana[] = [
      { semana: '2026-11-02', borrador: a, publicado: a, repetir: true },
      { semana: '2026-11-09', borrador: b, publicado: null, repetir: false },
    ];
    // la del 9 no se repite y no está publicada: para los alumnos, la del 16 sigue con la del 2
    expect(planDeSemana(filas, '2026-11-16', 'publicado').plan[0].todos).toEqual(S('A'));
    expect(planDeSemana(filas, '2026-11-16', 'publicado').desde).toBe('2026-11-02');
    // el borrador de la del 9 es el suyo
    expect(planDeSemana(filas, '2026-11-09', 'borrador').plan[0].todos).toEqual(S('B'));
    // antes de la primera no hay nada
    expect(planDeSemana(filas, '2026-10-26', 'publicado').desde).toBeNull();
  });
  it('lo que devuelve es una copia (editarla no toca lo guardado)', () => {
    const a = poner(semanaVacia(), 0, 'todos', { tipo: 'sesion', sesion: S('A') });
    const filas: FilaSemana[] = [{ semana: '2026-11-16', borrador: a, publicado: a, repetir: true }];
    const p = planDeSemana(filas, '2026-11-16', 'borrador').plan;
    p[0].todos!.rutina = 'Z';
    expect(a[0].todos!.rutina).toBe('A');
  });
});

describe('armar la semana', () => {
  it('poner una sesión, moverla de día y quitarla', () => {
    let s = poner(semanaVacia(), 0, 'todos', { tipo: 'sesion', sesion: S('A') });
    s = poner(s, 3, 'todos', { tipo: 'mover', sesion: S('A'), dia: 0, hueco: 'todos' });
    expect(s[0].todos).toBeNull();
    expect(s[3].todos).toEqual(S('A'));
    expect(quitar(s, 3, 'todos')[3].todos).toBeNull();
  });
  it('descanso y cerrado reemplazan el día; una sesión sobre un día de descanso lo vuelve normal', () => {
    let s = poner(semanaVacia(), 2, 'todos', { tipo: 'descanso' });
    expect(s[2]).toEqual(diaVacio('descanso'));
    s = poner(s, 2, 'h', { tipo: 'sesion', sesion: S('A') });
    expect(s[2]).toEqual(diaVacio('todos', S('A')));
  });
  it('pasar a «por género» copia la sesión a los dos y volver no la pierde', () => {
    let s = poner(semanaVacia(), 1, 'todos', { tipo: 'sesion', sesion: S('A') });
    s = cambiarModo(s, 1, 'genero');
    expect(s[1]).toEqual(diaVacio('genero', S('A'), S('A'), S('A')));
    s = poner(s, 1, 'm', { tipo: 'sesion', sesion: S('B') });
    s = cambiarModo(s, 1, 'todos');
    expect(s[1]).toEqual(diaVacio('todos', S('A')));
  });
  it('cuenta los días cambiados', () => {
    const a = semanaVacia();
    const b = poner(poner(a, 0, 'todos', { tipo: 'sesion', sesion: S('A') }), 6, 'todos', { tipo: 'cerrado' });
    expect(cambiosEntre(a, b)).toBe(2);
    expect(cambiosEntre(b, b)).toBe(0);
  });
  it('avisa días vacíos y géneros sin sesión', () => {
    const s: Semana = semanaVacia().map(() => diaVacio('todos', S('A')));
    s[0] = diaVacio('todos');
    s[4] = diaVacio('genero', null, S('A'), null);
    s[6] = diaVacio('descanso');
    expect(avisosSemana(s)).toEqual(['Lunes sin rutina', 'Viernes: falta Mujeres', 'Viernes: sin rutina para alumnos sin género']);
  });
});

describe('qué ve cada alumno', () => {
  const d = diaVacio('genero', S('T'), S('H'), S('M'));
  it('por género, y sin género recibe la de «todos»', () => {
    expect(sesionPara(d, 'h')).toEqual(S('H'));
    expect(sesionPara(d, 'm')).toEqual(S('M'));
    expect(sesionPara(d, null)).toEqual(S('T'));
    expect(sesionPara(diaVacio('todos', S('T')), 'm')).toEqual(S('T'));
    expect(sesionPara(diaVacio('descanso'), 'h')).toBeNull();
  });
  it('el género sale de lo que cargó el alumno', () => {
    expect([generoDe('masculino'), generoDe('femenino'), generoDe('otro'), generoDe(null)]).toEqual(['h', 'm', null, null]);
  });
});

describe('sesiones de la biblioteca', () => {
  const plan = planNuevo();
  plan.estado = 'publicada';
  plan.dias = [
    { ...diaNuevo('Torso'), bloques: { ...diaNuevo().bloques, principal: [filaNueva('press_banca'), filaNueva('remo_barra')] } },
    diaNuevo('Vacío'),
    { ...diaNuevo('Pierna'), bloques: { ...diaNuevo().bloques, principal: [filaNueva('sentadilla')] } },
  ];
  const rutinas: Routine[] = [
    { id: 'p', title: 'Hipertrofia', exercises: [{ id: 'x', name: 'Press', sets: 3, reps: 10, kg: 0 }], plan },
    { id: 'v', title: 'Vieja', exercises: [{ id: 'y', name: 'Sentadilla', sets: 4, reps: 8, kg: 50, rest: 120 }] },
    { id: 'b', title: 'Sin publicar', exercises: [], plan: { ...planNuevo(), estado: 'borrador' } },
  ];
  it('cada día con ejercicios es una sesión; las viejas son una sola; las nunca publicadas no aparecen', () => {
    const s = sesionesDe(rutinas);
    expect(s.map((x) => `${x.rutina}/${x.nombre}/${x.ejercicios}`)).toEqual([
      'Hipertrofia/Torso/2',
      'Hipertrofia/Pierna/1',
      'Vieja/Rutina completa/1',
    ]);
    expect(s[1].sesion).toEqual(S('p', 2));
    expect(s[2].minutos).toBe(Math.round((4 * (35 + 120)) / 60));
  });
  it('la rutina que entrena el alumno es el día elegido', () => {
    const r = rutinaDeSesion(rutinas[0], 2);
    expect(r.title).toBe('Hipertrofia · Pierna');
    expect(r.exercises.map((e) => e.name)).toEqual(['Sentadilla con barra']);
    expect(rutinaDeSesion(rutinas[1], 0)).toBe(rutinas[1]);
  });
});

describe('normalizarSemana', () => {
  it('siempre 7 días válidos', () => {
    expect(normalizarSemana(null)).toHaveLength(7);
    const s = normalizarSemana([
      { modo: 'genero', todos: { rutina: 'a', dia: 9 }, h: { rutina: 5 }, m: { rutina: 'm', dia: 1 } },
      { modo: 'raro' },
      { modo: 'cerrado', todos: { rutina: 'x' } },
    ]);
    expect(s[0]).toEqual(diaVacio('genero', { rutina: 'a', dia: 0 }, null, { rutina: 'm', dia: 1 }));
    expect(s[1]).toEqual(diaVacio('todos'));
    expect(s[2]).toEqual(diaVacio('cerrado'));
  });
});
