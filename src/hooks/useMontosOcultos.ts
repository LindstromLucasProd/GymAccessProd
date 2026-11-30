import { useState } from 'react';

const CLAVE = 'gymaccess.ocultarMontos';

/** Ocultar los montos en pantalla (por si hay alguien mirando). Se recuerda en este navegador. */
export function useMontosOcultos(): [boolean, () => void] {
  const [oculto, setOculto] = useState(() => {
    try {
      return localStorage.getItem(CLAVE) === '1';
    } catch {
      return false;
    }
  });
  const alternar = () =>
    setOculto((o) => {
      try {
        localStorage.setItem(CLAVE, o ? '0' : '1');
      } catch {
        /* sin almacenamiento: vale solo para esta sesión */
      }
      return !o;
    });
  return [oculto, alternar];
}
