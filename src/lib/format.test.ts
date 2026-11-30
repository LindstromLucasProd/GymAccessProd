import { describe, expect, it } from 'vitest';
import { firstName, fmtDni, fmtVolumen, initials, norm } from './format';

describe('format', () => {
  it('fmtDni separa miles con punto', () => {
    expect(fmtDni('30111222')).toBe('30.111.222');
  });

  it('initials toma las dos primeras palabras', () => {
    expect(initials('juan carlos pérez')).toBe('JC');
  });

  it('firstName devuelve el primer nombre', () => {
    expect(firstName('Ana María López')).toBe('Ana');
  });

  it('fmtVolumen separa miles y deja un decimal como máximo', () => {
    expect(fmtVolumen(2336.8, 'kg')).toBe('2.336,8');
    expect(fmtVolumen(2336.8, 'lb')).toBe('5.151,8');
    expect(fmtVolumen(40, 'kg')).toBe('40');
  });

  it('norm ignora tildes y mayúsculas', () => {
    expect(norm('PÉREZ')).toBe(norm('perez'));
  });
});
