import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { addDays, addMonthsAnchored, dayKey, diffDays, startOfDayMs } from '../lib/dates';
import { quitarDeAlumno } from '../lib/archivos';
import { errMsg, fetchAll, supabase } from '../lib/supabase';
import {
  ejercicioDesdeBase,
  ejercicioHaciaBase,
  hechosDesdeBase,
  resultadoDesdeBase,
  type EjercicioBase,
  type EjercicioHechoBase,
} from '../lib/mapeo';
import { normalizarPlan } from '../lib/planRutina';
import { useZonaGimnasio } from '../lib/zonaGimnasio';
import { useAuth } from './auth';
import {
  FOLDER_COLORS,
  PLANS,
  type DB,
  type Folder,
  type FolderColor,
  type Member,
  type MethodId,
  type Payment,
  type PlanId,
  type Routine,
  type WorkoutLog,
} from './types';

// ——— estado de la cuota ———
export type StatusKind = 'ok' | 'soon' | 'over';
/** days: días que le quedan (ok/soon) o días de vencida (over). */
export type Status = { kind: StatusKind; days: number };

export const SOON_DAYS = 7;

export function memberStatus(m: Pick<Member, 'paidUntil'>, today = dayKey()): Status {
  const d = diffDays(m.paidUntil, today);
  if (d >= 0) return { kind: d <= SOON_DAYS ? 'soon' : 'ok', days: d };
  return { kind: 'over', days: -d };
}

export const statusColor = (k: StatusKind) => (k === 'over' ? 'var(--noTx)' : k === 'soon' ? 'var(--yTx)' : 'var(--tx)');

export function statusLabel(s: Status) {
  if (s.kind === 'over') return s.days === 1 ? 'día vencida' : 'días vencida';
  if (s.days === 0) return 'último día';
  return s.days === 1 ? 'día' : 'días';
}

/** Vista previa de hasta qué día queda cubierto si paga hoy (la fecha real la calcula la base). */
export function nextPaidUntil(m: Pick<Member, 'paidUntil' | 'cycleDay'> | undefined, plan: PlanId, today = dayKey()) {
  const vigente = Boolean(m && m.paidUntil >= today);
  const base = vigente ? m!.paidUntil : today;
  const months = PLANS[plan].months;
  // Día suelto: cubre hoy, sin recortar una cuota que ya estaba vigente.
  if (months === null) return base;
  // Si paga antes de vencer, la fecha no se corre (del 5 al 5); si estaba vencida, el ciclo arranca hoy.
  const day = vigente ? (m!.cycleDay ?? Number(m!.paidUntil.slice(8, 10))) : Number(today.slice(8, 10));
  return addMonthsAnchored(base, months, day);
}

// ——— filas de la base → tipos de la app ———
type AlumnoFila = {
  dni: string;
  nombre: string;
  /** Si la base todavía no tiene la columna (falta correr schema.sql), no viene. */
  apellido?: string | null;
  nombre_completo?: string | null;
  telefono: string | null;
  plan: PlanId;
  vence: string;
  alta: string;
  rutina_id: string | null;
  dia_ciclo: number | null;
  baja?: string | null;
  foto?: string | null;
};
const toMember = (r: AlumnoFila): Member => ({
  dni: r.dni,
  name: r.nombre_completo ?? r.nombre,
  firstName: r.nombre,
  ...(r.apellido ? { lastName: r.apellido } : {}),
  phone: r.telefono ?? undefined,
  plan: r.plan,
  paidUntil: r.vence,
  cycleDay: r.dia_ciclo ?? undefined,
  joined: r.alta,
  routineId: r.rutina_id ?? undefined,
  ...(r.baja ? { baja: r.baja } : {}),
  ...(r.foto ? { foto: r.foto } : {}),
});
const separarAlumnos = (filas: AlumnoFila[]) => {
  const todos = filas.map(toMember);
  return { members: todos.filter((m) => !m.baja), bajas: todos.filter((m) => m.baja) };
};
const ms = (iso: string) => new Date(iso).getTime();

