import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { USOS_AMARILLO, USOS_VAR_Y } from './acento.inventario';

const RAIZ = join(__dirname, '..');
/** Archivos que hablan del acento por naturaleza: la derivación, la marca, sus tests y el inventario. */
const EXCLUIDOS = new Set([
  'acento.ts',
  'acento.test.ts',
  'acento.inventario.ts',
  'acento.inventario.test.ts',
  'marca.ts',
  'marca.test.ts',
]);

function archivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return archivos(ruta);
    return /\.(css|ts|tsx)$/.test(e.name) && !EXCLUIDOS.has(e.name) ? [ruta] : [];
  });
}

/** Cuenta, por archivo y fragmento, las líneas que cumplen `patron`. */
function contar(patron: RegExp): Map<string, number> {
  const cuenta = new Map<string, number>();
  for (const ruta of archivos(RAIZ)) {
    const rel = relative(RAIZ, ruta).split('\\').join('/');
    for (const linea of readFileSync(ruta, 'utf8').split(/\r?\n/)) {
      if (!patron.test(linea)) continue;
      const clave = `${rel} :: ${linea.trim()}`;
      cuenta.set(clave, (cuenta.get(clave) ?? 0) + 1);
    }
  }
  return cuenta;
}

describe('inventario del acento', () => {
  it('todo var(--y) que queda está clasificado, y nada clasificado sobra', () => {
    const encontrados = contar(/var\(--y\)/);
    const esperados = new Map(USOS_VAR_Y.map((u) => [`${u.archivo} :: ${u.fragmento}`, u.cantidad]));
    expect(Object.fromEntries(encontrados)).toEqual(Object.fromEntries(esperados));
  });

  it('el amarillo literal solo aparece donde está permitido', () => {
    const encontrados = contar(/ffc700/i);
    const esperados = new Map(USOS_AMARILLO.map((u) => [`${u.archivo} :: ${u.fragmento}`, u.cantidad]));
    expect(Object.fromEntries(encontrados)).toEqual(Object.fromEntries(esperados));
  });

  it('el texto, los indicadores y los gráficos no usan --y: solo rellenos, adornos y el token', () => {
    for (const u of USOS_VAR_Y) {
      if (u.destino === 'relleno') expect(u.fragmento, u.archivo).toMatch(/^background: var\(--y\);$|bg: 'var\(--y\)'/);
      if (u.destino === 'decorativo') expect(u.fragmento, u.archivo).toMatch(/^box-shadow:/);
      if (u.destino === 'token') expect(u.fragmento, u.archivo).toMatch(/^--yLinea: var\(--y\);$/);
    }
  });

  it('ninguna regla con relleno --y deja el texto en var(--ink): va en var(--yOn)', () => {
    const malas: string[] = [];
    for (const ruta of archivos(RAIZ).filter((r) => r.endsWith('.css'))) {
      for (const regla of readFileSync(ruta, 'utf8').match(/[^{}]*\{[^{}]*\}/g) ?? []) {
        if (/background(-color)?:\s*var\(--y\)/.test(regla) && /var\(--ink\)/.test(regla)) {
          malas.push(`${relative(RAIZ, ruta)} :: ${regla.trim().split('\n')[0]}`);
        }
      }
    }
    expect(malas).toEqual([]);
  });
});
