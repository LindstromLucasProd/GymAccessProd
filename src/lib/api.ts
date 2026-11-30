// Llamadas de la puerta y de la app del alumno. Nunca leen tablas, solo funciones de la base.
// El alumno activa su cuenta con DNI + el código de recepción (ahí crea su PIN) y después entra con DNI + PIN.
// Las dos cosas devuelven un token de sesión: todas sus llamadas mandan ESE token, nunca el DNI solo.
import type { Exercise, LoggedExercise, PlanId, Routine } from '../data/types';
import {
  ejercicioDesdeBase,
  ejercicioHaciaBase,
  hechosDesdeBase,
  hechoHaciaBase,
  type EjercicioBase,
  type EjercicioHechoBase,
} from './mapeo';
import { generarEnLotes, type EstadoCodigo, type FilaAcceso, type FilaCodigo, type ModoCodigos, type RespuestaLote } from './credenciales';
import { normalizarPlan } from './planRutina';
import { rutinaDeSesion } from './planSemanal';
import { errMsg, supabase } from './supabase';
import type { Unit } from './unidades';

// ─── Sesión del alumno ───────────────────────────────────────────────────────
const CLAVE_TOKEN = 'gymaccess.alumno.token';
let token: string | null = null;

/** Token guardado en este teléfono (o null). */
export function studentToken(): string | null {
  if (token) return token;
  try {
    token = localStorage.getItem(CLAVE_TOKEN);
    // Versiones viejas guardaban el DNI solo: ya no sirve para entrar.
    localStorage.removeItem('gymaccess.alumno');
  } catch {
    /* sin almacenamiento */
  }
  return token;
}

function guardarToken(t: string | null) {
  token = t;
  try {
    if (t) localStorage.setItem(CLAVE_TOKEN, t);
    else localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    /* sin almacenamiento: la sesión dura lo que la pestaña */
  }
}

function tokenOError(): string {
  const t = studentToken();
  if (!t) throw new Error('Tu sesión venció: volvé a ingresar con tu DNI y PIN');
  return t;
}

/** Ingreso del alumno con DNI + PIN. Devuelve null si entró, o el mensaje para mostrar. */
export async function studentLogin(dni: string, pin: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('alumno_ingresar', { p_dni: dni, p_pin: pin });
  if (error) throw new Error(errMsg(error));
  const r = data as { ok: boolean; token?: string; motivo?: string };
  if (r.ok && r.token) {
    guardarToken(r.token);
    return null;
  }
  if (r.motivo === 'bloqueado') return 'Demasiados intentos con este DNI. Probá más tarde o pedí ayuda en recepción.';
  if (r.motivo === 'ocupado') return 'Hay demasiados intentos ahora. Probá en unos minutos.';
  return 'DNI o PIN incorrectos. Si es tu primera vez, volvé al inicio y tocá «Registrarse».';
}

/**
 * Activación de la cuenta: DNI + código de recepción + el PIN que elige el alumno. Si sale bien queda adentro.
 * Devuelve null si entró, o qué falló: el código (incorrecto, vencido o ya usado), el PIN (muy fácil) o el freno global.
 */
export async function studentActivate(
  dni: string,
  codigo: string,
  pin: string,
): Promise<null | { campo: 'codigo' | 'pin'; mensaje: string }> {
  const { data, error } = await supabase.rpc('alumno_activar', { p_dni: dni, p_codigo: codigo, p_pin: pin });
  if (error) throw new Error(errMsg(error));
  const r = data as { ok: boolean; token?: string; motivo?: string };
  if (r.ok && r.token) {
    guardarToken(r.token);
    return null;
  }
  if (r.motivo === 'pin_debil') return { campo: 'pin', mensaje: 'Ese PIN es muy fácil de adivinar. Elegí otro.' };
  if (r.motivo === 'ocupado') return { campo: 'codigo', mensaje: 'Hay demasiados intentos ahora. Probá en unos minutos.' };
  return { campo: 'codigo', mensaje: 'El código no es correcto, venció o ya se usó. Si no anda, pedí uno nuevo en recepción.' };
}

