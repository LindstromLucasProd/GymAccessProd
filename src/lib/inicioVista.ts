/** Textos y reglas de dibujo del Inicio que no dependen de React (para poder probarlos). */
import { COLUMNAS, compactar, type Widget } from './widgets';

/** Primera hora que se muestra de Asistencia en el celular: lo que pasó recién y lo que falta (14 a 22 h). */
export const HORA_DESDE_CELULAR = 14;

/** Qué barras se dibujan: en el celular, de las 14 h en adelante (si «Ahora» es anterior, desde esa hora). */
export function indicesVisibles(horas: number[], ahora: number, celular: boolean): number[] {
  const todos = horas.map((_, i) => i);
  if (!celular) return todos;
  const desde = ahora >= 0 && horas[ahora] < HORA_DESDE_CELULAR ? horas[ahora] : HORA_DESDE_CELULAR;
  const vis = todos.filter((i) => horas[i] >= desde);
  return vis.length ? vis : todos;
}

/**
 * Etiquetas del eje de Asistencia según lo que mide la tarjeta (px): desde 700 todas las horas; de 500 a 699 una de cada dos;
 * menos de 500 una de cada tres. «Ahora» siempre se rotula y sus vecinas se callan para no pisarlo.
 * En el celular van solo la primera, «Ahora», las 19 h y la última.
 */
export function etiquetasEje(horas: number[], ahora: number, ancho: number, celular = false): (string | null)[] {
  if (celular) {
    const fijas = new Set([horas[0], 19, horas.at(-1)]);
    return horas.map((h, i) => (i === ahora ? 'Ahora' : Math.abs(i - ahora) > 1 && fijas.has(h) ? `${h} h` : null));
  }
  const paso = ancho >= 700 ? 1 : ancho >= 500 ? 2 : 3;
  return horas.map((h, i) => {
    if (i === ahora) return 'Ahora';
    if (paso > 1 && Math.abs(i - ahora) === 1) return null;
    return i % paso === 0 ? `${h} h` : null;
  });
}

/**
 * Instante del último dato que llegó bien si se perdió la conexión, o si las consultas fallan aun estando online
 * (null: todo en orden).
 */
export function sinConexionDesde(online: boolean, fallo: boolean, ultimoOk: number): number | null {
  return online && !fallo ? null : ultimoOk;
}

/** «32 pagos este mes» pasa a «32 pagos en noviembre» (el nombre del mes en curso, minúscula). */
export function textoPagos(sub: string | undefined, mes: string): string {
  return (sub ?? '').replace(/ este mes$/, ` en ${mes}`);
}

/** Texto bajo la cifra de «En el gimnasio». */
export function textoAdentro(n: number, fuera: boolean): string {
  if (fuera) return 'el gimnasio está cerrado';
  return n === 0 ? 'nadie entrenando ahora' : 'entrenando ahora';
}

/** Texto bajo la cifra de «Ingresos» de hoy. */
export function textoIngresos(n: number, desde: number | undefined, fuera: boolean): string {
  if (n === 0) return 'todavía no entró nadie hoy';
  if (fuera || desde === undefined) return n === 1 ? 'persona entró hoy' : 'personas entraron hoy';
  return `${n === 1 ? 'persona entró' : 'personas entraron'} desde las ${desde} h`;
}

/** Texto bajo la cifra de «Alumnos activos» (null: gimnasio nuevo, sin ningún alumno). */
export function textoActivos(total: number, altas: number): string | null {
  if (total === 0) return null;
  return altas > 0 ? `con la cuota al día · +${altas} este mes` : 'con la cuota al día';
}

/** Texto bajo la cifra de «Cuotas vencidas». */
export function textoVencidas(n: number, monto: string | undefined): string {
  if (n === 0) return 'nadie debe cuotas';
  return monto ? `${monto} sin cobrar` : `${n === 1 ? 'alumno' : 'alumnos'} con la cuota vencida`;
}

/** Nombre de cada filtro de Movimientos, en plural, para el «No hubo … hoy». */
export const VACIO_FILTRO = { todos: 'movimientos', cobro: 'cobros', venta: 'ventas', gasto: 'gastos' } as const;

/** La etiqueta de un ingreso en «Últimos ingresos»: texto y color (el DNI sin registrar no es ni verde ni rojo). */
export function etiquetaIngreso(
  resultado: 'ok' | 'no' | 'unk' | undefined,
  label: string | undefined,
): { texto: string; tono: 'ok' | 'warn' | 'no' | 'neutro' } {
  if (resultado === 'unk') return { texto: 'No registrado', tono: 'neutro' };
  if (resultado === 'no') return { texto: 'Vencida · no entró', tono: 'no' };
  if (label && label !== 'OK') return { texto: label, tono: 'warn' };
  return { texto: 'Al día', tono: 'ok' };
}

/** «hora pico» → «Pico del día»; «día con más gente» → «Día con más gente». */
export function textoPico(sub: string | undefined): string {
  if (!sub || sub === 'hora pico') return 'Pico del día';
  return sub.charAt(0).toUpperCase() + sub.slice(1);
}

/** Widgets que muestran plata de Caja: sin permiso de Caja no se dibujan. */
const DE_CAJA: Widget['type'][] = ['recaudacion', 'movimientos', 'pagosHoy'];

/**
 * El diseño que ve quien no tiene permiso de Caja: sin los widgets de plata, y cada hueco que dejan
 * lo ocupa el widget que tiene a la derecha (o el último de la fila): Asistencia y Últimos ingresos crecen.
 */
export function paraSinCaja(lista: Widget[]): Widget[] {
  const resto = lista.filter((w) => !DE_CAJA.includes(w.type));
  const filas = new Map<number, Widget[]>();
  for (const w of resto) filas.set(w.y, [...(filas.get(w.y) ?? []), w]);
  const salida: Widget[] = [];
  for (const fila of filas.values()) {
    fila.sort((a, b) => a.x - b.x);
    let cursor = 0;
    for (const w of fila) {
      salida.push({ ...w, x: cursor, w: w.x + w.w - cursor });
      cursor = w.x + w.w;
    }
    if (cursor < COLUMNAS) {
      const ultima = salida.length - 1;
      salida[ultima] = { ...salida[ultima], w: salida[ultima].w + COLUMNAS - cursor };
    }
  }
  return compactar(salida);
}
