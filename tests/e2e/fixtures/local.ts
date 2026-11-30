import { execSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Datos de prueba para los E2E. SOLO contra Supabase local: si la URL no es local, no se hace nada.

/** Administrador de prueba. Contraseña fija de prueba: no es la de nadie real y solo existe en la base local. */
export const ADMIN_E2E = { email: 'admin-e2e@gymaccess.test', password: 'Admin-E2E-prueba-2026', nombre: 'Admin E2E' } as const;

/** Alumno de prueba del seed (supabase/datos-prueba.sql). */
export const DNI_PRUEBA = '99000001';

export const ZONA_ARGENTINA = 'America/Argentina/Buenos_Aires';
export const ZONA_ESPANA = 'Europe/Madrid';

/** Hora del ingreso de prueba, en la zona de Argentina (sin horario de verano desde 2009: siempre -03:00). */
const HORA_INGRESO = '19:05';

type Config = { url: string; key: string };

/** Origen para comparar URLs: localhost y 127.0.0.1 cuentan igual, y el puerto por defecto de http/https se completa. */
export function normalizarOrigen(url: string): string {
  const u = new URL(url);
  const host = u.hostname === 'localhost' ? '127.0.0.1' : u.hostname;
  const puerto = u.port || (u.protocol === 'https:' ? '443' : '80');
  return `${u.protocol}//${host}:${puerto}`;
}

/** Lee URL y service key de Supabase local con `supabase status -o env`. Tira error si no es un host local. */
export function configLocal(): Config {
  const salida = execSync('supabase status -o env', { cwd: process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const variables = new Map<string, string>();
  for (const linea of salida.split('\n')) {
    const m = /^([A-Z_]+)=(.*)$/.exec(linea.trim());
    if (m) variables.set(m[1], m[2].replace(/^"|"$/g, ''));
  }
  const url = variables.get('API_URL') ?? '';
  const key = variables.get('SERVICE_ROLE_KEY') ?? '';
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error(`Los E2E solo corren contra Supabase local (API_URL=${url || '(vacía)'}). No se toca ninguna base real.`);
  }
  if (!key) throw new Error('No se encontró SERVICE_ROLE_KEY en `supabase status -o env`. ¿Está corriendo `supabase start`?');
  return { url, key };
}

let cliente: SupabaseClient | null = null;
/** Cliente con la service key (salta RLS). Se crea una sola vez por proceso. */
function admin(): SupabaseClient {
  if (!cliente) {
    const { url, key } = configLocal();
    cliente = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return cliente;
}

/** 'YYYY-MM-DD' de hoy en Argentina. */
function hoyArgentina(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Instante ISO del ingreso de prueba: hoy en Argentina a las 19:05. Es puro: no toca la base. */
export function fechaIngreso1905(): string {
  return `${hoyArgentina()}T${HORA_INGRESO}:00-03:00`;
}

/** Crea (o reutiliza) el administrador de prueba y deja su contraseña y su rol como esperan los tests. */
export async function crearAdminPrueba(): Promise<string> {
  const db = admin();
  const { data: lista, error: errLista } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (errLista) throw errLista;
  const existente = lista.users.find((u) => u.email?.toLowerCase() === ADMIN_E2E.email);

  let id: string;
  if (existente) {
    const { error } = await db.auth.admin.updateUserById(existente.id, {
      password: ADMIN_E2E.password,
      email_confirm: true,
    });
    if (error) throw error;
    id = existente.id;
  } else {
    const { data, error } = await db.auth.admin.createUser({
      email: ADMIN_E2E.email,
      password: ADMIN_E2E.password,
      email_confirm: true,
    });
    if (error || !data.user) throw error ?? new Error('No se pudo crear el administrador de prueba');
    id = data.user.id;
  }

  const { error } = await db
    .from('personal')
    .upsert({ usuario_id: id, nombre: ADMIN_E2E.nombre, rol: 'administrador', email: ADMIN_E2E.email }, { onConflict: 'usuario_id' });
  if (error) throw error;
  return id;
}

/** Deja un único ingreso permitido del DNI de prueba hoy a las 19:05 (borra antes el que hubiera con esa misma fecha). */
export async function crearIngreso1905(): Promise<void> {
  const db = admin();
  const fecha = fechaIngreso1905();
  const { error: errBorrar } = await db.from('ingresos').delete().eq('dni', DNI_PRUEBA).eq('fecha', fecha);
  if (errBorrar) throw errBorrar;
  const { error } = await db.from('ingresos').insert({ dni: DNI_PRUEBA, fecha, resultado: 'permitido' });
  if (error) throw error;
}

/** Cambia la zona horaria del gimnasio en la base local. */
export async function fijarZona(zona: string): Promise<void> {
  const { error } = await admin().from('gimnasio').update({ zona_horaria: zona }).eq('id', true);
  if (error) throw error;
}

export type FilaCaja = Record<string, unknown>;

/** Saca las cajas cerradas del seed, que impiden cambiar la zona desde la app. Devuelve las filas para restaurarlas. */
export async function quitarCajasCerradas(): Promise<FilaCaja[]> {
  const db = admin();
  const { data, error } = await db.from('cajas').select('*').not('cerrada_en', 'is', null);
  if (error) throw error;
  const { error: errBorrar } = await db.from('cajas').delete().not('cerrada_en', 'is', null);
  if (errBorrar) throw errBorrar;
  return (data ?? []) as FilaCaja[];
}

/** Vuelve a dejar las cajas que sacó `quitarCajasCerradas`. */
export async function restaurarCajas(filas: FilaCaja[]): Promise<void> {
  if (!filas.length) return;
  const { error } = await admin().from('cajas').insert(filas);
  if (error) throw error;
}

/** PIN de prueba de los alumnos que entrenan (solo existe en la base local). */
export const PIN_ENTRENA = '472915';

/** Rutina de prueba: banca (sola) y la superserie inclinado (A1) + remo (A2). Los descansos son los del profe. */
const EJERCICIOS_ENTRENA = [
  { id: 'e-banca', nombre: 'Press de banca con barra', series: 2, reps: 5, kg: 40, descanso: 30 },
  { id: 'e-inclinado', nombre: 'Press inclinado con mancuernas', series: 2, reps: 10, kg: 20, descanso: 0, superserie: true },
  { id: 'e-remo', nombre: 'Remo con barra', series: 2, reps: 10, kg: 40, descanso: 30 },
];

/**
 * Crea (o reemplaza) un alumno de prueba para los tests de entrenar: plan mensual con cuota vigente (vence en 30 días),
 * PIN `PIN_ENTRENA`, la rutina asignada y ajustes sin sonido ni vibración con el descanso «completa».
 * Va por psql dentro del contenedor de la base (hashea el PIN con bcrypt como alumno_activar). Solo Supabase local.
 * Cada test usa su propio DNI: los tests corren en paralelo y no se pisan.
 */
export function crearAlumnoEntrenando(dni: string): void {
  if (!/^\d{8}$/.test(dni) || dni === DNI_PRUEBA) throw new Error(`DNI de prueba no válido para entrenar: ${dni}`);
  configLocal(); // tira error si la base no es local
  const rutinaId = `b0000000-0000-4000-8000-${dni.padStart(12, '0')}`;
  const sql = `
begin;
delete from public.alumnos where dni = '${dni}';
delete from public.rutinas where id = '${rutinaId}';
insert into public.rutinas (id, titulo, ejercicios) values ('${rutinaId}', 'Pecho y espalda', $j$${JSON.stringify(EJERCICIOS_ENTRENA)}$j$::jsonb);
insert into public.alumnos (dni, nombre, apellido, plan, vence, rutina_id)
  values ('${dni}', 'Julian', 'Entrenando', 'mensual', public.hoy_gimnasio() + 30, '${rutinaId}');
insert into public.alumno_acceso (dni, pin_hash) values ('${dni}', extensions.crypt('${PIN_ENTRENA}', extensions.gen_salt('bf')));
insert into public.alumno_ajustes (dni, unidad, descanso, sonido, vibracion, pantalla, descanso_modo)
  values ('${dni}', 'kg', null, false, false, true, 'completa');
commit;
`;
  execSync('docker exec -i supabase_db_gymaccess psql -U postgres -v ON_ERROR_STOP=1 -q -X', {
    input: sql,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

/** Entrenamientos guardados de un DNI (lo que ve el personal en la base). */
export async function entrenamientosDe(dni: string): Promise<{ titulo: string; series: number; volumen: number }[]> {
  const { data, error } = await admin().from('entrenamientos').select('titulo, series, volumen').eq('dni', dni);
  if (error) throw error;
  return (data ?? []) as { titulo: string; series: number; volumen: number }[];
}
