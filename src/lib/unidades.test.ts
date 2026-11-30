import { describe, expect, it } from 'vitest';
import { alturaActual, leerCampo, textosAltura } from './unidades';

describe('leerCampo', () => {
  it('acepta coma o punto y espacios alrededor', () => {
    expect(leerCampo('42,5')).toBe(42.5);
    expect(leerCampo(' 10 ')).toBe(10);
  });

  it('vacío (o solo espacios) es null', () => {
    expect(leerCampo('')).toBeNull();
    expect(leerCampo('   ')).toBeNull();
  });

  it('lo que no es un número es NaN', () => {
    expect(leerCampo('abc')).toBeNaN();
    expect(leerCampo('-3')).toBeNaN();
    expect(leerCampo('1,5,2')).toBeNaN();
  });
});

describe('altura', () => {
  it('171 cm pasa a pies y pulgadas y vuelve siendo 171 si no se toca el campo', () => {
    expect(textosAltura(171)).toEqual({ cm: '171', ft: '5', inch: '7' });
    const enLb = alturaActual(171, null, 'lb');
    expect(enLb).toBe(171);
    expect(textosAltura(alturaActual(171, null, 'kg')).cm).toBe('171');
  });

  it('lo que se escribe en pies y pulgadas se convierte a cm', () => {
    expect(alturaActual(171, { cm: '', ft: '5', inch: '8' }, 'lb')).toBe(173);
    expect(alturaActual(171, { cm: '', ft: '5', inch: '12' }, 'lb')).toBeNaN();
  });

  it('borrar el campo deja null y no reaparece al cambiar de unidad', () => {
    expect(alturaActual(171, { cm: '', ft: '5', inch: '7' }, 'kg')).toBeNull();
    expect(alturaActual(171, { cm: '171', ft: '', inch: '' }, 'lb')).toBeNull();
    expect(textosAltura(null)).toEqual({ cm: '', ft: '', inch: '' });
  });
});