type EntrenamientoFila = {
  id: string;
  dni: string;
  rutina_id: string | null;
  titulo: string;
  fecha: string;
  series: number;
  volumen: number;
  minutos: number;
  ejercicios: EjercicioHechoBase[];
};
const toWorkout = (w: EntrenamientoFila): WorkoutLog => ({
  id: w.id,
  dni: w.dni,
  routineId: w.rutina_id ?? '',
  title: w.titulo,
  at: ms(w.fecha),
  sets: w.series,
  volume: Number(w.volumen),
  minutes: w.minutos,
  items: hechosDesdeBase(w.ejercicios),
});

/** Días de ingresos y entrenamientos que se cargan en el panel. */
export const ENTRY_DAYS = 31;
/** Cada cuánto se vuelve a pedir TODO (pagos, rutinas, ingresos de 31 días). Entre medio solo se actualizan alumnos, ingresos y entrenamientos de hoy. */
const CARGA_COMPLETA_MS = 4 * 60_000;
/** La carga completa del panel trae solo los entrenamientos de ayer y hoy (alcanzan para el «en vivo» del Inicio). */
const WORKOUT_DAYS = 1;
/** El historial de un alumno (su ficha) se pide aparte y llega a tantos días atrás. */
export const HISTORIAL_DIAS = 60;

export type Result = string | null; // null = ok, string = mensaje de error

type Store = {
  db: DB;
  today: string;
  /** Todos los alumnos por DNI, incluidos los dados de baja (`baja` con dato): antes de cobrarle a alguien, mirarlo. */
  byDni: Map<string, Member>;
  /** Precios por plan: solo para quien puede cobrar (null para el resto). */
  prices: Record<PlanId, number> | null;
  /** Qué planes se ofrecen en las altas y los cobros (el administrador los activa en Configuración). */
  planActive: Record<PlanId, boolean>;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  /** Recarga solo la lista de alumnos (liviana): para los números del Inicio que se actualizan solos. */
  refreshMembers: () => Promise<boolean>;
  /** Recarga solo los ingresos de hoy (liviana): la puerta en vivo del Inicio. Solo el administrador ve ingresos. */
  refreshEntries: () => Promise<boolean>;
  /** Los entrenamientos de un alumno de los últimos HISTORIAL_DIAS días (para su ficha). Lanza el error si no hay conexión. */
  workoutsDe: (dni: string) => Promise<WorkoutLog[]>;
  /** `amount` = lo que se paga con `method`; `amount2` = lo que se paga con `method2` (pago mixto, máximo 2 medios). */
  registerPayment: (p: {
    dni: string;
    plan: PlanId;
    method: MethodId;
    amount: number;
    method2?: MethodId;
    amount2?: number;
  }) => Promise<Result>;
  /** Pago mixto solo para el administrador: `amount2` = lo que se paga con `method2` (el resto va con `method`). */
  /** `amount`: total cobrado, solo si es distinto del precio del plan (sin él, la base cobra el precio). */
  addMember: (m: {
    dni: string;
    /** Nombre de pila y apellido, por separado (la base los deja con la inicial en mayúscula). */
    firstName: string;
    lastName: string;
    phone?: string;
    plan: PlanId;
    method: MethodId;
    amount?: number;
    method2?: MethodId;
    amount2?: number;
  }) => Promise<Result>;
  updateMember: (dni: string, patch: Partial<Pick<Member, 'firstName' | 'lastName' | 'phone' | 'routineId'>>) => Promise<Result>;
  /** Baja: sale de las listas y pierde el acceso; su historial y su plata se conservan. Quien puede dar altas. */
  darDeBaja: (dni: string) => Promise<Result>;
  reactivar: (dni: string) => Promise<Result>;
  /** Borrado definitivo: sus cobros y pagos quedan, sin nombre. Quien puede dar altas. */
  borrarAlumno: (dni: string) => Promise<{ error: Result; quedaronArchivos: boolean }>;
  saveRoutine: (r: Routine) => Promise<Result>;
  deleteRoutine: (id: string) => Promise<Result>;
  /** Crea o cambia una carpeta de rutinas. */
  saveFolder: (f: Folder) => Promise<Result>;
  /** Borra la carpeta: sus rutinas no se borran, quedan sin carpeta. */
  deleteFolder: (id: string) => Promise<Result>;
  /** Mueve una rutina a una carpeta (`null` = sin carpeta). */
  moveRoutine: (id: string, folderId: string | null) => Promise<Result>;
};

