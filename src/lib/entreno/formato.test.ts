import { describe, expect, it } from 'vitest';
import { fmtClock, repsKg } from './formato';

describe('fmtClock', () => {
  it('0 es 0:00', () => {
    expect(fmtClock(0)).toBe('0:00');
  });

  it('minutos con segundos con cero a la izquierda', () => {
    expect(fmtClock(61000)).toBe('1:01');
  });

  it('desde una hora muestra h:mm:ss', () => {
    expect(fmtClock(3661000)).toBe('1:01:01');
  });

  it('negativo se muestra como 0:00', () => {
    expect(fmtClock(-5000)).toBe('0:00');
  });
});

describe('repsKg', () => {
  it('con peso en kg: reps×kilos con coma decimal', () => {
    expect(repsKg({ reps: 8, kg: 42.5 }, 'kg')).toBe('8×42,5');
  });

  it('con peso en lb: convierte los kilos a libras', () => {
    expect(repsKg({ reps: 8, kg: 42.5 }, 'lb')).toBe('8×93,7');
  });

  it('sin peso: solo las reps', () => {
    expect(repsKg({ reps: 12, kg: 0 }, 'kg')).toBe('12');
  });
});
