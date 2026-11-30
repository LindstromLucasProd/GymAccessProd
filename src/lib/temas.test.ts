import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contraste, derivarAcento } from './acento';
import { TEMAS, TEMA_AMARILLO, temaDe } from './temas';

describe('temas de color', () => {
  it('cada tema tiene sus archivos de logo', () => {
    for (const t of TEMAS) for (const ruta of [t.logoClaro, t.logoOscuro, t.simbolo]) expect(existsSync(`public${ruta}`), ruta).toBe(true);
  });

  it('cada color es válido para la app', () => {
    for (const t of TEMAS) if (t.acento) expect(derivarAcento(t.acento), t.id).not.toBeNull();
  });

  it('donde el texto es blanco, se lee sobre el color (4,5 a 1)', () => {
    for (const t of TEMAS) if (t.textoBlanco) expect(contraste(t.acento!, '#ffffff'), t.id).toBeGreaterThanOrEqual(4.5);
  });

  it('el color guardado elige el tema; sin color o con uno viejo quedan los logos amarillos', () => {
    expect(temaDe('#2E6AFF').id).toBe('azul-electrico');
    expect(temaDe(null)).toBe(TEMA_AMARILLO);
    expect(temaDe('#00aaff')).toBe(TEMA_AMARILLO);
  });
});
