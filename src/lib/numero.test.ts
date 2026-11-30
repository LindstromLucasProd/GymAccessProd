import { describe, expect, it } from 'vitest';
import { leerNumero } from './numero';

describe('leerNumero', () => {
  it('acepta coma o punto como decimal', () => {
    expect(leerNumero('42,5')).toBe(42.5);
    expect(leerNumero('42.5')).toBe(42.5);
  });

  it('ignora espacios alrededor', () => {
    expect(leerNumero(' 10 ')).toBe(10);
    expect(leerNumero('\t7,25 ')).toBe(7.25);
  });

  it('acepta el cero', () => {
    expect(leerNumero('0')).toBe(0);
    expect(leerNumero('0,0')).toBe(0);
  });

  it('devuelve null si el texto está vacío o solo tiene espacios', () => {
    expect(leerNumero('')).toBeNull();
    expect(leerNumero('   ')).toBeNull();
  });

  it('devuelve null para letras', () => {
    expect(leerNumero('abc')).toBeNull();
    expect(leerNumero('12kg')).toBeNull();
  });

  it('no acepta negativos', () => {
    expect(leerNumero('-3')).toBeNull();
  });

  it('no acepta más de un separador decimal', () => {
    expect(leerNumero('1.5.2')).toBeNull();
    expect(leerNumero('1,5,2')).toBeNull();
    expect(leerNumero('1.5,2')).toBeNull();
  });

  it('no acepta espacios en medio del número', () => {
    expect(leerNumero('1 0')).toBeNull();
  });
});
