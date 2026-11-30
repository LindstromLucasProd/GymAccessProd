import { describe, expect, it } from 'vitest';
import { addDays, addMonthsAnchored, dayKey, diffDays } from './dates';

describe('dates', () => {
  it('dayKey da el día local en formato YYYY-MM-DD', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('addDays cruza fin de mes y de año', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('diffDays cuenta días de calendario', () => {
    expect(diffDays('2026-03-10', '2026-03-01')).toBe(9);
  });

  it('addMonthsAnchored cae en el último día si el mes no tiene ese día', () => {
    expect(addMonthsAnchored('2026-01-31', 1, 31)).toBe('2026-02-28');
    expect(addMonthsAnchored('2026-01-05', 1, 5)).toBe('2026-02-05');
    expect(addMonthsAnchored('2026-11-15', 12, 15)).toBe('2027-11-15');
  });
});