const Ctx = createContext<Store | null>(null);
const EMPTY: DB = { members: [], bajas: [], payments: [], entries: [], routines: [], folders: [], workouts: [] };
const TODOS_ACTIVOS: Record<PlanId, boolean> = { mensual: true, trimestral: true, anual: true, dia: true };

/** Misma lista de alumnos (mismos datos): no hace falta volver a dibujar. */
const igualesAlumnos = (a: Member[], b: Member[]) =>
  a.length === b.length &&
  a.every((m, i) => {
    const o = b[i];
    return (
      m.dni === o.dni &&
      m.name === o.name &&
      m.firstName === o.firstName &&
      m.lastName === o.lastName &&
      m.phone === o.phone &&
      m.plan === o.plan &&
      m.paidUntil === o.paidUntil &&
      m.cycleDay === o.cycleDay &&
      m.joined === o.joined &&
      m.routineId === o.routineId &&
      m.baja === o.baja &&
      m.foto === o.foto
    );
  });

type RutinaFila = {
  id: string;
  titulo: string;
  ejercicios: EjercicioBase[];
  plan?: unknown;
  carpeta_id?: string | null;
  objetivo?: string | null;
  nivel?: number | null;
  borrador?: boolean | null;
};
/** Las rutinas. Se leen todas las columnas que haya: si la base todavía no tiene las nuevas (falta correr schema.sql), simplemente no vienen. */
const cargarRutinas = (): Promise<RutinaFila[]> =>
  fetchAll<RutinaFila>((a, b) => supabase.from('rutinas').select('*').order('titulo').range(a, b));

/** Las carpetas de rutinas. Si la base todavía no las tiene (falta correr schema.sql), no hay carpetas y todo sigue como siempre. */
async function cargarCarpetas(): Promise<Folder[]> {
  try {
    const filas = await fetchAll<{ id: string; nombre: string; color: string }>((a, b) =>
      supabase.from('carpetas_rutinas').select('id,nombre,color').order('creada').range(a, b),
    );
    return filas.map((c) => ({
      id: c.id,
      name: c.nombre,
      color: (FOLDER_COLORS as readonly string[]).includes(c.color) ? (c.color as FolderColor) : 'hip',
    }));
  } catch {
    return [];
  }
}

