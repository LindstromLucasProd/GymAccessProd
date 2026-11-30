import { describe, expect, it } from 'vitest';
import type { Exercise, Routine } from '../../data/types';
import { descansando, empezar, estadoEjercicio, reducir, vistaPrevia, type Accion, type WorkoutSession } from './sesion';

const T0 = 1_000_000;

const ej = (name: string, o: Partial<Exercise> = {}): Exercise => ({ id: name, name, sets: 3, reps: 10, kg: 20, ...o });

/** Rutina de ejemplo: 1) solo de 2 series (descanso 120); 2) superserie A1 (rest 0) + A2 (rest 90), 3 series cada uno; 3) otro solo de 1 serie (descanso 60). */
const rutina: Routine = {
  id: 'r1',
  title: 'Día 1',
  exercises: [
    ej('Solo', { sets: 2, rest: 120 }),
    ej('A1', { rest: 0, superset: true }),
    ej('A2', { rest: 90 }),
    ej('Otro', { sets: 1, rest: 60 }),
  ],
};

const iniciar = (r: Routine = rutina): WorkoutSession => {
  const s = empezar(r, null, T0);
  if (!s) throw new Error('la rutina de prueba tiene ejercicios');
  return s;
};
const act = (s: WorkoutSession, a: Accion, t = T0) => reducir(s, a, t);
/** Salta el descanso si lo hay y completa la serie actual. */
const hacer = (s: WorkoutSession, t = T0) => act(act(s, { t: 'saltarDescanso' }, t), { t: 'completar' }, t);

describe('empezar', () => {
  it('null si la rutina no tiene ejercicios', () => {
    expect(empezar({ id: 'x', title: 'Vacía', exercises: [] }, 60, T0)).toBeNull();
  });

  it('arranca en el primer ejercicio, sin series y con formato 2', () => {
    const s = iniciar();
    expect(s).toMatchObject({
      routineId: 'r1',
      title: 'Día 1',
      ex: 0,
      set: 0,
      reps: 10,
      kg: 20,
      restSec: 120,
      restEnd: 0,
      start: T0,
      v: 2,
    });
    expect(s.done).toEqual([[], [], [], []]);
    expect(s.hechoEn).toEqual([[], [], [], []]);
  });

  it('a los ejercicios sin descanso propio les pone el descanso por defecto; los demás lo conservan', () => {
    const r: Routine = { id: 'r2', title: 'Sin descanso', exercises: [ej('X', { sets: 2 }), ej('Y', { sets: 2, rest: 30 })] };
    const s = empezar(r, 75, T0);
    expect(s?.exercises.map((e) => e.rest)).toEqual([75, 30]);
    expect(s?.restSec).toBe(75);
  });

  it('sin descanso por defecto (null) deja el de siempre, 90 s', () => {
    const r: Routine = { id: 'r3', title: 'Sin descanso', exercises: [ej('X', { sets: 2 })] };
    const s = empezar(r, null, T0);
    expect(s?.exercises[0].rest).toBeUndefined();
    expect(s?.restSec).toBe(90);
  });

  it('usa el objetivo de la primera serie cuando la rutina tiene detalle por serie', () => {
    const r: Routine = {
      id: 'r4',
      title: 'Por serie',
      exercises: [
        ej('X', {
          sets: 2,
          perSet: [
            { reps: 12, kg: 10 },
            { reps: 8, kg: 30 },
          ],
        }),
      ],
    };
    expect(empezar(r, null, T0)).toMatchObject({ reps: 12, kg: 10 });
  });
});

