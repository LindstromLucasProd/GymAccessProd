/**
 * Herramientas del asistente del alumno. Todas son de SOLO LECTURA y pasan por funciones de la base que reciben el token
 * de sesión del alumno: el modelo no escribe SQL, no elige de quién son los datos y no tiene con qué modificar nada.
 * Los números (récords, 1RM, totales) los calcula la base; el modelo solo los redacta.
 *
 * Carpeta con «_»: Vercel no la publica como función (solo la usa api/asistente.ts).
 */

/** JSON Schema de los parámetros (el mismo formato sirve para Claude y para Ollama). */
type Esquema = { type: 'object'; properties: Record<string, { type: string; description: string }>; required: string[] };
export type Herramienta = { nombre: string; descripcion: string; parametros: Esquema };

export const HERRAMIENTAS: Herramienta[] = [
  {
    nombre: 'mis_ejercicios',
    descripcion:
      'Lista los ejercicios que el alumno registró en sus entrenamientos, con cuántas sesiones y la última fecha. Usala para saber el nombre exacto de un ejercicio.',
    parametros: { type: 'object', properties: {}, required: [] },
  },
  {
    nombre: 'records_ejercicio',
    descripcion:
      'Récords personales (PR) del alumno en un ejercicio: mayor peso con sus repeticiones, mejor 1RM estimado (fórmula de Epley), más repeticiones en una serie y la última vez que lo hizo. Busca sin importar mayúsculas, acentos ni el orden de las palabras.',
    parametros: {
      type: 'object',
      properties: { ejercicio: { type: 'string', description: 'Nombre o parte del nombre del ejercicio, por ejemplo «press banca».' } },
      required: ['ejercicio'],
    },
  },
  {
    nombre: 'historial_ejercicio',
    descripcion: 'Las últimas sesiones del alumno en un ejercicio, con cada serie como [repeticiones, kg]. Sirve para ver progreso.',
    parametros: {
      type: 'object',
      properties: {
        ejercicio: { type: 'string', description: 'Nombre o parte del nombre del ejercicio.' },
        cantidad: { type: 'integer', description: 'Cuántas sesiones traer, de 1 a 10 (por defecto 5).' },
      },
      required: ['ejercicio'],
    },
  },
  {
    nombre: 'resumen_periodo',
    descripcion:
      'Totales del alumno entre dos fechas (formato AAAA-MM-DD, hasta 366 días): entrenamientos, días entrenados, series, volumen en kg y minutos. Usá la fecha de hoy de los datos del alumno: «este mes» es desde el día 1 del mes actual hasta hoy; «esta semana», desde el lunes; «el mes pasado», el mes calendario anterior completo.',
    parametros: {
      type: 'object',
      properties: {
        desde: { type: 'string', description: 'Primera fecha, AAAA-MM-DD.' },
        hasta: { type: 'string', description: 'Última fecha, AAAA-MM-DD.' },
      },
      required: ['desde', 'hasta'],
    },
  },
];

export type Rpc = (nombre: string, args: Record<string, unknown>) => Promise<unknown>;

const texto = (x: unknown, max = 80) =>
  typeof x === 'string'
    ? x
        .replace(/[\r\n\t]/g, ' ')
        .trim()
        .slice(0, max)
    : '';
const fecha = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) ? x : null);

/**
 * Corre una herramienta con los argumentos que pidió el modelo (validados acá: el modelo puede mandar cualquier cosa).
 * Devuelve SIEMPRE texto para el modelo, también ante errores (así puede corregirse o avisar), y nunca tira.
 */
export async function ejecutarHerramienta(nombre: string, args: unknown, token: string, rpc: Rpc): Promise<string> {
  const a = (args && typeof args === 'object' ? args : {}) as Record<string, unknown>;
  try {
    let r: unknown;
    switch (nombre) {
      case 'mis_ejercicios':
        r = await rpc('alumno_ejercicios', { p_token: token });
        break;
      case 'records_ejercicio': {
        const ejercicio = texto(a.ejercicio);
        if (!ejercicio) return 'Error: falta el nombre del ejercicio.';
        r = await rpc('alumno_records', { p_token: token, p_ejercicio: ejercicio });
        break;
      }
      case 'historial_ejercicio': {
        const ejercicio = texto(a.ejercicio);
        if (!ejercicio) return 'Error: falta el nombre del ejercicio.';
        const n = Math.min(10, Math.max(1, Math.trunc(Number(a.cantidad)) || 5));
        r = await rpc('alumno_historial_ejercicio', { p_token: token, p_ejercicio: ejercicio, p_limite: n });
        break;
      }
      case 'resumen_periodo': {
        const desde = fecha(a.desde);
        const hasta = fecha(a.hasta);
        if (!desde || !hasta) return 'Error: las fechas van en formato AAAA-MM-DD.';
        r = await rpc('alumno_resumen_periodo', { p_token: token, p_desde: desde, p_hasta: hasta });
        break;
      }
      default:
        return `Error: no existe la herramienta «${texto(nombre, 40)}».`;
    }
    if (r === null) return 'Error: la sesión del alumno venció.';
    if (Array.isArray(r) && !r.length) return 'Sin datos: el alumno no tiene registros que coincidan.';
    return JSON.stringify(r).slice(0, 6000);
  } catch {
    return 'Error: no se pudieron leer los datos en este momento.';
  }
}
