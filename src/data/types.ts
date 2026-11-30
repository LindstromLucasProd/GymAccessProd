import type { PlanRutina } from '../lib/planRutina';
export type PlanId = 'mensual' | 'trimestral' | 'anual' | 'dia';
export type MethodId = 'transferencia' | 'efectivo' | 'mercadopago';

/**
 * Datos fijos de cada plan. Los PRECIOS viven solo en la base (tabla planes) y solo los ve el administrador.
 * `months`: duración en meses de calendario (del día 5 al día 5 del mes siguiente); null = plan por día.
 */
export type Plan = { id: PlanId; label: string; short: string; months: number | null };

export const PLANS: Record<PlanId, Plan> = {
  mensual: { id: 'mensual', label: 'Mensual pase libre', short: 'Mensual', months: 1 },
  trimestral: { id: 'trimestral', label: 'Trimestral', short: 'Trimestral', months: 3 },
  anual: { id: 'anual', label: 'Anual', short: 'Anual', months: 12 },
  dia: { id: 'dia', label: 'Día suelto', short: 'Día', months: null },
};
/** "1 mes", "3 meses", "1 día": para mostrar sin precios. */
export const planDuration = (p: Plan) => (p.months === null ? '1 día' : p.months === 1 ? '1 mes' : `${p.months} meses`);
export const PLAN_LIST = Object.values(PLANS);

export const METHODS: Record<MethodId, { id: MethodId; label: string; short: string }> = {
  transferencia: { id: 'transferencia', label: 'Transferencia', short: 'Transf.' },
  efectivo: { id: 'efectivo', label: 'Efectivo', short: 'Efectivo' },
  mercadopago: { id: 'mercadopago', label: 'Mercado Pago', short: 'MP' },
};
export const METHOD_LIST = Object.values(METHODS);

export type Member = {
  dni: string;
  /** Lo que se muestra en pantalla: «Apellido, Nombre». Si el alumno todavía no tiene apellido separado, es solo el nombre. */
  name: string;
  /** Nombre de pila (puede tener más de una palabra). */
  firstName?: string;
  /** Apellido. Los alumnos viejos pueden no tenerlo hasta que se los separe desde la ficha. */
  lastName?: string;
  phone?: string;
  plan: PlanId;
  /** Último día cubierto por la cuota (YYYY-MM-DD, inclusive). */
  paidUntil: string;
  /** Día del mes en que arranca el ciclo de la cuota (el "5" de "del 5 al 5"). */
  cycleDay?: number;
  joined: string;
  routineId?: string;
  /** Cuándo se lo dio de baja (fecha y hora de la base). Sin dato = alumno activo. */
  baja?: string;
  /** Foto (nombre del archivo en el depósito privado). Es opcional. */
  foto?: string;
};

/**
 * Una fila de pago. Un pago mixto son dos filas con el mismo `group`.
 * `dni` null = venta sin alumno; `plan` null = el cobro fue solo de productos (Caja).
 */
export type Payment = { id: string; dni: string | null; amount: number; method: MethodId; plan: PlanId | null; at: number; group?: string };

export type EntryResult = 'ok' | 'no' | 'unk';
export type Entry = {
  id: string;
  dni: string;
  at: number;
  result: EntryResult;
};

/** Fotos opcionales de la máquina: una al inicio y otra al final del recorrido (rutas dentro del bucket `ejercicios`). */
export type ExercisePhotos = { start?: string; end?: string };
/** Tipo de una serie: sin marca es una serie normal; `warm` es de calentamiento y `drop` de descarga. */
export type SetKind = 'warm' | 'drop';
/** Lo que hay que hacer en una serie. */
export type SetTarget = { reps: number; kg: number; tipo?: SetKind };
/**
 * Un ejercicio de la rutina. `sets`, `reps` y `kg` siempre están (resumen: cantidad de series y la primera serie).
 * `perSet`: si el profe dividió las series, el detalle de cada una (entonces `sets` = perSet.length).
 * `rest`: descanso en segundos al terminar cada serie (undefined = el de siempre, 90 s; 0 = sin descanso).
 */
export type Exercise = {
  id: string;
  name: string;
  sets: number;
  reps: number;
  kg: number;
  perSet?: SetTarget[];
  rest?: number;
  photos?: ExercisePhotos;
  /** Enlazado con el ejercicio siguiente en una superserie. */
  superset?: boolean;
  /** Nota del profe para el alumno. */
  note?: string;
  /** Solo en rutinas armadas por días y bloques: lo que se muestra al entrenar (no se guarda en la lista simple). */
  guia?: GuiaEjercicio;
};
/** Detalle de una fila del plan para la pantalla de entrenar. */
export type GuiaEjercicio = { bloque: string; reps: string; carga: string; tecnica: string; nota: string };
export const DEFAULT_REST = 90;
/** Lo que corresponde hacer en la serie `i` (0 = primera). */
export const targetOf = (e: Exercise, i: number): SetTarget => e.perSet?.[Math.min(i, e.perSet.length - 1)] ?? { reps: e.reps, kg: e.kg };
export const restOf = (e: Exercise) => e.rest ?? DEFAULT_REST;
/**
 * `exercises` es la lista simple que lee la app del alumno. Si la rutina se armó en el editor nuevo, `plan` trae los días,
 * bloques y técnicas, y `exercises` es el Día 1 de la última versión publicada.
 */
export type Routine = {
  id: string;
  title: string;
  exercises: Exercise[];
  plan?: PlanRutina;
  /** Carpeta en la que está (sin carpeta = suelta). */
  folderId?: string;
  /** Rutina de un solo día guardada sin publicar (todavía no se puede asignar). Las de plan usan `plan.estado`. */
  draft?: boolean;
  /** Para qué es y para qué nivel (rutinas de un solo día; las de plan lo traen en `plan`). */
  goal?: 'hip' | 'fue' | 'gra' | 'res' | 'sal';
  level?: 1 | 2 | 3;
};

/** Colores de las carpetas de rutinas (variables `--g-<color>` y `--g-<color>S` del tema). */
export const FOLDER_COLORS = ['hip', 'fue', 'gra', 'res', 'sal', 'ocr'] as const;
export type FolderColor = (typeof FOLDER_COLORS)[number];
export const FOLDER_COLOR_NAME: Record<FolderColor, string> = {
  hip: 'Violeta',
  fue: 'Azul',
  gra: 'Rosa',
  res: 'Turquesa',
  sal: 'Verde',
  ocr: 'Ocre',
};
/** Carpeta con la que el personal ordena las rutinas. */
export type Folder = { id: string; name: string; color: FolderColor };
export const MAX_FOLDER_NAME = 40;

/** Un ejercicio dentro de una sesión registrada. */
export type LoggedExercise = {
  name: string;
  /** [reps, kg] por serie */
  sets: [number, number][];
};

export type WorkoutLog = {
  id: string;
  dni: string;
  routineId: string;
  title: string;
  /** Fin de la sesión. */
  at: number;
  sets: number;
  volume: number;
  minutes: number;
  items?: LoggedExercise[];
};

export type DB = {
  /** Los alumnos activos: son los que cuentan en listas, números y buscadores. */
  members: Member[];
  /** Los dados de baja: solo para mostrar su nombre y su ficha (y reactivarlos o borrarlos). */
  bajas: Member[];
  payments: Payment[];
  entries: Entry[];
  routines: Routine[];
  folders: Folder[];
  workouts: WorkoutLog[];
};

/** UUID v4 (sirve también en http de red local, donde crypto.randomUUID no existe). */
export const uid = () => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
