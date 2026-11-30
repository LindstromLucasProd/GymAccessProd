import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contraste } from './acento';

const css = readFileSync(join(__dirname, '..', 'styles.css'), 'utf8');
const bloque = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)));
const token = (b: string, nombre: string) => new RegExp(`--${nombre}: (#[0-9a-f]{6});`).exec(b)![1];

describe('contraste del texto terciario', () => {
  for (const [tema, selector] of [
    ['oscuro', ':root'],
    ['claro', "html[data-mode='light']"],
  ]) {
    it(`llega a 4,5:1 en tema ${tema}`, () => {
      const b = bloque(selector);
      for (const fondo of ['bg', 's1', 's2']) expect(contraste(token(b, 'tx3'), token(b, fondo)), fondo).toBeGreaterThanOrEqual(4.5);
    });
  }
});
