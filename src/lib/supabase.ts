import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** false si falta `.env.local`: la app muestra cómo configurarlo en vez de romperse. */
export const supabaseConfigured = Boolean(url && key);

export const supabase: SupabaseClient = supabaseConfigured
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } })
  : (null as unknown as SupabaseClient);

/** Largo mínimo de las contraseñas del personal y de la puerta (el servidor exige lo mismo). */
export const MIN_CLAVE = 6;

/** Contraseña al azar, fácil de dictar (sin 0/O ni 1/l/I), para cuentas nuevas. */
export function claveAlAzar(largo = 16): string {
  const abc = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint32Array(largo));
  return Array.from(r, (n) => abc[n % abc.length]).join('');
}

/**
 * Crea una cuenta de entrenador, de administrador o de pantalla de puerta. La crea el SERVIDOR (api/personal.ts) después de verificar
 * que quien pide es el administrador. Si el email ya tenía una cuenta, NO se habilita (evita que alguien registre
 * antes el email de un entrenador y se quede con el acceso). Devuelve null si salió bien, o el mensaje de error.
 */
export async function crearCuenta(p: {
  tipo: 'entrenador' | 'administrador' | 'puerta';
  email: string;
  password: string;
  nombre: string;
  puede_alta?: boolean;
}): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const jwt = data.session?.access_token;
  if (!jwt) return 'La sesión venció. Volvé a ingresar.';
  try {
    const r = await fetch('/api/personal', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ ...p, email: p.email.trim() }),
    });
    if (r.ok) return null;
    const d = (await r.json().catch(() => ({}))) as { mensaje?: string };
    return d.mensaje ?? 'No se pudo crear la cuenta. Probá de nuevo.';
  } catch {
    return 'Sin conexión. Probá de nuevo.';
  }
}

/** Errores conocidos de Supabase / red → mensaje en español. */
const TRADUCCIONES: [RegExp, string][] = [
  [/Failed to fetch|NetworkError|Load failed|fetch failed/i, 'Sin conexión con la base de datos. Revisá internet y probá de nuevo.'],
  [/Invalid login credentials/i, 'Email o contraseña incorrectos'],
  [
    /signups? (is |are )?(not allowed|disabled)|signup.*disabled/i,
    'Supabase no deja crear cuentas nuevas: activá "Allow new users to sign up" en Authentication → Sign In / Providers → Email',
  ],
  [/password should be at least|weak password|Password.*characters/i, `La contraseña es muy corta: usá al menos ${MIN_CLAVE} caracteres`],
  [/Unable to validate email|invalid.*email/i, 'El email no es válido'],
  [/Email not confirmed/i, 'Falta confirmar el email de este usuario (en Supabase: Authentication → Users)'],
  [/rate limit|too many requests/i, 'Demasiados intentos. Esperá un momento y probá de nuevo.'],
  [/JWT expired|session.*(missing|expired)|refresh token/i, 'La sesión venció. Volvé a ingresar.'],
  [/permission denied|row-level security|not authorized/i, 'No tenés permiso para hacer esto'],
  [/Bucket not found/i, 'Falta crear el almacenamiento de fotos: corré supabase/schema.sql en el SQL Editor'],
  [/exceeded the maximum allowed size|payload too large|too large/i, 'La foto pesa demasiado. Probá con otra.'],
  [/mime type .* is not supported|invalid_mime_type/i, 'Ese formato de foto no está permitido (usá JPG o PNG)'],
  [/duplicate key/i, 'Ese dato ya existe'],
  [/violates foreign key/i, 'El dato está relacionado con otro que no existe'],
  [/violates check constraint/i, 'Hay un dato con formato inválido'],
  [/Could not find the function|schema cache/i, 'La base de datos no está actualizada: corré supabase/schema.sql en el SQL Editor'],
  [/relation .* does not exist/i, 'Faltan tablas en la base de datos: corré supabase/schema.sql en el SQL Editor'],
];

/** Traduce un error a un mensaje en español para mostrar en pantalla. */
export function errMsg(e: unknown): string {
  const err = e as { message?: string; code?: string };
  const m = err?.message ?? String(e);
  // Los errores que lanzan nuestras funciones de la base ya vienen en español (código P0001).
  if (err?.code === 'P0001') return m;
  for (const [re, txt] of TRADUCCIONES) if (re.test(m)) return txt;
  return 'Ocurrió un error inesperado. Probá de nuevo.';
}

/** Trae todas las filas de una consulta, de a 1000 (PostgREST corta en 1000 sin avisar). */
export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const page = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += page) {
    const { data, error } = await build(from, from + page - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < page) return out;
  }
}
