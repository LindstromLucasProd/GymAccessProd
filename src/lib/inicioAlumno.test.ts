import { describe, expect, it } from 'vitest';
import { entrenamientosUltimoMes, sesionDeRutina, ultimoDeHoy } from './inicioAlumno';

const at = (s: string) => new Date(`${s}-03:00`).getTime();

describe('inicio del alumno', () => {
  it('la sesión en curso solo vale para su rutina', () => {
    const s = { routineId: 'a' };
    expect(sesionDeRutina(s, 'a')).toBe(s);
    expect(sesionDeRutina(s, 'b')).toBeNull();
    expect(sesionDeRutina({ routineId: 'a', finished: {} }, 'a')).toBeNull();
    expect(sesionDeRutina(null, 'a')).toBeNull();
  });

  it('"entrenada hoy" mira la rutina y el día', () => {
    const w = [
      { routineId: 'a', at: at('2026-11-25T20:00:00') },
      { routineId: 'b', at: at('2026-11-26T09:00:00') },
      { routineId: 'a', at: at('2026-11-26T10:00:00') },
      { routineId: 'a', at: at('2026-11-26T18:00:00') },
    ];
    expect(ultimoDeHoy(w, 'a', '2026-11-26')).toBe(w[3]);
    expect(ultimoDeHoy(w, 'c', '2026-11-26')).toBeNull();
  });

  it('el último mes son 30 días de calendario', () => {
    const w = [{ at: at('2026-10-28T00:30:00') }, { at: at('2026-10-27T23:30:00') }];
    expect(entrenamientosUltimoMes(w, '2026-11-26')).toBe(1);
  });
});