/** Cierra la sesión en este teléfono (también en la base). */
export async function studentLogout() {
  const t = studentToken();
  guardarToken(null);
  if (t) await supabase.rpc('alumno_salir', { p_token: t }).then(undefined, () => undefined);
}

/** Personal: genera el código de activación del alumno (se ve una sola vez; reemplaza al que tuviera sin usar). */
export async function staffNewCode(dni: string): Promise<string> {
  const { data, error } = await supabase.rpc('alumno_generar_codigo', { p_dni: dni });
  if (error) throw new Error(errMsg(error));
  return String(data);
}

/**
 * Administrador, «Olvidó su PIN»: borra el PIN del alumno, cierra sus sesiones y devuelve un código nuevo (se ve una sola vez).
 * La cuenta vuelve a «sin activar» hasta que el alumno lo use y cree otro PIN.
 */
export async function staffResetAccess(dni: string): Promise<string> {
  const { data, error } = await supabase.rpc('alumno_reiniciar_acceso', { p_dni: dni });
  if (error) throw new Error(errMsg(error));
  return String(data);
}

/**
 * Personal: genera códigos de activación para varios alumnos en lotes de 50, en serie. Vuelven solo acá: no se guardan en
 * ningún lado. Un error con código de la base deshizo la transacción del lote; sin código (corte de red) no se sabe si se guardó.
 */
export function staffNewCodes(
  dnis: readonly string[],
  modo: ModoCodigos,
  onProgreso?: (hechos: number, total: number) => void,
): Promise<FilaCodigo[]> {
  const llamar = async (lote: string[], m: ModoCodigos): Promise<RespuestaLote> => {
    const { data, error } = await supabase.rpc('alumno_generar_codigos', { p_dnis: lote, p_modo: m });
    if (error) return { error: errMsg(error), incierto: !error.code };
    const filas = (data ?? []) as { alumno_dni: string; codigo: string | null; estado: EstadoCodigo }[];
    return { filas: filas.map((f) => ({ dni: f.alumno_dni, codigo: f.codigo, estado: f.estado })) };
  };
  return generarEnLotes(dnis, modo, llamar, onProgreso);
}

/** Personal: quién activó su cuenta, cuándo entró por última vez, si está bloqueado y si tiene un código pendiente (sin hashes). */
export async function staffAcceso(): Promise<FilaAcceso[]> {
  const { data, error } = await supabase.rpc('alumnos_acceso');
  if (error) throw new Error(errMsg(error));
  type Fila = {
    alumno_dni: string;
    tiene_pin: boolean;
    desde: string | null;
    ultimo_ingreso: string | null;
    bloqueado: boolean;
    codigo_vence: string | null;
  };
  return ((data ?? []) as Fila[]).map((f) => ({
    dni: f.alumno_dni,
    tienePin: f.tiene_pin,
    desde: f.desde,
    ultimoIngreso: f.ultimo_ingreso,
    bloqueado: f.bloqueado,
    codigoVence: f.codigo_vence,
  }));
}

/** Personal: destraba a un alumno bloqueado por intentos fallidos (no cambia su PIN). */
export async function staffDesbloquear(dni: string): Promise<void> {
  const { error } = await supabase.rpc('alumno_desbloquear', { p_dni: dni });
  if (error) throw new Error(errMsg(error));
}

export type DoorResult =
  | { kind: 'ok' | 'no'; dni: string; name: string; days: number; plan: string; paidUntil: string; foto?: string }
  | { kind: 'unk'; dni: string };

/** Anota el ingreso por la puerta y devuelve qué mostrar. */
export async function doorCheckIn(dni: string): Promise<DoorResult> {
  const { data, error } = await supabase.rpc('puerta_ingreso', { p_dni: dni });
  if (error) throw new Error(errMsg(error));
  const r = data as { resultado: string; dni: string; nombre?: string; dias?: number; plan?: string; vence?: string; foto?: string | null };
  if (r.resultado === 'no_registrado') return { kind: 'unk', dni: r.dni };
  return {
    kind: r.resultado === 'permitido' ? 'ok' : 'no',
    dni: r.dni,
    name: r.nombre ?? '',
    days: r.dias ?? 0,
    plan: r.plan ?? '',
    paidUntil: r.vence ?? '',
    ...(r.foto ? { foto: r.foto } : {}),
  };
}

