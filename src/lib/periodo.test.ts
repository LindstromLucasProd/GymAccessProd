import { describe, expect, it } from 'vitest';
import { diasDelTramo, etiquetaPeriodo, moverPeriodo, tramoDe } from './periodo';

const largo = (k: string) => `día ${k}`;

describe('tramoDe', () => {
  it('un día es él mismo', () => {
    expect(tramoDe('dia', '2026-11-21')).toEqual({ desde: '2026-11-21', hasta: '2026-11-21' });
  });
  it('la semana va de lunes a domingo, caiga donde caiga el día', () => {
    // 21/11/2026 es sábado
    expect(tramoDe('semana', '2026-11-21')).toEqual({ desde: '2026-11-16', hasta: '2026-11-22' });
    expect(tramoDe('semana', '2026-11-16')).toEqual({ desde: '2026-11-16', hasta: '2026-11-22' }); // lunes
    expect(tramoDe('semana', '2026-11-22')).toEqual({ desde: '2026-11-16', hasta: '2026-11-22' }); // domingo
  });
  it('la semana puede cruzar de mes y de año', () => {
    expect(tramoDe('semana', '2026-12-31')).toEqual({ desde: '2026-12-28', hasta: '2027-01-03' });
  });
  it('el mes va del 1 al último día (febrero, bisiesto y 31)', () => {
    expect(tramoDe('mes', '2026-11-21')).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
    expect(tramoDe('mes', '2026-02-10')).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' });
    expect(tramoDe('mes', '2028-02-10')).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' });
    expect(tramoDe('mes', '2026-12-05')).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
  });
});

describe('moverPeriodo', () => {
  it('de a un día, una semana o un mes', () => {
    expect(moverPeriodo('dia', '2026-11-01', -1)).toBe('2026-10-31');
    expect(moverPeriodo('semana', '2026-11-21', -1)).toBe('2026-11-14');
    expect(moverPeriodo('semana', '2026-11-21', 1)).toBe('2026-11-28');
    expect(moverPeriodo('mes', '2026-11-21', -1)).toBe('2026-10-01');
    expect(moverPeriodo('mes', '2026-01-15', -1)).toBe('2025-12-01');
    expect(moverPeriodo('mes', '2026-12-15', 1)).toBe('2027-01-01');
  });
  it('ir y volver deja en el mismo período', () => {
    for (const v of ['dia', 'semana', 'mes'] as const) {
      const ida = moverPeriodo(v, '2026-11-21', 3);
      expect(tramoDe(v, moverPeriodo(v, ida, -3))).toEqual(tramoDe(v, '2026-11-21'));
    }
  });
});

describe('diasDelTramo', () => {
  it('lista los días y se corta en el tope (hoy)', () => {
    const t = tramoDe('semana', '2026-11-21');
    expect(diasDelTramo(t)).toHaveLength(7);
    expect(diasDelTramo(t, '2026-11-18')).toEqual(['2026-11-16', '2026-11-17', '2026-11-18']);
    expect(diasDelTramo(tramoDe('mes', '2026-11-05'))).toHaveLength(30);
  });
});

describe('etiquetaPeriodo', () => {
  it('día: lo arma quien lo llama (Hoy, Ayer…)', () => {
    expect(etiquetaPeriodo('dia', '2026-11-21', '2026-11-21', largo)).toBe('día 2026-11-21');
  });
  it('semana actual, pasada, y la que cruza de mes', () => {
    expect(etiquetaPeriodo('semana', '2026-11-21', '2026-11-21', largo)).toBe('Esta semana');
    expect(etiquetaPeriodo('semana', '2026-11-14', '2026-11-21', largo)).toBe('Semana del 9 al 15 de nov.');
    expect(etiquetaPeriodo('semana', '2026-11-02', '2026-11-21', largo)).toBe('Semana del 2 al 8 de nov.');
    expect(etiquetaPeriodo('semana', '2026-10-30', '2026-11-21', largo)).toBe('Semana del 26 de oct. al 1 de nov.');
  });
  it('mes actual y pasado', () => {
    expect(etiquetaPeriodo('mes', '2026-11-21', '2026-11-21', largo)).toBe('Este mes · Noviembre');
    expect(etiquetaPeriodo('mes', '2026-10-01', '2026-11-21', largo)).toBe('Octubre 2026');
  });
});
