/**
 * Grupos de ejercicios de una rutina (superseries, biseries, triseries, series gigantes).
 * Un ejercicio con `superset: true` está enlazado con el SIGUIENTE; un bloque es una cadena contigua de enlaces.
 * Puro (sin React ni base de datos) para poder probarlo.
 */
import type { Exercise } from '../../data/types';

/** Primer y último índice del bloque contiguo que contiene a `i` (un ejercicio solo forma bloque de 1). */
export function rangoGrupo(exs: Exercise[], i: number): [number, number] {
  let inicio = i;
  while (inicio > 0 && exs[inicio - 1].superset) inicio--;
  let fin = inicio;
  while (fin < exs.length - 1 && exs[fin].superset) fin++;
  return [inicio, fin];
}

/** Etiqueta de cada ejercicio que forma parte de un bloque de 2 o más (A1, A2, B1…), por posición. */
export function etiquetas(exs: Exercise[]): Record<number, string> {
  const out: Record<number, string> = {};
  let letra = 0;
  let i = 0;
  while (i < exs.length) {
    const [inicio, fin] = rangoGrupo(exs, i);
    if (fin > inicio) {
      const L = 'ABCDEF'[letra++ % 6];
      for (let k = inicio; k <= fin; k++) out[k] = L + (k - inicio + 1);
    }
    i = fin + 1;
  }
  return out;
}

/** Nombre del grupo según cuántos ejercicios tiene. */
export function nombreGrupo(n: number): string {
  if (n < 2) return '';
  if (n === 2) return 'Biserie';
  if (n === 3) return 'Triserie';
  return 'Serie gigante';
}

/** Copia de la lista en la que el último ejercicio no queda enlazado (no hay con qué enlazarlo). */
export function normalizarGrupos(exs: Exercise[]): Exercise[] {
  return exs.map((e, i) => (i === exs.length - 1 && e.superset ? { ...e, superset: false } : e));
}