export type StudentWorkout = {
  id: string;
  routineId: string | null;
  title: string;
  at: number;
  sets: number;
  volume: number;
  minutes: number;
  items: LoggedExercise[];
};

/** Ajustes y datos personales del alumno. El peso va en kg y la altura en cm (la unidad solo cambia lo que se muestra). */
export type StudentSettings = {
  unit: Unit;
  /** Descanso promedio en segundos (null = el de siempre, 90 s). */
  rest: number | null;
  age: number | null;
  weightKg: number | null;
  heightCm: number | null;
  sex: 'masculino' | 'femenino' | 'otro' | 'no_dice' | null;
  /** Pitido al terminar el descanso. */
  sound: boolean;
  /** Vibración al terminar el descanso. */
  vibration: boolean;
  /** Mantener la pantalla encendida mientras se entrena. */
  screen: boolean;
  /** Cómo se muestra el descanso: 'completa' (con la cuenta) o 'barra' (solo la barra). */
  restMode: 'completa' | 'barra';
};
export const DEFAULT_SETTINGS: StudentSettings = {
  unit: 'kg',
  rest: null,
  age: null,
  weightKg: null,
  heightCm: null,
  sex: null,
  sound: true,
  vibration: true,
  screen: true,
  restMode: 'completa',
};

export type StudentData = {
  dni: string;
  name: string;
  plan: PlanId;
  planLabel: string;
  paidUntil: string;
  routine: { id: string; title: string; exercises: Exercise[]; level?: Routine['level'] } | null;
  /** Rutinas que se armó el propio alumno (máximo 8). */
  myRoutines: Routine[];
  settings: StudentSettings;
  /** Último mes. */
  workouts: StudentWorkout[];
};

/** 1, 2 o 3; cualquier otra cosa (o una base sin actualizar) queda sin nivel. */
const nivelDesdeBase = (n: unknown): Routine['level'] => (n === 1 || n === 2 || n === 3 ? n : undefined);

type AlumnoDatos = {
  dni: string;
  nombre: string;
  plan: PlanId;
  plan_nombre: string;
  vence: string;
  rutina: { id: string; titulo: string; ejercicios: EjercicioBase[]; nivel?: unknown } | null;
  mis_rutinas?: { id: string; titulo: string; ejercicios: EjercicioBase[]; plan?: unknown }[] | null;
  ajustes?: {
    unidad: string;
    descanso: number | null;
    edad: number | null;
    peso: number | null;
    altura: number | null;
    sexo: string | null;
    sonido?: unknown;
    vibracion?: unknown;
    pantalla?: unknown;
    descanso_modo?: unknown;
  } | null;
  entrenamientos: {
    id: string;
    rutina_id: string | null;
    titulo: string;
    fecha: string;
    series: number;
    volumen: number;
    minutos: number;
    ejercicios: EjercicioHechoBase[];
  }[];
};

