import { useEffect, useState } from 'react';

export const AVISO_SIN_GUARDAR = 'Tenés cambios sin guardar. Si salís, se pierden.';

/** Lo que se usa de `window`; se inyecta para poder probar la lógica sin navegador. */
export type Ventana = {
  history: { state: unknown; pushState: (state: unknown, titulo: string) => void; back: () => void };
  location: { pathname: string };
  confirm: (mensaje: string) => boolean;
  addEventListener: (tipo: 'popstate', fn: () => void) => void;
  removeEventListener: (tipo: 'popstate', fn: () => void) => void;
};

/**
 * Pregunta antes de salir con «Atrás» (BrowserRouter no tiene useBlocker). Mientras hay cambios se agrega al historial una entrada
 * centinela con la misma URL y el mismo `history.state` de react-router: «Atrás» solo la saca y la pantalla sigue montada.
 */
export function guardiaAtras(win: Ventana, mensaje = AVISO_SIN_GUARDAR) {
  let activa = false;
  let ruta = '';
  /** Lo que falta hacer cuando llegue el popstate del `back()` que saca el centinela. */
  let pendiente: (() => void) | null = null;

  const enCentinela = () => !!(win.history.state as { centinela?: boolean } | null)?.centinela;
  const poner = () => {
    if (!enCentinela()) win.history.pushState({ ...(win.history.state as object | null), centinela: true }, '');
  };
  const soltar = () => {
    activa = false;
    pendiente = null;
    win.removeEventListener('popstate', alVolver);
  };
  function alVolver() {
    if (pendiente) {
      const seguir = pendiente;
      pendiente = null;
      // Si mientras tanto volvió a haber cambios, se repone el centinela.
      if (activa) poner();
      else soltar();
      seguir();
      return;
    }
    // Si ya se está en otra pantalla, o se avanzó de nuevo hasta el centinela, no hay nada que preguntar.
    if (!activa || win.location.pathname !== ruta || enCentinela()) return;
    if (win.confirm(mensaje)) {
      soltar();
      win.history.back();
    } else poner();
  }
  /** Saca el centinela y después hace `luego` (por ejemplo, navegar tras guardar). */
  const salir = (luego: () => void) => {
    activa = false;
    if (pendiente) pendiente = luego;
    else if (enCentinela()) {
      pendiente = luego;
      win.history.back();
    } else {
      soltar();
      luego();
    }
  };

  return {
    activar() {
      activa = true;
      ruta = win.location.pathname;
      win.addEventListener('popstate', alVolver);
      if (!pendiente) poner();
    },
    /** Ya no hay cambios: se saca el centinela sin navegar. */
    desactivar() {
      if (!activa) return;
      // Si ya hay un `back()` en camino, no se pisa lo que se haya pedido hacer después.
      if (pendiente) activa = false;
      else salir(() => {});
    },
    salir(luego: () => void) {
      if (activa || pendiente) salir(luego);
      else luego();
    },
    soltar,
  };
}

/**
 * Con `sucio` en true, «Atrás» del navegador o de Android pide confirmación. Devuelve `salir`, que hay que usar para navegar desde la
 * pantalla (guardar, borrar, volver) y así no dejar el centinela en el historial.
 */
export function useConfirmarAtras(sucio: boolean): (luego: () => void) => void {
  const [guardia] = useState(() => guardiaAtras(window));
  useEffect(() => {
    if (sucio) guardia.activar();
    else guardia.desactivar();
  }, [sucio, guardia]);
  useEffect(() => () => guardia.soltar(), [guardia]);
  return guardia.salir;
}
