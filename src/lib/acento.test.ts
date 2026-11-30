import { describe, expect, it } from 'vitest';
import { acentoSobre, contraste, cssAcento, derivarAcento, esHexValido } from './acento';

const OSC = { bg: '#0a0a0a', s1: '#141414', s2: '#1d1d1d' };
const CLA = { bg: '#f6f6f3', s1: '#ffffff', s2: '#efeeea' };

/** Muestra del espacio de colores: grilla de 4.096 (pasos de 0x11) y 10.000 al azar con semilla fija. */
function muestra(): string[] {
  const hexs: string[] = [];
  for (let r = 0; r < 16; r++)
    for (let g = 0; g < 16; g++)
      for (let b = 0; b < 16; b++) hexs.push('#' + [r, g, b].map((v) => (v * 17).toString(16).padStart(2, '0')).join(''));
  let s = 123456789;
  const azar = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 10000; i++)
    hexs.push(
      '#' +
        [0, 0, 0]
          .map(() =>
            Math.floor(azar() * 256)
              .toString(16)
              .padStart(2, '0'),
          )
          .join(''),
    );
  return hexs;
}

describe('contraste', () => {
  it('da 21 para negro sobre blanco y 1 para el mismo color', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#777777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe('esHexValido', () => {
  it('acepta #rrggbb y rechaza el resto', () => {
    expect(esHexValido('#FFC700')).toBe(true);
    expect(esHexValido('#fc0')).toBe(false);
    expect(esHexValido('rojo')).toBe(false);
    expect(esHexValido(null)).toBe(false);
  });
});

describe('derivarAcento', () => {
  it('un hex inválido da null', () => {
    expect(derivarAcento('amarillo')).toBeNull();
    expect(derivarAcento('#12345')).toBeNull();
  });

  it('el amarillo de siempre conserva Tinta, el mismo amarillo en oscuro y un tono legible en claro', () => {
    const d = derivarAcento('#ffc700')!;
    expect(d.oscuro.y).toBe('#ffc700');
    expect(d.oscuro.yOn).toBe('#0b0b0b');
    expect(d.oscuro.yTx).toBe('#ffc700');
    expect(d.oscuro.yLinea).toBe('#ffc700');
    expect(d.claro.yTx).not.toBe('#ffc700');
    expect(contraste(d.claro.yTx, CLA.s2)).toBeGreaterThanOrEqual(4.5);
  });

  it('el amarillo de siempre no dispara avisos de parecido con los estados', () => {
    expect(derivarAcento('#ffc700')!.avisos.filter((a) => a.includes('se parece'))).toEqual([]);
  });

  it('avisa (sin bloquear) un rojo y un verde parecidos a los de estado', () => {
    expect(derivarAcento('#e5261c')!.avisos.some((a) => a.includes('rojo'))).toBe(true);
    expect(derivarAcento('#2fd26b')!.avisos.some((a) => a.includes('verde'))).toBe(true);
    expect(derivarAcento('#e5261c')).not.toBeNull();
  });

  it('#777777 usa negro puro sobre el relleno, porque Tinta no llega a 4,5:1', () => {
    expect(contraste('#777777', '#0b0b0b')).toBeLessThan(4.5);
    expect(derivarAcento('#777777')!.oscuro.yOn).toBe('#000000');
  });

  it('#000 y #111 se aclaran en oscuro hasta 3:1 contra el fondo; #fff se oscurece en claro', () => {
    for (const hex of ['#000000', '#111111']) {
      const d = derivarAcento(hex)!;
      expect(contraste(d.oscuro.y, OSC.bg)).toBeGreaterThanOrEqual(3);
      expect(d.avisos.some((a) => a.includes('se aclara'))).toBe(true);
    }
    expect(contraste(derivarAcento('#ffffff')!.claro.y, CLA.bg)).toBeGreaterThanOrEqual(3);
  });

  it('cumple los contrastes en los dos temas sobre una muestra del espacio de colores', () => {
    const fallas: string[] = [];
    for (const hex of muestra()) {
      const d = derivarAcento(hex)!;
      for (const [nombre, t, sup] of [
        ['oscuro', d.oscuro, OSC],
        ['claro', d.claro, CLA],
      ] as const) {
        const ok =
          contraste(t.y, t.yOn) >= 4.5 &&
          contraste(t.yTx, sup.bg) >= 4.5 &&
          contraste(t.yTx, sup.s1) >= 4.5 &&
          contraste(t.yTx, sup.s2) >= 4.5 &&
          contraste(t.yLinea, sup.bg) >= 3 &&
          contraste(t.yLinea, sup.s1) >= 3 &&
          contraste(t.y, sup.bg) >= 1.25 &&
          contraste(t.y, sup.s1) >= 1.25;
        if (!ok) fallas.push(`${hex} (${nombre})`);
      }
    }
    expect(fallas).toEqual([]);
  }, 60_000);

  it('el foco en oscuro es el indicador y el CSS pisa los dos temas', () => {
    const d = derivarAcento('#00aaff')!;
    expect(d.oscuro.foco).toBe(d.oscuro.yLinea);
    const css = cssAcento(d);
    expect(css).toContain(':root{--y:');
    expect(css).toContain("html[data-mode='light']{--y:");
  });
});

describe('acentoSobre', () => {
  it('deja el color si ya llega y lo aclara si no', () => {
    expect(acentoSobre('#ffc700', '#0b0b0b', 4.5)).toBe('#ffc700');
    const c = acentoSobre('#1a3cff', '#0b0b0b', 4.5);
    expect(contraste(c, '#0b0b0b')).toBeGreaterThanOrEqual(4.5);
  });
  it('oscurece sobre un fondo claro', () => {
    expect(contraste(acentoSobre('#ffc700', '#ffffff', 4.5), '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });
});