describe('completar', () => {
  it('en un ejercicio solo: descanso de 120 s y sigue en el mismo ejercicio', () => {
    const s = act(iniciar(), { t: 'completar' });
    expect(s.done[0]).toEqual([[10, 20]]);
    expect(s.hechoEn?.[0]).toEqual([T0]);
    expect(s.ex).toBe(0);
    expect(s.set).toBe(1);
    expect(s.restSec).toBe(120);
    expect(s.restEnd).toBe(T0 + 120_000);
  });

  it('en A1 pasa a A2 sin descanso', () => {
    let s = act(iniciar(), { t: 'completar' });
    s = hacer(s); // solo, 2da serie: va a A1 con descanso de 120
    expect(s.ex).toBe(1);
    s = act(s, { t: 'saltarDescanso' });
    s = act(s, { t: 'completar' });
    expect(s.ex).toBe(2);
    expect(s.set).toBe(0);
    expect(s.restEnd).toBe(0);
  });

  it('en A2 vuelve a A1 con el descanso de A2 (90 s) si A1 tiene series pendientes', () => {
    let s = act(iniciar(), { t: 'completar' });
    s = hacer(s);
    s = act(s, { t: 'saltarDescanso' });
    s = act(s, { t: 'completar' }); // A1 1ra serie -> A2
    s = act(s, { t: 'completar' }); // A2 1ra serie -> vuelve a A1
    expect(s.ex).toBe(1);
    expect(s.set).toBe(1);
    expect(s.restSec).toBe(90);
    expect(s.restEnd - T0).toBe(90_000);
  });

  it('durante un descanso vigente no cambia nada', () => {
    const s = act(iniciar(), { t: 'completar' });
    expect(act(s, { t: 'completar' }, T0 + 1000)).toEqual(s);
  });

  it('sobre un ejercicio con todas sus series (irA a uno terminado) no cambia nada', () => {
    let s = hacer(iniciar()); // solo: 1ra serie
    s = hacer(s); // solo: 2da serie, queda completo; va a A1
    s = act(s, { t: 'saltarDescanso' });
    s = act(s, { t: 'irA', ex: 0 });
    expect(s.ex).toBe(0);
    expect(s.done[0]).toHaveLength(2);
    expect(act(s, { t: 'completar' })).toEqual(s);
  });

  it('con reps 0 no cambia nada', () => {
    const s = act(iniciar(), { t: 'ajustar', reps: 0 });
    expect(act(s, { t: 'completar' })).toEqual(s);
  });

  it('una sesión vieja con noRest: true descansa al completar (el campo se ignora)', () => {
    const vieja = { ...iniciar(), noRest: true };
    const s = act(vieja, { t: 'completar' });
    expect(s.done[0]).toEqual([[10, 20]]);
    expect(s.restSec).toBe(120);
    expect(s.restEnd).toBe(T0 + 120_000);
  });

  it('con detalle por serie usa el objetivo de cada serie', () => {
    const r: Routine = {
      id: 'r5',
      title: 'Por serie',
      exercises: [
        ej('X', {
          sets: 3,
          rest: 0,
          perSet: [
            { reps: 12, kg: 10 },
            { reps: 10, kg: 15 },
            { reps: 8, kg: 20 },
          ],
        }),
      ],
    };
    let s = iniciar(r);
    s = act(s, { t: 'completar' });
    expect(s).toMatchObject({ set: 1, reps: 10, kg: 15 });
    s = act(s, { t: 'completar' });
    expect(s).toMatchObject({ set: 2, reps: 8, kg: 20 });
  });
});

describe('descanso', () => {
  const conDescanso = () => act(iniciar(), { t: 'completar' }); // restEnd = T0 + 120 s

  it('+15 y -15 mueven el descanso restante y restSec no baja', () => {
    const s = conDescanso();
    const mas = act(s, { t: 'descanso', delta: 15 }, T0 + 1000);
    expect(mas.restEnd - (T0 + 1000)).toBe(134_000);
    expect(mas.restSec).toBe(134);
    const menos = act(mas, { t: 'descanso', delta: -15 }, T0 + 1000);
    expect(menos.restEnd - (T0 + 1000)).toBe(119_000);
    expect(menos.restSec).toBe(134);
  });

  it('nunca baja de 0 ni pasa de 600 s', () => {
    const s = conDescanso();
    expect(act(s, { t: 'descanso', delta: -9999 })).toMatchObject({ restEnd: 0 });
    expect(act(s, { t: 'descanso', delta: 9999 }).restEnd - T0).toBe(600_000);
  });

  it('fijar 180 s deja ese descanso, y fijar nunca pasa de 600', () => {
    const s = conDescanso();
    const f = act(s, { t: 'descanso', fijar: 180 });
    expect(f.restEnd - T0).toBe(180_000);
    expect(f.restSec).toBe(180);
    expect(act(s, { t: 'descanso', fijar: 9999 }).restEnd - T0).toBe(600_000);
  });

  it('sin descanso vigente no hace nada', () => {
    const s = iniciar();
    expect(act(s, { t: 'descanso', delta: 15 })).toEqual(s);
  });

  it('saltarDescanso lo termina', () => {
    const s = act(conDescanso(), { t: 'saltarDescanso' });
    expect(s.restEnd).toBe(0);
    expect(descansando(s, T0)).toBe(false);
  });

  it('descansando respeta el reloj', () => {
    const s = conDescanso();
    expect(descansando(s, T0 + 1000)).toBe(true);
    expect(descansando(s, T0 + 120_000)).toBe(false);
  });
});

