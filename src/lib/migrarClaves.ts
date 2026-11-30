// El producto se escribía «GymAcces» y las claves del navegador quedaron con ese prefijo.
// Esto las pasa al prefijo «gymaccess.» una sola vez, sin perder la sesión del alumno,
// el tema ni el diseño del Inicio. Se importa primero en main.tsx.
const VIEJO = 'gymacces.';
const NUEVO = 'gymaccess.';

export function migrarClaves(almacen: Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>): void {
  try {
    const viejas: string[] = [];
    for (let i = 0; i < almacen.length; i++) {
      const k = almacen.key(i);
      if (k && k.startsWith(VIEJO)) viejas.push(k);
    }
    for (const k of viejas) {
      const nueva = NUEVO + k.slice(VIEJO.length);
      const valor = almacen.getItem(k);
      // Si ya existe la nueva gana la nueva: la vieja es un resto.
      if (valor !== null && almacen.getItem(nueva) === null) almacen.setItem(nueva, valor);
      almacen.removeItem(k);
    }
  } catch {
    // Sin acceso al almacenamiento (modo privado, bloqueado): no hay nada que migrar.
  }
}

if (typeof localStorage !== 'undefined') migrarClaves(localStorage);
