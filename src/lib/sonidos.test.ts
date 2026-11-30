import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SONIDOS_ACEPTADO, SONIDOS_DEFAULT, SONIDOS_RECHAZADO, prepararAudio, sonidoPara, tocar, type SonidosPuerta } from './sonidos';

const elegidos: SonidosPuerta = { aceptado: 'escalera', rechazado: 'bajada' };

describe('sonidoPara', () => {
  it('solo el ingreso permitido suena como aceptado', () => {
    expect(sonidoPara('ok', elegidos).id).toBe('escalera');
  });

  it.each(['no', 'unk', 'err'] as const)('"%s" suena como rechazado', (r) => {
    expect(sonidoPara(r, elegidos).id).toBe('bajada');
  });

  it('el aceptado y el rechazado de fábrica son distintos y suenan', () => {
    const ok = sonidoPara('ok', SONIDOS_DEFAULT);
    const no = sonidoPara('no', SONIDOS_DEFAULT);
    expect(ok.notas.length).toBeGreaterThan(0);
    expect(no.notas.length).toBeGreaterThan(0);
    expect(ok.notas).not.toEqual(no.notas);
  });

  it('"Sin sonido" no tiene notas', () => {
    expect(sonidoPara('ok', { aceptado: 'silencio', rechazado: 'silencio' }).notas).toEqual([]);
  });
});

describe('sin Web Audio', () => {
  it('no tira error', () => {
    expect(prepararAudio()).toBeNull();
    expect(() => tocar(SONIDOS_ACEPTADO[0])).not.toThrow();
  });
});

describe('la base acepta los mismos sonidos que la app', () => {
  const sql = readFileSync('supabase/schema.sql', 'utf8');
  const lista = (ids: readonly { id: string }[]) => `(${ids.map((s) => `'${s.id}'`).join(', ')})`;

  it.each([
    ['sonido_aceptado in', 'p_aceptado not in', SONIDOS_ACEPTADO],
    ['sonido_rechazado in', 'p_rechazado not in', SONIDOS_RECHAZADO],
  ] as const)('%s', (check, funcion, ids) => {
    expect(sql).toContain(`${check} ${lista(ids)}`);
    expect(sql).toContain(`${funcion} ${lista(ids)}`);
  });

  it('los de fábrica coinciden', () => {
    expect(sql).toContain(`sonido_aceptado text not null default '${SONIDOS_DEFAULT.aceptado}'`);
    expect(sql).toContain(`sonido_rechazado text not null default '${SONIDOS_DEFAULT.rechazado}'`);
  });
});
