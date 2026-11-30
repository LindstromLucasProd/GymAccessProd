import { useContext, useEffect, useRef, type ReactNode } from 'react';
import { DescansoActivoContext, FOCUSABLES, FocoPrevioContext } from './descansoActivo';

/** Botones de la barra del descanso: siguen al alcance del Tab con la hoja abierta. */
const BARRA = '.en-rest-bar button:not([disabled])';

type Props = {
  /** Título de la hoja. También es su nombre accesible (aria-label). */
  titulo: string;
  onCerrar: () => void;
  children: ReactNode;
};

/**
 * Hoja que sube desde abajo sobre la pantalla de entrenar. Cierra con Escape y tocando afuera.
 * Al abrir toma el foco en el primer control; al cerrar, lo devuelve al botón que la abrió.
 * Lo que queda detrás es inerte, salvo la barra del descanso: eso lo aplica Workout, la hoja no toca `inert`.
 */
export default function Hoja({ titulo, onCerrar, children }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  const descansoActivo = useContext(DescansoActivoContext);
  const focoPrevio = useContext(FocoPrevioContext);

  useEffect(() => {
    // El botón que abrió la hoja: Workout lo guardó antes de aplicar `inert` (que puede sacarle el foco).
    const antes = focoPrevio?.current ?? (document.activeElement as HTMLElement | null);
    caja.current?.querySelector<HTMLElement>(FOCUSABLES)?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      const el = caja.current;
      if (!el) return;
      if (e.key === 'Escape') {
        // Escape dentro de un número que se está escribiendo solo cancela esa edición.
        if (e.target instanceof HTMLInputElement) return;
        cerrar.current();
        return;
      }
      if (e.key !== 'Tab') return;
      // El Tab cicla dentro de la hoja y la barra del descanso, sin salir a lo de atrás.
      const ciclo = [...el.querySelectorAll<HTMLElement>(FOCUSABLES), ...document.querySelectorAll<HTMLElement>(BARRA)];
      if (ciclo.length === 0) return;
      const primero = ciclo[0];
      const ultimo = ciclo[ciclo.length - 1];
      const enfoque = document.activeElement;
      const dentro = enfoque !== null && ciclo.includes(enfoque as HTMLElement);
      if (e.shiftKey && (!dentro || enfoque === primero)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (!dentro || enfoque === ultimo)) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      // Workout ya sacó lo inerte (efecto de layout, antes de este): el botón que abrió la hoja es enfocable.
      if (antes && antes.isConnected && antes !== document.body) {
        antes.focus?.({ preventScroll: true });
      } else {
        // El botón que abrió la hoja ya no existe (p. ej. «Corregir» desde el descanso a pantalla completa).
        const respaldo = document.querySelector<HTMLElement>('.en-principal:not([disabled]), .en-rest-bar');
        respaldo?.focus({ preventScroll: true });
      }
    };
  }, [focoPrevio]);

  return (
    <div
      className="en-scrim"
      onClick={(e) => {
        if (e.target === e.currentTarget) cerrar.current();
      }}
    >
      <div ref={caja} className="en-hoja" role="dialog" aria-modal={descansoActivo ? undefined : true} aria-label={titulo}>
        <div className="en-grip" aria-hidden="true" />
        <h2 className="en-hoja-titulo">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}