describe('irA', () => {
  it('al 3 desde el 1 y, al terminarlo, vuelve al primer ejercicio con series pendientes', () => {
    let s = act(iniciar(), { t: 'irA', ex: 3 });
    expect(s).toMatchObject({ ex: 3, set: 0, reps: 10, kg: 20 });
    s = act(s, { t: 'completar' });
    expect(s.ex).toBe(0);
    expect(s.set).toBe(0);
    expect(s.restSec).toBe(60);
    expect(s.restEnd - T0).toBe(60_000);
  });

  it('a un ejercicio del bloque con series pendientes va a ese; si el ejercicio está completo va al primero del bloque con pendientes', () => {
    // A1 con una serie hecha y A2 completo (sesión armada a mano, como una vieja).
    const base = iniciar();
    const s: WorkoutSession = {
      ...base,
      done: [
        [],
        [[10, 20]],
        [
          [10, 20],
          [10, 20],
          [10, 20],
        ],
        [],
      ],
    };
    expect(act(s, { t: 'irA', ex: 2 })).toMatchObject({ ex: 1, set: 1 });
    expect(act(s, { t: 'irA', ex: 1 })).toMatchObject({ ex: 1, set: 1 });
  });

  it('no toca el descanso', () => {
    const s = act(iniciar(), { t: 'completar' });
    expect(act(s, { t: 'irA', ex: 3 })).toMatchObject({ restEnd: s.restEnd, restSec: s.restSec });
  });

  it('un índice inválido no hace nada', () => {
    const s = iniciar();
    expect(act(s, { t: 'irA', ex: 9 })).toEqual(s);
  });
});

describe('deshacer', () => {
  it('saca la serie más reciente por tiempo, aunque el alumno esté en otro ejercicio, y vuelve ahí con sus valores', () => {
    let s = act(iniciar(), { t: 'ajustar', reps: 8, kg: 40 });
    s = act(s, { t: 'completar' }, T0 + 1000); // solo 1ra: 8 x 40
    s = act(s, { t: 'ajustar', reps: 6, kg: 45 }, T0 + 1000);
    s = act(s, { t: 'saltarDescanso' }, T0 + 1000);
    s = act(s, { t: 'completar' }, T0 + 2000); // solo 2da: 6 x 45 -> va a A1 con descanso
    s = act(s, { t: 'saltarDescanso' }, T0 + 2000);
    s = act(s, { t: 'completar' }, T0 + 3000); // A1 1ra: 10 x 20 -> va a A2 sin descanso
    s = act(s, { t: 'irA', ex: 0 }, T0 + 3000); // solo ya está completo: se queda en solo
    expect(s.ex).toBe(0);

    s = act(s, { t: 'deshacer' }, T0 + 3000);
    expect(s.done[1]).toEqual([]);
    expect(s).toMatchObject({ ex: 1, set: 0, reps: 10, kg: 20, restEnd: 0 });

    s = act(s, { t: 'deshacer' }, T0 + 3000);
    expect(s.done[0]).toEqual([[8, 40]]);
    expect(s).toMatchObject({ ex: 0, set: 1, reps: 6, kg: 45 });
  });

  it('sin series hechas no hace nada', () => {
    const s = iniciar();
    expect(act(s, { t: 'deshacer' })).toEqual(s);
  });

  it('con la sesión terminada no cambia nada, esté guardada o no', () => {
    let s = iniciar();
    for (let i = 0; i < 9; i++) s = hacer(s, T0 + i * 1000);
    const fin = s.finished;
    if (!fin) throw new Error('la sesión debería estar terminada');
    expect(fin.saved).toBe(false);
    expect(act(s, { t: 'deshacer' })).toEqual(s);
    const guardada: WorkoutSession = { ...s, finished: { ...fin, saved: true } };
    expect(act(guardada, { t: 'deshacer' })).toEqual(guardada);
  });

  it('una sesión vieja (sin hechoEn ni v) se puede deshacer', () => {
    const vieja: WorkoutSession = {
      routineId: 'r1',
      title: 'Día 1',
      exercises: rutina.exercises,
      ex: 0,
      set: 1,
      reps: 10,
      kg: 20,
      done: [[[10, 20]], [[9, 18]], [], []],
      restSec: 120,
      restEnd: 0,
      start: T0,
    };
    const s = act(vieja, { t: 'deshacer' });
    expect(s.done).toEqual([[[10, 20]], [], [], []]);
    expect(s).toMatchObject({ ex: 1, set: 0, reps: 9, kg: 18 });
    expect(s.v).toBe(2);
  });
});

