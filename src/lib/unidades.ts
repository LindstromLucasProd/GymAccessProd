// Unidad de peso del alumno. Todo se guarda SIEMPRE en kg (rutinas, entrenamientos, peso corporal):
// la unidad solo cambia cómo se muestra y de a cuánto suben los botones.
export type Unit = 'kg' | 'lb';

export const LB_PER_KG = 2.20462262;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** kg → lo que se muestra en la unidad elegida (sin redondear). */
export const toUnit = (kg: number, u: Unit) => (u === 'lb' ? kg * LB_PER_KG : kg);
/** Lo que escribió el alumno en su unidad → kg (3 decimales: alcanza para volver al mismo número en pantalla). */
export const fromUnit = (v: number, u: Unit) => Math.round((u === 'lb' ? v / LB_PER_KG : v) * 1000) / 1000;

/** "42,5" (sin la unidad). */
export const fmtPeso = (kg: number, u: Unit) => String(r1(toUnit(kg, u))).replace('.', ',');
/** "42,5 kg" / "93,7 lb". */
export const fmtPesoU = (kg: number, u: Unit) => `${fmtPeso(kg, u)} ${u}`;

/** Altura: se guarda en cm; en modo lb se muestra y se escribe en pies y pulgadas. */
export const cmToFtIn = (cm: number) => {
  const total = Math.round(cm / 2.54);
  return { ft: Math.floor(total / 12), inch: total % 12 };
};
export const ftInToCm = (ft: number, inch: number) => Math.round((ft * 12 + inch) * 2.54);
export const fmtAltura = (cm: number, u: Unit) => {
  if (u === 'kg') return `${cm} cm`;
  const { ft, inch } = cmToFtIn(cm);
  return `${ft}'${inch}"`;
};

/** Texto de un campo numérico: acepta coma o punto. null si está vacío; NaN si no es un número. */
export const leerCampo = (t: string) => {
  const s = t.trim().replace(',', '.');
  return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};

/** Lo que muestran los campos de altura. Siempre se deriva de los cm guardados, nunca al revés. */
export type TextosAltura = { cm: string; ft: string; inch: string };
export const textosAltura = (cm: number | null): TextosAltura => {
  if (cm === null) return { cm: '', ft: '', inch: '' };
  const { ft, inch } = cmToFtIn(cm);
  return { cm: String(cm), ft: String(ft), inch: String(inch) };
};
/**
 * Altura en cm. Sin borrador (el alumno no tocó el campo en esta unidad) es la que ya había, sin reconvertir:
 * pasar por pies y pulgadas redondea (171 cm → 5'7" → 170 cm). Vacío = null; NaN si no es válido.
 */
export const alturaActual = (cm: number | null, borrador: TextosAltura | null, u: Unit) => {
  if (!borrador) return cm;
  if (u === 'kg') return leerCampo(borrador.cm);
  const ft = leerCampo(borrador.ft);
  const inch = leerCampo(borrador.inch);
  if (ft === null && inch === null) return null;
  if (Number.isNaN(ft) || Number.isNaN(inch) || (ft ?? 0) > 9 || (inch ?? 0) > 11) return NaN;
  return ftInToCm(ft ?? 0, inch ?? 0);
};

/** Sube o baja el peso un paso (2,5 kg o 5 lb) y devuelve kg. Nunca baja de 0. */
export const stepPeso = (kg: number, dir: 1 | -1, u: Unit) => {
  const step = u === 'lb' ? 5 : 2.5;
  return fromUnit(Math.max(0, r1(r1(toUnit(kg, u)) + dir * step)), u);
};