/** Datos del alumno con sesión (solo los suyos). null si no hay sesión o venció (se borra el token guardado). */
export async function studentGet(): Promise<StudentData | null> {
  const t = studentToken();
  if (!t) return null;
  const { data, error } = await supabase.rpc('alumno_datos', { p_token: t });
  if (error) throw new Error(errMsg(error));
  if (!data) {
    guardarToken(null);
    return null;
  }
  const d = data as AlumnoDatos;
  return {
    dni: d.dni,
    name: d.nombre,
    plan: d.plan,
    planLabel: d.plan_nombre,
    paidUntil: d.vence,
    routine: d.rutina
      ? {
          id: d.rutina.id,
          title: d.rutina.titulo,
          exercises: (d.rutina.ejercicios ?? []).map(ejercicioDesdeBase),
          level: nivelDesdeBase(d.rutina.nivel),
        }
      : null,
    myRoutines: (d.mis_rutinas ?? []).map((r) => {
      const plan = normalizarPlan(r.plan);
      return { id: r.id, title: r.titulo, exercises: (r.ejercicios ?? []).map(ejercicioDesdeBase), ...(plan ? { plan } : {}) };
    }),
    settings: d.ajustes
      ? {
          unit: d.ajustes.unidad === 'lb' ? 'lb' : 'kg',
          rest: d.ajustes.descanso,
          age: d.ajustes.edad,
          weightKg: d.ajustes.peso === null ? null : Number(d.ajustes.peso),
          heightCm: d.ajustes.altura,
          sex:
            d.ajustes.sexo === 'masculino' || d.ajustes.sexo === 'femenino' || d.ajustes.sexo === 'otro' || d.ajustes.sexo === 'no_dice'
              ? d.ajustes.sexo
              : null,
          // Si la base todavía no trae estas columnas (o son de otro tipo), se usan los defaults.
          sound: typeof d.ajustes.sonido === 'boolean' ? d.ajustes.sonido : DEFAULT_SETTINGS.sound,
          vibration: typeof d.ajustes.vibracion === 'boolean' ? d.ajustes.vibracion : DEFAULT_SETTINGS.vibration,
          screen: typeof d.ajustes.pantalla === 'boolean' ? d.ajustes.pantalla : DEFAULT_SETTINGS.screen,
          restMode: d.ajustes.descanso_modo === 'barra' ? 'barra' : DEFAULT_SETTINGS.restMode,
        }
      : DEFAULT_SETTINGS,
    workouts: d.entrenamientos.map((w) => ({
      id: w.id,
      routineId: w.rutina_id,
      title: w.titulo,
      at: new Date(w.fecha).getTime(),
      sets: w.series,
      volume: Number(w.volumen),
      minutes: w.minutos,
      items: hechosDesdeBase(w.ejercicios),
    })),
  };
}

/** Para el personal: datos personales y ajustes que cargó un alumno (null si no cargó nada). */
export async function staffGetProfile(dni: string): Promise<StudentSettings | null> {
  const { data, error } = await supabase.rpc('alumno_perfil', { p_dni: dni });
  if (error) throw new Error(errMsg(error));
  if (!data) return null;
  const a = data as NonNullable<AlumnoDatos['ajustes']>;
  return {
    unit: a.unidad === 'lb' ? 'lb' : 'kg',
    rest: a.descanso,
    age: a.edad,
    weightKg: a.peso === null ? null : Number(a.peso),
    heightCm: a.altura,
    sex: a.sexo === 'masculino' || a.sexo === 'femenino' || a.sexo === 'otro' || a.sexo === 'no_dice' ? a.sexo : null,
    sound: DEFAULT_SETTINGS.sound,
    vibration: DEFAULT_SETTINGS.vibration,
    screen: DEFAULT_SETTINGS.screen,
    restMode: DEFAULT_SETTINGS.restMode,
  };
}

/** Crea o actualiza una rutina propia del alumno (la base acepta hasta 8). */
export async function studentSaveRoutine(r: Routine) {
  const { error } = await supabase.rpc('alumno_guardar_rutina', {
    p_token: tokenOError(),
    p_rutina: { id: r.id, titulo: r.title, ejercicios: r.exercises.map(ejercicioHaciaBase), plan: r.plan ?? null },
  });
  if (error) throw new Error(errMsg(error));
}

export async function studentDeleteRoutine(id: string) {
  const { error } = await supabase.rpc('alumno_borrar_rutina', { p_token: tokenOError(), p_id: id });
  if (error) throw new Error(errMsg(error));
}

export async function studentSaveSettings(s: StudentSettings) {
  const { error } = await supabase.rpc('alumno_guardar_ajustes', {
    p_token: tokenOError(),
    p_ajustes: {
      unidad: s.unit,
      descanso: s.rest,
      edad: s.age,
      peso: s.weightKg,
      altura: s.heightCm,
      sexo: s.sex,
      sonido: s.sound,
      vibracion: s.vibration,
      pantalla: s.screen,
      descanso_modo: s.restMode,
    },
  });
  if (error) throw new Error(errMsg(error));
}

