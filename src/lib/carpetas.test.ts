import { describe, expect, it } from 'vitest';
import type { Folder, Routine } from '../data/types';
import { buscarRutinas, musculosDe, nombreCarpetaRepetido, resumenRutina, rutinasDe, vistaPreviaCarpeta } from './carpetas';
import { diaNuevo, filaNueva, planNuevo, type Dia, type Fila } from './planRutina';

const fila = (ex: string, o: Partial<Fila> = {}): Fila => ({ ...filaNueva(ex), ...o });
const dia = (bloques: Partial<Dia['bloques']>): Dia => ({ nombre: 'D', bloques: { ...diaNuevo().bloques, ...bloques } });
const rutina = (id: string, title: string, folderId?: string): Routine => ({ id, title, exercises: [], ...(folderId ? { folderId } : {}) });
const carpetas: Folder[] = [
  { id: 'p', name: 'Pierna', color: 'fue' },
  { id: 't', name: 'Torso', color: 'hip' },
];

describe('rutinasDe', () => {
  const rs = [rutina('1', 'A', 'p'), rutina('2', 'B', 't'), rutina('3', 'C'), rutina('4', 'D', 'borrada')];
  it('separa por carpeta', () => {
    expect(rutinasDe(rs, carpetas, 'p').map((r) => r.id)).toEqual(['1']);
    expect(rutinasDe(rs, carpetas, 't').map((r) => r.id)).toEqual(['2']);
  });
  it('las sueltas y las de una carpeta que ya no existe quedan sin carpeta', () => {
    expect(rutinasDe(rs, carpetas, null).map((r) => r.id)).toEqual(['3', '4']);
  });
});

describe('musculosDe y resumenRutina', () => {
  const plan = planNuevo();
  plan.dias = [
    dia({
      principal: [fila('press_banca', { series: 4 }), fila('sentadilla', { series: 3 })],
      accesorios: [fila('press_banca', { series: 3 })],
    }),
    dia({ principal: [fila('sentadilla', { series: 5 })] }),
  ];
  const r: Routine = { id: 'x', title: 'Mixta', exercises: [], plan };
  it('ordena los músculos por series y corta en el máximo', () => {
    const m = musculosDe(r, 5);
    expect(m.length).toBeGreaterThan(1);
    expect(musculosDe(r, 1)).toHaveLength(1);
    expect(m[0]).toBe('Piernas');
  });
  it('una rutina de lista simple no tiene músculos ni minutos', () => {
    const simple: Routine = { id: 's', title: 'S', exercises: [{ id: 'a', name: 'X', sets: 3, reps: 10, kg: 0 }] };
    expect(musculosDe(simple)).toEqual([]);
    expect(resumenRutina(simple)).toEqual({ ejercicios: 1, series: 3, dias: 1, minutos: null });
  });
  it('con plan cuenta todos los días y estima los minutos del primero', () => {
    const res = resumenRutina(r);
    expect(res).toMatchObject({ ejercicios: 4, series: 15, dias: 2 });
    expect(res.minutos).toBeGreaterThan(0);
  });
});

describe('buscarRutinas', () => {
  const plan = planNuevo();
  plan.dias = [dia({ principal: [fila('press_banca')] })];
  const rs: Routine[] = [{ id: '1', title: 'Pecho y espalda', exercises: [], plan }, rutina('2', 'Glúteos con barra')];
  it('encuentra por nombre sin importar mayúsculas ni tildes', () => {
    expect(buscarRutinas(rs, 'GLUTEOS').map((r) => r.id)).toEqual(['2']);
  });
  it('encuentra por músculo', () => {
    expect(buscarRutinas(rs, 'pecho').map((r) => r.id)).toEqual(['1']);
  });
  it('sin texto devuelve todas', () => {
    expect(buscarRutinas(rs, '   ')).toHaveLength(2);
    expect(buscarRutinas(rs, 'zzz')).toEqual([]);
  });
});

describe('carpetas', () => {
  it('la vista previa junta los primeros nombres o dice que está vacía', () => {
    expect(vistaPreviaCarpeta([rutina('1', 'A'), rutina('2', 'B'), rutina('3', 'C'), rutina('4', 'D')])).toBe('A · B · C');
    expect(vistaPreviaCarpeta([])).toBe('Vacía');
  });
  it('detecta un nombre repetido sin importar mayúsculas ni tildes', () => {
    expect(nombreCarpetaRepetido(carpetas, ' pierna ')).toBe(true);
    expect(nombreCarpetaRepetido(carpetas, 'Brazos')).toBe(false);
  });
});