describe('corregir', () => {
  it('cambia reps y kg de una serie hecha sin mover el ejercicio ni el descanso', () => {
    const s = act(iniciar(), { t: 'completar' });
    const c = act(s, { t: 'corregir', ex: 0, k: 0, reps: 12, kg: 30 });
    expect(c.done[0]).toEqual([[12, 30]]);
    expect(c.ex).toBe(s.ex);
    expect(c.set).toBe(s.set);
    expect(c.restEnd).toBe(s.restEnd);
  });

  it('índices inválidos no hacen nada', () => {
    const s = act(iniciar(), { t: 'completar' });
    expect(act(s, { t: 'corregir', ex: 0, k: 5, reps: 1 })).toEqual(s);
    expect(act(s, { t: 'corregir', ex: 3, k: 0, reps: 1 })).toEqual(s);
  });
});

describe('ajustar', () => {
  it('reps entero entre 0 y 999; kg entre 0 y 2000', () => {
    const s = iniciar();
    expect(act(s, { t: 'ajustar', reps: 1500, kg: -5 })).toMatchObject({ reps: 999, kg: 0 });
    expect(act(s, { t: 'ajustar', reps: 7.6, kg: 2500 })).toMatchObject({ reps: 8, kg: 2000 });
  });
});

describe('terminar', () => {
  it('sin series hechas no hace nada', () => {
    const s = iniciar();
    expect(act(s, { t: 'terminar' })).toEqual(s);
  });

  it('con series hechas cierra la sesión con lo que hubo', () => {
    let s = act(iniciar(), { t: 'completar' });
    s = act(s, { t: 'terminar' }, T0 + 5 * 60_000);
    expect(s.finished).toMatchObject({ at: T0 + 5 * 60_000, sets: 1, volume: 200, minutes: 5, saved: false });
    expect(s.finished?.items).toEqual([{ name: 'Solo', sets: [[10, 20]] }]);
    expect(s.restEnd).toBe(0);
  });
});

describe('fin natural', () => {
  it('al hacer la última serie queda el resumen con series, volumen e ítems', () => {
    let s = iniciar();
    // Solo 2 + A1 3 + A2 3 + Otro 1 = 9 series, de 10 x 20 = 200 cada una.
    for (let i = 0; i < 8; i++) s = hacer(s, T0 + i * 1000);
    expect(s.finished).toBeUndefined();
    s = hacer(s, T0 + 30 * 60_000);
    expect(s.finished).toMatchObject({ at: T0 + 30 * 60_000, sets: 9, volume: 1800, minutes: 30, saved: false });
    expect(s.finished?.items.map((it) => [it.name, it.sets.length])).toEqual([
      ['Solo', 2],
      ['A1', 3],
      ['A2', 3],
      ['Otro', 1],
    ]);
    expect(s.restEnd).toBe(0);
  });

  it('con el resumen terminado no hay más acciones, ni siquiera deshacer', () => {
    let s = iniciar();
    for (let i = 0; i < 9; i++) s = hacer(s, T0 + i * 1000);
    expect(act(s, { t: 'completar' })).toEqual(s);
    expect(act(s, { t: 'irA', ex: 1 })).toEqual(s);
    expect(act(s, { t: 'deshacer' })).toEqual(s);
    expect(act(s, { t: 'deshacer' }).finished).toBeDefined();
  });
});

