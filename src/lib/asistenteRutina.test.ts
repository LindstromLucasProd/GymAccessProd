import { describe, expect, it } from 'vitest';
import type { Exercise } from '../data/types';
import { ejercicioDesdeBase, ejercicioHaciaBase } from './mapeo';
import {
  MAX_SETS,
  agregarSerie,
  cambiarSerie,
  chequeos,
  ejercicioNuevo,
  errorParaPublicar,
  etiquetasSuperserie,
  minutosRutina,
  mover,
  normalizarSuperseries,
  quitarSerie,
  resumenSeries,
  seriesDe,
  seriesIguales,
  siguienteTipo,
  totalSeries,
} from './asistenteRutina';

const ej = (name: string, extra: Partial<Exercise> = {}): Exercise => ({ ...ejercicioNuevo(name), ...extra });

describe('ejercicios nuevos', () => {
  it('arrancan con 3 series normales de 10 repeticiones', () => {
    const e = ejercicioNuevo('Press de banca con barra');
    expect(seriesDe(e)).toEqual([
      { reps: 10, kg: 0 },
      { reps: 10, kg: 0 },
      { reps: 10, kg: 0 },
    ]);
    expect(e).toMatchObject({ sets: 3, reps: 10, kg: 0, rest: 90 });
  });
  it('el cardio arranca con una sola serie', () => {
    expect(seriesDe(ejercicioNuevo('Bicicleta fija'))).toHaveLength(1);
  });
  it('un ejercicio propio (que no está en la biblioteca) también sirve', () => {
    expect(ejercicioNuevo('  Mi ejercicio raro ').name).toBe('Mi ejercicio raro');
  });
});

describe('series', () => {
  const base = conBase();
  function conBase() {
    return cambiarSerie(ejercicioNuevo('Press de banca con barra'), 0, { kg: 60, reps: 8 });
  }
  it('una serie de calentamiento entra al principio con la mitad del peso', () => {
    const e = agregarSerie(base, 'warm');
    expect(seriesDe(e)[0]).toEqual({ reps: 12, kg: 0, tipo: 'warm' });
    const pesado = agregarSerie(cambiarSerie(base, 2, { kg: 60 }), 'warm');
    expect(seriesDe(pesado)[0]).toMatchObject({ kg: 30, tipo: 'warm' });
    expect(pesado.sets).toBe(4);
  });
  it('una serie de descarga entra al final con el 70 % del peso', () => {
    const e = agregarSerie(cambiarSerie(base, 2, { kg: 60, reps: 8 }), 'drop');
    expect(seriesDe(e).at(-1)).toEqual({ reps: 12, kg: 42.5, tipo: 'drop' });
  });
  it('una serie normal copia la última', () => {
    const e = agregarSerie(cambiarSerie(base, 2, { kg: 65, reps: 6 }), 'normal');
    expect(seriesDe(e).at(-1)).toEqual({ reps: 6, kg: 65 });
  });
  it('no pasa del máximo de series', () => {
    let e = base;
    for (let i = 0; i < 15; i++) e = agregarSerie(e, 'normal');
    expect(seriesDe(e)).toHaveLength(MAX_SETS);
    expect(agregarSerie(e, 'warm').sets).toBe(MAX_SETS);
  });
  it('el tipo da la vuelta: normal → calentamiento → descarga → normal', () => {
    expect(siguienteTipo(undefined)).toBe('warm');
    expect(siguienteTipo('warm')).toBe('drop');
    expect(siguienteTipo('drop')).toBeUndefined();
    const e = cambiarSerie(base, 1, { tipo: 'drop' });
    expect(seriesDe(e)[1].tipo).toBe('drop');
    expect(seriesDe(cambiarSerie(e, 1, { tipo: undefined }))[1]).not.toHaveProperty('tipo');
  });
  it('siempre queda al menos una serie', () => {
    const una = quitarSerie(quitarSerie(quitarSerie(base, 0), 0), 0);
    expect(seriesDe(una)).toHaveLength(1);
    expect(una.sets).toBe(1);
  });
  it('el resumen del ejercicio sigue a la primera serie', () => {
    const e = agregarSerie(cambiarSerie(base, 0, { kg: 60, reps: 8 }), 'warm');
    expect(e).toMatchObject({ sets: 4, reps: 12, kg: 0 });
  });
});

