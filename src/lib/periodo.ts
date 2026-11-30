import { addDays, diaSemana } from './dates';

/** Cómo se mira un período: un día, una semana (lunes a domingo) o un mes calendario. */
export type Vista = 'dia' | 'semana' | 'mes';
export const VISTAS: { id: Vista; label: string }[] = [
  { id: 'dia', label: 'Día' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
];

export type Tramo = { desde: string; hasta: string };

const pad = (n: number) => String(n).padStart(2, '0');
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const ultimoDelMes = (año: number, mes: number) => new Date(Date.UTC(año, mes, 0)).getUTCDate();

/** Primer y último día (claves AAAA-MM-DD, inclusive) del período que contiene a `ref`. */
export function tramoDe(vista: Vista, ref: string): Tramo {
  if (vista === 'dia') return { desde: ref, hasta: ref };
  if (vista === 'semana') {
    const atras = (diaSemana(ref) + 6) % 7; // lunes = 0
    const lunes = addDays(ref, -atras);
    return { desde: lunes, hasta: addDays(lunes, 6) };
  }
  const año = Number(ref.slice(0, 4));
  const mes = Number(ref.slice(5, 7));
  return { desde: `${año}-${pad(mes)}-01`, hasta: `${año}-${pad(mes)}-${pad(ultimoDelMes(año, mes))}` };
}

/** Un día cualquiera del período que está `n` períodos antes (negativo) o después. */
export function moverPeriodo(vista: Vista, ref: string, n: number): string {
  if (vista === 'dia') return addDays(ref, n);
  if (vista === 'semana') return addDays(ref, 7 * n);
  const i = Number(ref.slice(0, 4)) * 12 + (Number(ref.slice(5, 7)) - 1) + n;
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}-01`;
}

/** Todos los días del tramo (claves), recortados a `hasta` si se pasa (por ejemplo, hasta hoy). */
export function diasDelTramo(t: Tramo, tope?: string): string[] {
  const fin = tope && tope < t.hasta ? tope : t.hasta;
  const out: string[] = [];
  for (let k = t.desde; k <= fin; k = addDays(k, 1)) out.push(k);
  return out;
}

const corto = (k: string) => `${Number(k.slice(8, 10))} de ${MESES[Number(k.slice(5, 7)) - 1].slice(0, 3)}.`;
const mayuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

/** El título del período: «Hoy», «Esta semana», «Semana del 17 al 23 de nov.», «Noviembre 2026»… */
export function etiquetaPeriodo(vista: Vista, ref: string, today: string, diaLargo: (k: string) => string): string {
  const t = tramoDe(vista, ref);
  const actual = t.desde <= today && today <= t.hasta;
  if (vista === 'dia') return diaLargo(ref);
  if (vista === 'semana') {
    if (actual) return 'Esta semana';
    const mismoMes = t.desde.slice(0, 7) === t.hasta.slice(0, 7);
    return mismoMes
      ? `Semana del ${Number(t.desde.slice(8, 10))} al ${corto(t.hasta)}`
      : `Semana del ${corto(t.desde)} al ${corto(t.hasta)}`;
  }
  const nombre = mayuscula(MESES[Number(ref.slice(5, 7)) - 1]);
  return actual ? `Este mes · ${nombre}` : `${nombre} ${ref.slice(0, 4)}`;
}
