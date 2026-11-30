// Copia en el teléfono de los datos del alumno, para abrir la app (y seguir el entrenamiento) sin conexión.
import type { StudentData } from './api';

const CLAVE = 'gymaccess.alumno.datos';

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Huella corta del token (FNV-1a): ata la copia a la sesión sin guardar el token dos veces. */
function huella(token: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) h = Math.imul(h ^ token.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

const esObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const conEjercicios = (r: unknown) => esObjeto(r) && typeof r.id === 'string' && Array.isArray(r.exercises);

function esAlumno(d: unknown): d is StudentData {
  return (
    esObjeto(d) &&
    typeof d.name === 'string' &&
    typeof d.paidUntil === 'string' &&
    typeof d.planLabel === 'string' &&
    esObjeto(d.settings) &&
    (d.routine === null || conEjercicios(d.routine)) &&
    Array.isArray(d.myRoutines) &&
    d.myRoutines.every(conEjercicios) &&
    Array.isArray(d.workouts) &&
    d.workouts.every(esObjeto)
  );
}

export function guardarCopia(token: string, data: StudentData, almacen?: Almacen) {
  try {
    (almacen ?? localStorage).setItem(CLAVE, JSON.stringify({ v: 1, dni: data.dni, huella: huella(token), data }));
  } catch {
    /* sin almacenamiento o lleno: no hay modo sin conexión */
  }
}

/** La copia, solo si está bien formada y es de la sesión actual. */
export function leerCopia(token: string, almacen?: Almacen): StudentData | null {
  try {
    const c: unknown = JSON.parse((almacen ?? localStorage).getItem(CLAVE) ?? 'null');
    if (!esObjeto(c) || c.v !== 1 || c.huella !== huella(token)) return null;
    return esAlumno(c.data) && c.data.dni === c.dni ? c.data : null;
  } catch {
    return null;
  }
}

export function borrarCopia(almacen?: Almacen) {
  try {
    (almacen ?? localStorage).removeItem(CLAVE);
  } catch {
    /* ignorar */
  }
}
