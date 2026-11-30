import { norm } from './format';

/**
 * Apellido y nombre de los alumnos. En pantalla siempre se ve «Apellido, Nombre» («Traversaro, Nicolás»), con la primera letra de
 * cada palabra en mayúscula y el resto en minúscula. La base hace lo mismo al guardar (`capitalizar_nombre` en schema.sql).
 */

/** «maría  del CARMEN» → «María Del Carmen». Misma regla que la base: sube la inicial después de cualquier símbolo o espacio. */
export function capitalizarNombre(texto: string): string {
  return texto
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('es')
    .replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_, antes: string, letra: string) => antes + letra.toLocaleUpperCase('es'));
}

/** «Traversaro, Nicolás». Sin apellido (alumnos viejos sin separar) queda solo el nombre. */
export function nombreCompleto(apellido: string | null | undefined, nombre: string): string {
  const a = capitalizarNombre(apellido ?? '');
  const n = capitalizarNombre(nombre);
  return a ? `${a}, ${n}` : n;
}

/** Para un texto «Nombre Apellido» sin separar: la última palabra es el apellido. Sirve para precargar el formulario de un alumno viejo. */
export function partirNombre(texto: string): { apellido: string; nombre: string } {
  const partes = texto.replace(/\s+/g, ' ').trim().split(' ');
  if (partes.length < 2) return { apellido: '', nombre: partes[0] ?? '' };
  return { apellido: partes[partes.length - 1], nombre: partes.slice(0, -1).join(' ') };
}

/** Primer nombre de pila, para saludar o armar un mensaje («Nicolás» de «Traversaro, Nicolás Andrés»). */
export function primerNombre(m: { firstName?: string; name: string }): string {
  const base = m.firstName ?? (m.name.includes(',') ? m.name.split(',')[1] : m.name.split(' ')[0]);
  return (base ?? '').trim().split(' ')[0] ?? '';
}

/** ¿El texto buscado coincide con el nombre? Todas las palabras tienen que estar, en cualquier orden y sin tildes ni mayúsculas. */
export function coincideNombre(name: string, busqueda: string): boolean {
  const palabras = norm(busqueda)
    .split(/[\s,]+/)
    .filter(Boolean);
  if (!palabras.length) return true;
  const n = norm(name);
  return palabras.every((p) => n.includes(p));
}
