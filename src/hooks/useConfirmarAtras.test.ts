import { describe, expect, it, vi } from 'vitest';
import { guardiaAtras, type Ventana } from './useConfirmarAtras';

/** Historial de mentira: `back()` queda pendiente hasta `atender()`, como en el navegador (popstate es asíncrono). */
function ventana(confirmar = true) {
  const pila: { ruta: string; state: unknown }[] = [
    { ruta: '/rutinas', state: { idx: 0 } },
    { ruta: '/rutinas/1', state: { idx: 1, key: 'a' } },
  ];
  let pos = 1;
  let volver = 0;
  const oyentes = new Set<() => void>();
  const confirm = vi.fn(() => confirmar);
  const win: Ventana = {
    history: {
      get state() {
        return pila[pos].state;
      },
      pushState(state) {
        pila.splice(pos + 1, pila.length, { ruta: pila[pos].ruta, state });
        pos++;
      },
      back() {
        volver++;
      },
    },
    location: {
      get pathname() {
        return pila[pos].ruta;
      },
    },
    confirm,
    addEventListener: (_, fn) => void oyentes.add(fn),
    removeEventListener: (_, fn) => void oyentes.delete(fn),
  };
  const atender = () => {
    while (volver > 0) {
      volver--;
      pos = Math.max(0, pos - 1);
      [...oyentes].forEach((fn) => fn());
    }
  };
  /** El botón «Atrás» del navegador. */
  const atras = () => {
    win.history.back();
    atender();
  };
  return { win, confirm, atras, atender, oyentes, largo: () => pila.length, pos: () => pos };
}

describe('guardiaAtras', () => {
  it('agrega una sola entrada centinela que conserva el state de react-router', () => {
    const v = ventana();
    const g = guardiaAtras(v.win);
    g.activar();
    g.activar();
    expect(v.largo()).toBe(3);
    expect(v.win.history.state).toEqual({ idx: 1, key: 'a', centinela: true });
  });

  it('si cancela, se queda en la pantalla y repone el centinela sin acumular', () => {
    const v = ventana(false);
    guardiaAtras(v.win).activar();
    v.atras();
    v.atras();
    expect(v.confirm).toHaveBeenCalledTimes(2);
    expect(v.largo()).toBe(3);
    expect(v.pos()).toBe(2);
  });

  it('si confirma, sale a la pantalla anterior y deja de escuchar', () => {
    const v = ventana(true);
    guardiaAtras(v.win).activar();
    v.atras();
    expect(v.confirm).toHaveBeenCalledTimes(1);
    expect(v.win.location.pathname).toBe('/rutinas');
    expect(v.oyentes.size).toBe(0);
  });

  it('al guardar saca el centinela antes de navegar, aunque ya se hubiera pedido desactivar', () => {
    const v = ventana();
    const g = guardiaAtras(v.win);
    g.activar();
    g.desactivar();
    const navegar = vi.fn();
    g.salir(navegar);
    expect(navegar).not.toHaveBeenCalled();
    v.atender();
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(v.pos()).toBe(1);
    expect(v.confirm).not.toHaveBeenCalled();
    expect(v.oyentes.size).toBe(0);
  });

  it('sin cambios navega en el momento y no toca el historial', () => {
    const v = ventana();
    const g = guardiaAtras(v.win);
    g.desactivar();
    const navegar = vi.fn();
    g.salir(navegar);
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(v.largo()).toBe(2);
    expect(v.pos()).toBe(1);
  });

  it('si vuelve a haber cambios mientras se sacaba el centinela, lo repone', () => {
    const v = ventana(false);
    const g = guardiaAtras(v.win);
    g.activar();
    g.desactivar();
    g.activar();
    v.atender();
    expect(v.pos()).toBe(2);
    v.atras();
    expect(v.confirm).toHaveBeenCalledTimes(1);
  });
});