/** Cuántas personas están entrenando ahora (solo el número; lo puede pedir cualquiera). */
export async function gymActivity(): Promise<number> {
  const { data, error } = await supabase.rpc('gimnasio_actividad');
  if (error) throw new Error(errMsg(error));
  return Number(data ?? 0);
}

/** Personal: quiénes están entrenando ahora y desde qué hora. */
export async function gymActiveList(): Promise<{ dni: string; name: string; since: number }[]> {
  const { data, error } = await supabase.rpc('gimnasio_quienes');
  if (error) throw new Error(errMsg(error));
  return ((data ?? []) as { dni: string; nombre: string; desde: string }[]).map((r) => ({
    dni: r.dni,
    name: r.nombre,
    since: Date.parse(r.desde),
  }));
}

/** Pasado este tiempo, un guardado sin respuesta cuenta como fallo (se reintenta). */
const ESPERA_GUARDADO_MS = 15_000;

/** Guarda un entrenamiento terminado. */
export async function studentLogWorkout(w: {
  id: string;
  routineId: string;
  title: string;
  sets: number;
  volume: number;
  minutes: number;
  items: LoggedExercise[];
  /** Hora en que terminó (ms): si se guarda más tarde, queda con la fecha real. */
  end: number;
}) {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), ESPERA_GUARDADO_MS);
  try {
    const { error } = await supabase
      .rpc('alumno_guardar_entrenamiento', {
        p_token: tokenOError(),
        p_entrenamiento: {
          id: w.id, // la base ignora un envío repetido con el mismo id
          rutina_id: w.routineId,
          titulo: w.title,
          series: w.sets,
          volumen: w.volume,
          minutos: w.minutes,
          fin: new Date(w.end).toISOString(),
          ejercicios: w.items.map(hechoHaciaBase),
        },
      })
      .abortSignal(corte.signal);
    if (error) throw new Error(corte.signal.aborted ? 'La conexión tardó demasiado. Revisá internet y probá de nuevo.' : errMsg(error));
  } finally {
    clearTimeout(reloj);
  }
}

/** Lo que toca hoy según el plan semanal publicado (para el alumno con sesión). */
export type PlanHoy =
  | { modo: 'sesion'; diaSemana: number; routine: Routine }
  | { modo: 'descanso' | 'cerrado' | 'vacio'; diaSemana: number };

type PlanHoyBase = {
  modo: 'sesion' | 'descanso' | 'cerrado' | 'vacio';
  dia_semana: number;
  dia?: number;
  rutina?: { id: string; titulo: string; ejercicios: EjercicioBase[] | null; plan: unknown; nivel?: unknown };
};

/** La sesión de hoy del plan semanal. null si no hay plan publicado o si la base todavía no lo tiene (falta schema.sql). Cualquier otro error se lanza: no es lo mismo que «no hay plan». */
export async function studentPlanHoy(): Promise<PlanHoy | null> {
  const t = studentToken();
  if (!t) return null;
  const { data, error } = await supabase.rpc('alumno_plan_hoy', { p_token: t });
  if (error) {
    if (error.code === 'PGRST202') return null; // la base todavía no tiene la función
    throw new Error(errMsg(error));
  }
  if (!data) return null;
  const d = data as PlanHoyBase;
  if (!['sesion', 'descanso', 'cerrado', 'vacio'].includes(d.modo)) return null;
  if (d.modo !== 'sesion' || !d.rutina) return { modo: d.modo === 'sesion' ? 'vacio' : d.modo, diaSemana: d.dia_semana };
  const plan = normalizarPlan(d.rutina.plan);
  const base: Routine = {
    id: d.rutina.id,
    title: d.rutina.titulo,
    exercises: (d.rutina.ejercicios ?? []).map(ejercicioDesdeBase),
    ...(plan ? { plan } : {}),
    level: nivelDesdeBase(d.rutina.nivel),
  };
  const routine = rutinaDeSesion(base, d.dia ?? 0);
  return routine.exercises.length ? { modo: 'sesion', diaSemana: d.dia_semana, routine } : { modo: 'vacio', diaSemana: d.dia_semana };
}