describe('vistaPrevia', () => {
  it('en un ejercicio solo dice que descansa 120 s y sigue en el mismo', () => {
    expect(vistaPrevia(iniciar())).toEqual({ fin: false, ex: 0, descansa: true, segundos: 120, completo: false });
  });

  it('coincide con lo que hace completar', () => {
    const s = iniciar();
    const v = vistaPrevia(s);
    const c = act(s, { t: 'completar' });
    expect(c.ex).toBe(v.ex);
    expect(c.restEnd - T0).toBe(v.segundos * 1000);
  });

  it('dentro de la superserie no descansa', () => {
    let s = act(iniciar(), { t: 'completar' });
    s = act(s, { t: 'saltarDescanso' });
    s = act(s, { t: 'completar' }); // ahora en A1 con descanso
    s = act(s, { t: 'saltarDescanso' });
    expect(vistaPrevia(s)).toEqual({ fin: false, ex: 2, descansa: false, segundos: 0, completo: false });
  });

  it('en la última serie dice que termina', () => {
    let s = iniciar();
    for (let i = 0; i < 8; i++) s = hacer(s, T0 + i * 1000);
    expect(vistaPrevia(s)).toEqual({ fin: true, ex: 3, descansa: false, segundos: 0, completo: false });
  });

  it('con el ejercicio actual completo, apunta al primer pendiente desde arriba', () => {
    // Solo (2 series) queda hecho; se vuelve a él desde la lista. Pendiente: A1 (índice 1).
    let s = hacer(hacer(iniciar()));
    s = act(s, { t: 'irA', ex: 0 });
    expect(vistaPrevia(s)).toEqual({ fin: false, ex: 1, descansa: false, segundos: 0, completo: true });
  });

  it('con el ejercicio actual completo y nada pendiente, dice que termina', () => {
    const base = iniciar();
    const s: WorkoutSession = {
      ...base,
      ex: 0,
      done: rutina.exercises.map((e) => Array.from({ length: e.sets }, () => [10, 20] as [number, number])),
    };
    expect(vistaPrevia(s)).toEqual({ fin: true, ex: 0, descansa: false, segundos: 0, completo: true });
  });

  it('ignora el descanso vigente', () => {
    const s = act(iniciar(), { t: 'completar' });
    expect(vistaPrevia(s)).toMatchObject({ descansa: true, segundos: 120 });
  });
});

describe('estadoEjercicio', () => {
  it('pendiente, medias y hecho según las series', () => {
    let s = iniciar();
    expect(estadoEjercicio(s, 0)).toBe('pendiente');
    s = act(s, { t: 'completar' });
    expect(estadoEjercicio(s, 0)).toBe('medias');
    s = hacer(s);
    expect(estadoEjercicio(s, 0)).toBe('hecho');
  });
});

describe('reducir no muta la entrada', () => {
  it('ninguna acción cambia la sesión que recibe', () => {
    const s = act(iniciar(), { t: 'completar' });
    const copia = structuredClone(s);
    const acciones: Accion[] = [
      { t: 'completar' },
      { t: 'deshacer' },
      { t: 'corregir', ex: 0, k: 0, reps: 3 },
      { t: 'irA', ex: 2 },
      { t: 'ajustar', reps: 4 },
      { t: 'descanso', delta: 15 },
      { t: 'saltarDescanso' },
      { t: 'terminar' },
    ];
    for (const a of acciones) act(s, a, T0 + 1000);
    expect(s).toEqual(copia);
  });
});