describe('superseries', () => {
  const lista = [ej('A', { superset: true }), ej('B', { superset: true }), ej('C'), ej('D', { superset: true }), ej('E')];
  it('se etiquetan A1, A2, A3 y B1, B2', () => {
    expect(etiquetasSuperserie(lista)).toEqual({ 0: 'A1', 1: 'A2', 2: 'A3', 3: 'B1', 4: 'B2' });
  });
  it('el último ejercicio no puede quedar enlazado', () => {
    const l = [ej('A'), ej('B', { superset: true })];
    expect(etiquetasSuperserie(l)).toEqual({});
    expect(normalizarSuperseries(l)[1].superset).toBe(false);
  });
  it('al mover un ejercicio enlazado al final se desenlaza', () => {
    const l = mover([ej('A', { superset: true }), ej('B')], 0, 1);
    expect(l.map((e) => e.name)).toEqual(['B', 'A']);
    expect(l[1].superset).toBe(false);
  });
  it('mover fuera de la lista no hace nada', () => {
    const l = [ej('A'), ej('B')];
    expect(mover(l, 0, -1)).toBe(l);
    expect(mover(l, 1, 2)).toBe(l);
  });
});

describe('totales y revisión', () => {
  const press = agregarSerie(ejercicioNuevo('Press de banca con barra'), 'warm');
  it('cuenta series (sin cardio) y estima los minutos', () => {
    const l = [press, ejercicioNuevo('Bicicleta fija')];
    expect(totalSeries(l)).toBe(4);
    // press: 1 calentamiento (70 s) + 3 normales (130 s c/u) = 460 s; bici: 10 min = 600 s → 1060 s ≈ 18 min
    expect(minutosRutina(l)).toBe(18);
  });
  it('el resumen cuenta las series con su tipo', () => {
    let e = cambiarSerie(ejercicioNuevo('Press de banca con barra'), 0, { kg: 20, reps: 15, tipo: 'warm' });
    e = cambiarSerie(e, 1, { kg: 60, reps: 8 });
    expect(resumenSeries(e)).toBe('3 series: 15 × 20 kg (calent.) · 8 × 60 kg · 10');
    expect(resumenSeries(ejercicioNuevo('Bicicleta fija'))).toBe('1 serie: 10 min');
  });
  it('avisa qué falta para publicar', () => {
    expect(chequeos('', []).map((c) => c.ok)).toEqual([false, false]);
    expect(chequeos('Pierna', [press]).map((c) => c.texto)).toEqual(['Tiene nombre', '1 ejercicio']);
    expect(errorParaPublicar('', [press])).toBe('Poné un nombre a la rutina');
    expect(errorParaPublicar('Pierna', [])).toBe('Agregá al menos un ejercicio');
    expect(errorParaPublicar('Pierna', [{ ...press, name: ' ' }])).toBe('Hay un ejercicio sin nombre');
    expect(errorParaPublicar('Pierna', [press])).toBeNull();
  });
});

describe('guardado', () => {
  it('el tipo de serie, la superserie y la nota viajan a la base y vuelven iguales', () => {
    let e = ej('Press de banca con barra', { superset: true, note: ' Bajá la barra en 2–3 segundos ', rest: 120 });
    e = cambiarSerie(e, 0, { kg: 20, reps: 15, tipo: 'warm' });
    e = cambiarSerie(e, 2, { tipo: 'drop' });
    const base = ejercicioHaciaBase(e);
    expect(base).toMatchObject({ superserie: true, nota: 'Bajá la barra en 2–3 segundos', descanso: 120 });
    expect(base.detalle?.map((d) => d.tipo)).toEqual(['warm', undefined, 'drop']);
    const vuelta = ejercicioDesdeBase(base);
    expect(vuelta.perSet?.map((s) => s.tipo)).toEqual(['warm', undefined, 'drop']);
    expect(vuelta).toMatchObject({ superset: true, note: 'Bajá la barra en 2–3 segundos', rest: 120, sets: 3 });
  });
  it('una rutina de antes (sin tipo, superserie ni nota) queda igual', () => {
    const vieja = ejercicioDesdeBase({ id: 'a', nombre: 'X', series: 3, reps: 10, kg: 20 });
    expect(vieja).not.toHaveProperty('superset');
    expect(vieja).not.toHaveProperty('note');
    expect(ejercicioHaciaBase(vieja)).not.toHaveProperty('superserie');
  });
  it('un tipo inventado se ignora', () => {
    const e = ejercicioDesdeBase({ id: 'a', nombre: 'X', series: 1, reps: 1, kg: 1, detalle: [{ reps: 5, kg: 5, tipo: 'explosiva' }] });
    expect(e.perSet?.[0]).toEqual({ reps: 5, kg: 5 });
  });
});

describe('seriesIguales', () => {
  it('una lista de series iguales cuenta como un solo objetivo', () => {
    expect(seriesIguales(ejercicioNuevo('X'))).toBe(true);
    expect(seriesIguales(ej('X', { perSet: undefined }))).toBe(true);
  });
  it('cambiar reps, kg o tipo de una serie las vuelve distintas', () => {
    const e = ejercicioNuevo('X');
    expect(seriesIguales(cambiarSerie(e, 1, { reps: 8 }))).toBe(false);
    expect(seriesIguales(cambiarSerie(e, 1, { kg: 20 }))).toBe(false);
    expect(seriesIguales(cambiarSerie(e, 0, { tipo: 'warm' }))).toBe(false);
  });
});
