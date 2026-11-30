import { useEffect, useState } from 'react';

const QUERY = '(hover: hover) and (pointer: fine)';

/**
 * true en una PC (mouse + teclado físico): ahí se escribe en una caja de texto, sin teclado en pantalla.
 * En un celular o tablet (táctil) es false y se muestra el teclado numérico grande.
 */
export function useFinePointer() {
  const [fine, setFine] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(QUERY).matches));
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const on = () => setFine(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return fine;
}