/** Datos del panel (personal y administrador). Se monta solo con sesión de personal. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const { canMoney, canCreate } = useAuth();
  const [db, setDb] = useState<DB>(EMPTY);
  const [prices, setPrices] = useState<Store['prices']>(null);
  const [planActive, setPlanActive] = useState<Record<PlanId, boolean>>(TODOS_ACTIVOS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Recarga en curso y si hay que repetirla al terminar (llegó otro pedido mientras tanto). */
  const inflight = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  // Hoy en la zona del gimnasio: se recalcula al cambiar la zona y después cada minuto.
  const zona = useZonaGimnasio();
  const [today, setToday] = useState(dayKey);
  useEffect(() => {
    setToday(dayKey());
    const id = setInterval(() => setToday(dayKey()), 60_000);
    return () => clearInterval(id);
  }, [zona]);

  const load = useCallback(async () => {
    try {
      const since = (days: number) => new Date(startOfDayMs(addDays(dayKey(), -days))).toISOString();
      const [alumnos, rutinas, carpetas, ingresos, entrenamientos, pagos, planes] = await Promise.all([
        fetchAll<AlumnoFila>((a, b) => supabase.from('alumnos').select('*').order('dni').range(a, b)),
        cargarRutinas(),
        cargarCarpetas(),
        // Los ingresos de la puerta y los pagos son solo del administrador (la base de datos lo hace cumplir).
        canMoney
          ? fetchAll<{ id: string; dni: string; fecha: string; resultado: string }>((a, b) =>
              supabase.from('ingresos').select('id,dni,fecha,resultado').gte('fecha', since(ENTRY_DAYS)).order('fecha').range(a, b),
            )
          : Promise.resolve([]),
        fetchAll<EntrenamientoFila>((a, b) =>
          supabase.from('entrenamientos').select('*').gte('fecha', since(WORKOUT_DAYS)).order('fecha').range(a, b),
        ),
        canMoney
          ? fetchAll<{
              id: string;
              dni: string | null;
              monto: number;
              medio: MethodId;
              plan: PlanId | null;
              fecha: string;
              grupo: string | null;
            }>((a, b) =>
              supabase
                .from('pagos')
                .select('id,dni,monto,medio,plan,fecha,grupo')
                // Los pagos de un cobro anulado no cuentan en ningún lado (Caja, Inicio, estadísticas).
                .eq('anulado', false)
                .gte('fecha', since(ENTRY_DAYS))
                .order('fecha')
                .range(a, b),
            )
          : Promise.resolve([]),
        supabase.rpc('listar_planes'),
      ]);
      if (planes.error) throw planes.error;
      const filasPlanes = planes.data as { id: PlanId; precio: number | null; activo?: boolean }[];
      const pr = Object.fromEntries(filasPlanes.map((p) => [p.id, p.precio ?? 0])) as Record<PlanId, number>;
      // Si la base todavía no tiene la columna `activo` (falta correr schema.sql), todos los planes se ofrecen como siempre.
      setPlanActive({ ...TODOS_ACTIVOS, ...Object.fromEntries(filasPlanes.map((p) => [p.id, p.activo !== false])) });
      // Los precios los ven quienes pueden cobrar (administrador y entrenadores con permiso); la base solo se los manda a ellos.
      setPrices(canCreate ? pr : null);
      setDb({
        ...separarAlumnos(alumnos),
        routines: rutinas.map((r) => ({
          id: r.id,
          title: r.titulo,
          exercises: (r.ejercicios ?? []).map(ejercicioDesdeBase),
          ...(r.plan ? { plan: normalizarPlan(r.plan) ?? undefined } : {}),
          ...(r.carpeta_id ? { folderId: r.carpeta_id } : {}),
          ...(r.borrador ? { draft: true } : {}),
          ...(r.objetivo && ['hip', 'fue', 'gra', 'res', 'sal'].includes(r.objetivo) ? { goal: r.objetivo as Routine['goal'] } : {}),
          ...(r.nivel && r.nivel >= 1 && r.nivel <= 3 ? { level: r.nivel as Routine['level'] } : {}),
        })),
        folders: carpetas,
        entries: ingresos.map((e) => ({ id: e.id, dni: e.dni, at: ms(e.fecha), result: resultadoDesdeBase(e.resultado) })),
        workouts: entrenamientos.map(toWorkout),
        payments: pagos.map(
          (p): Payment => ({
            id: p.id,
            dni: p.dni,
            amount: p.monto,
            method: p.medio,
            plan: p.plan,
            at: ms(p.fecha),
            ...(p.grupo ? { group: p.grupo } : {}),
          }),
        ),
      });
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [canMoney, canCreate]);

  const refreshMembers = useCallback(async () => {
    try {
      const alumnos = await fetchAll<AlumnoFila>((a, b) => supabase.from('alumnos').select('*').order('dni').range(a, b));
      const { members, bajas } = separarAlumnos(alumnos);
      setDb((d) => (igualesAlumnos(d.members, members) && igualesAlumnos(d.bajas, bajas) ? d : { ...d, members, bajas }));
      return true;
    } catch {
      /* sin conexión: queda la lista de antes y se reintenta en el próximo ciclo */
      return false;
    }
  }, []);

  const refreshEntries = useCallback(async () => {
    if (!canMoney) return true;
    try {
      const desde = startOfDayMs(dayKey());
      const filas = await fetchAll<{ id: string; dni: string; fecha: string; resultado: string }>((a, b) =>
        supabase.from('ingresos').select('id,dni,fecha,resultado').gte('fecha', new Date(desde).toISOString()).order('fecha').range(a, b),
      );
      const hoy = filas.map((e) => ({ id: e.id, dni: e.dni, at: ms(e.fecha), result: resultadoDesdeBase(e.resultado) }));
      setDb((d) => {
        const previos = d.entries.filter((e) => e.at < desde);
        const actuales = d.entries.slice(previos.length);
        // Mismos ingresos de hoy (misma cantidad y mismo último): no hace falta volver a dibujar.
        if (actuales.length === hoy.length && actuales.at(-1)?.id === hoy.at(-1)?.id) return d;
        return { ...d, entries: [...previos, ...hoy] };
      });
      return true;
    } catch {
      /* sin conexión: queda lo de antes y se reintenta en el próximo ciclo */
      return false;
    }
  }, [canMoney]);

  /** Recarga solo los entrenamientos de hoy (liviano): con ellos el «en vivo» del Inicio saca enseguida a quien ya se fue. */
  const refreshWorkouts = useCallback(async () => {
    try {
      const desde = startOfDayMs(dayKey());
      const filas = await fetchAll<EntrenamientoFila>((a, b) =>
        supabase.from('entrenamientos').select('*').gte('fecha', new Date(desde).toISOString()).order('fecha').range(a, b),
      );
      const hoy = filas.map(toWorkout);
      setDb((d) => {
        const previos = d.workouts.filter((w) => w.at < desde);
        const actuales = d.workouts.slice(previos.length);
        // Mismos entrenamientos de hoy (misma cantidad y mismo último): no hace falta volver a dibujar.
        if (actuales.length === hoy.length && actuales.at(-1)?.id === hoy.at(-1)?.id) return d;
        return { ...d, workouts: [...previos, ...hoy] };
      });
      return true;
    } catch {
      /* sin conexión: queda lo de antes y se reintenta en el próximo ciclo */
      return false;
    }
  }, []);

  /** El historial de un alumno, pedido solo cuando se abre su ficha. */
  const workoutsDe = useCallback(async (dni: string): Promise<WorkoutLog[]> => {
    const desde = new Date(startOfDayMs(addDays(dayKey(), -HISTORIAL_DIAS))).toISOString();
    const filas = await fetchAll<EntrenamientoFila>((a, b) =>
      supabase.from('entrenamientos').select('*').eq('dni', dni).gte('fecha', desde).order('fecha').range(a, b),
    );
    return filas.map(toWorkout);
  }, []);

  /**
   * Recarga todo. Si ya hay una recarga en curso (la automática de cada minuto, o al volver a la pestaña),
   * NO se descarta el pedido: se repite al terminar y la promesa resuelve recién con datos posteriores
   * a la llamada. Así, después de guardar algo, la pantalla siempre lo ve.
   */
  const refresh = useCallback((): Promise<void> => {
    if (inflight.current) {
      again.current = true;
      return inflight.current;
    }
    const p = (async () => {
      try {
        do {
          again.current = false;
          await load();
        } while (again.current);
      } finally {
        inflight.current = null;
      }
    })();
    inflight.current = p;
    return p;
  }, [load]);

  // Carga inicial; después, cada minuto solo lo que cambia seguido (ingresos de hoy y alumnos) y la carga completa cada
  // CARGA_COMPLETA_MS. Con la pestaña oculta no se pide nada. Así el tráfico baja a una fracción (la carga completa pesa unos MB).
  const ultimaCompleta = useRef(0);
  useEffect(() => {
    const completa = async () => {
      // Se marca al empezar: un foco o un ciclo que llegue mientras carga no pide todo de nuevo.
      ultimaCompleta.current = Date.now();
      await refresh();
    };
    const ciclo = () => {
      if (document.hidden) return;
      if (Date.now() - ultimaCompleta.current >= CARGA_COMPLETA_MS) void completa();
      else {
        void refreshEntries();
        void refreshMembers();
        void refreshWorkouts();
      }
    };
    void completa();
    // Al volver a la pestaña: si pasó un rato se recarga todo; si no, alcanza con lo liviano.
    const onFocus = () => ciclo();
    window.addEventListener('focus', onFocus);
    const id = setInterval(ciclo, 60_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(id);
    };
  }, [refresh, refreshEntries, refreshMembers, refreshWorkouts]);

  const byDni = useMemo(() => new Map([...db.members, ...db.bajas].map((m) => [m.dni, m])), [db.members, db.bajas]);

  const store = useMemo<Store>(() => {
    /** Ejecuta una escritura y recarga; devuelve el mensaje de error o null. */
    const run = async (p: PromiseLike<{ error: unknown }>): Promise<Result> => {
      const { error } = await p;
      if (error) return errMsg(error);
      await refresh();
      return null;
    };
    return {
      db,
      today,
      byDni,
      prices,
      planActive,
      loading,
      error,
      refresh,
      refreshMembers,
      refreshEntries,
      workoutsDe,
      registerPayment: ({ dni, plan, method, amount, method2, amount2 }) =>
        run(
          supabase.rpc('registrar_cobro', {
            p_dni: dni,
            p_plan: plan,
            p_medio: method,
            p_monto: amount,
            ...(method2 ? { p_medio2: method2, p_monto2: amount2 } : {}),
          }),
        ),
      addMember: ({ dni, firstName, lastName, phone, plan, method, amount, method2, amount2 }) =>
        run(
          supabase.rpc('alta_alumno', {
            p_dni: dni,
            p_nombre: firstName,
            p_apellido: lastName,
            p_telefono: phone ?? '',
            p_plan: plan,
            p_medio: method,
            ...(method2 ? { p_medio2: method2, p_monto2: amount2 } : {}),
            ...(amount !== undefined ? { p_monto: amount } : {}),
          }),
        ),
      updateMember: (dni, patch) => {
        const fila: Record<string, unknown> = {};
        if ('firstName' in patch) fila.nombre = patch.firstName;
        if ('lastName' in patch) fila.apellido = patch.lastName;
        if ('phone' in patch) fila.telefono = patch.phone ?? null;
        if ('routineId' in patch) fila.rutina_id = patch.routineId ?? null;
        // Sin `.select()` un UPDATE bloqueado por permisos "funciona" sin cambiar nada: se verifica la fila.
        return run(
          supabase
            .from('alumnos')
            .update(fila)
            .eq('dni', dni)
            .select('dni')
            .then(({ data, error }) => ({
              // code P0001: errMsg muestra el texto tal cual (como los errores propios de la base).
              error: error ?? (data?.length ? null : { code: 'P0001', message: 'No se encontró el alumno o no tenés permiso' }),
            })),
        );
      },
      darDeBaja: (dni) => run(supabase.rpc('alumno_dar_de_baja', { p_dni: dni })),
      reactivar: (dni) => run(supabase.rpc('alumno_reactivar', { p_dni: dni })),
      borrarAlumno: async (dni) => {
        const { data, error } = await supabase.rpc('alumno_borrar', { p_dni: dni });
        if (error) return { error: errMsg(error), quedaronArchivos: false };
        // La ficha ya no está: ahora se eliminan su foto y sus comprobantes.
        const limpio = await quitarDeAlumno(data);
        await refresh();
        return { error: null, quedaronArchivos: !limpio };
      },
      saveRoutine: (r) =>
        run(
          supabase.from('rutinas').upsert({
            id: r.id,
            titulo: r.title,
            ejercicios: r.exercises.map(ejercicioHaciaBase),
            ...(r.plan ? { plan: r.plan } : {}),
            // Solo se manda cuando la rutina trae carpeta: guardar desde el editor no la saca de su carpeta.
            ...(r.folderId ? { carpeta_id: r.folderId } : {}),
            // Solo el asistente de un día manda estas columnas: así guardar desde el editor por días no depende de ellas.
            ...(r.draft !== undefined ? { borrador: r.draft, objetivo: r.goal ?? null, nivel: r.level ?? null } : {}),
            actualizada: new Date().toISOString(),
          }),
        ),
      deleteRoutine: (id) => run(supabase.from('rutinas').delete().eq('id', id)),
      saveFolder: (f) => run(supabase.from('carpetas_rutinas').upsert({ id: f.id, nombre: f.name.trim(), color: f.color })),
      deleteFolder: (id) => run(supabase.from('carpetas_rutinas').delete().eq('id', id)),
      moveRoutine: (id, folderId) => run(supabase.from('rutinas').update({ carpeta_id: folderId }).eq('id', id)),
    };
  }, [db, today, byDni, prices, planActive, loading, error, refresh, refreshMembers, refreshEntries, workoutsDe]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fuera de StoreProvider');
  return s;
}
