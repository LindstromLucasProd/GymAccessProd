import { createClient } from '@supabase/supabase-js';

/**
 *  Alta de cuentas del personal (entrenadores y administradores) y de las pantallas de la puerta (función de Vercel: POST /api/personal).
 *
 * Por qué existe: antes la app creaba la cuenta con el registro público de Supabase y después la "habilitaba".
 * Eso dejaba que cualquiera registrara antes el email de un entrenador (con su propia contraseña) y se quedara con
 * el acceso al panel cuando el administrador lo habilitaba. Ahora:
 *  · El registro público de Supabase queda APAGADO (Authentication → Sign In / Providers → "Allow new users to sign up").
 *  · Solo el administrador (se verifica con SU sesión, en la base) puede crear cuentas, y solo desde acá.
 *  · Si el email ya tiene una cuenta, NO se habilita: se avisa y listo.
 *
 * Variables de entorno (Vercel → Settings → Environment Variables), nunca con prefijo VITE_:
 *   SUPABASE_SERVICE_ROLE_KEY  (clave secreta: solo vive en el servidor)
 *   VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (las mismas que usa la app)
 */

type Pedido = {
  tipo?: unknown; // 'entrenador' | 'administrador' | 'puerta'
  email?: unknown;
  password?: unknown;
  nombre?: unknown;
  puede_alta?: unknown;
};

const MIN_CLAVE = 6;
const respuesta = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Filas de las que salen las escaleras (123456, abcdef, qwerty). Van repetidas para cubrir las que dan la vuelta. */
const ESCALERAS = ['0123456789', 'abcdefghijklmnñopqrstuvwxyz', 'qwertyuiop', 'asdfghjklñ', 'zxcvbnm'].map((f) => f.repeat(8));
/** Palabras de las más probadas, solas o con números alrededor (admin123, 2026gym). */
const COMUN = /^\d*(password|contraseña|contrasena|admin|administrador|qwerty|abc|gym|gimnasio|gymaccess|hola)\d*$/;

/** Las primeras que prueba quien quiere entrar: repeticiones, escaleras y palabras comunes. */
function claveFacil(clave: string) {
  const c = clave.toLowerCase();
  const alReves = [...c].reverse().join('');
  return /^(.{1,3})\1+$/.test(c) || COMUN.test(c) || ESCALERAS.some((f) => f.includes(c) || f.includes(alReves));
}

/** Reglas mínimas de contraseña. Devuelve el problema o null. */
export function problemaClave(clave: string): string | null {
  if (clave.length < MIN_CLAVE) return `La contraseña tiene que tener al menos ${MIN_CLAVE} caracteres`;
  if (clave.length > 72) return 'La contraseña es demasiado larga (máximo 72 caracteres)';
  if (claveFacil(clave)) return 'Esa contraseña es muy fácil de adivinar. Probá con otra.';
  return null;
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return respuesta(405, { mensaje: 'Método no permitido' });

    const url = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
    const anon = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
    const secreta = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anon || !secreta)
      return respuesta(503, { mensaje: 'Falta configurar SUPABASE_SERVICE_ROLE_KEY en el servidor (ver SEGURIDAD.md).' });

    // 1) Quién pide: tiene que ser el administrador. Se verifica en la base con su propia sesión (no se confía en la pantalla).
    const jwt = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!jwt) return respuesta(401, { mensaje: 'Volvé a ingresar al panel.' });
    const comoUsuario = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });
    const { data: esAdmin, error: errAdmin } = await comoUsuario.rpc('es_admin');
    if (errAdmin || esAdmin !== true) return respuesta(403, { mensaje: 'Solo el administrador puede crear cuentas.' });
    const { data: quien } = await comoUsuario.auth.getUser(jwt);

    // 2) Validar el pedido.
    let p: Pedido;
    try {
      p = await request.json();
    } catch {
      return respuesta(400, { mensaje: 'Pedido inválido.' });
    }
    const tipo = p.tipo === 'puerta' || p.tipo === 'entrenador' || p.tipo === 'administrador' ? p.tipo : null;
    const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : '';
    const password = typeof p.password === 'string' ? p.password : '';
    const nombre = typeof p.nombre === 'string' ? p.nombre.trim().slice(0, 80) : '';
    if (!tipo) return respuesta(400, { mensaje: 'Tipo de cuenta inválido.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return respuesta(400, { mensaje: 'El email no es válido.' });
    if (!nombre) return respuesta(400, { mensaje: 'Falta el nombre.' });
    const malaClave = problemaClave(password);
    if (malaClave) return respuesta(400, { mensaje: malaClave });

    // 3) Crear la cuenta (ya confirmada). Si el email existe, NO se toca ni se habilita.
    const admin = createClient(url, secreta, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: creado, error: errCrear } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (errCrear || !creado.user) {
      if (/already|exists|registered/i.test(errCrear?.message ?? '')) {
        return respuesta(409, {
          mensaje:
            'Ese email ya tiene una cuenta. Por seguridad no se habilita: usá otro email, o borrá esa cuenta en Supabase y probá de nuevo.',
        });
      }
      console.error('personal: error al crear la cuenta', errCrear?.status ?? '');
      return respuesta(502, { mensaje: 'No se pudo crear la cuenta. Probá de nuevo.' });
    }

    // 4) Darle el acceso. Si falla, se borra la cuenta recién creada (no queda una cuenta suelta).
    const id = creado.user.id;
    const { error: errAcceso } =
      tipo === 'puerta'
        ? await admin.from('puertas').insert({ usuario_id: id, nombre, email })
        : await admin.from('personal').insert({
            usuario_id: id,
            nombre,
            rol: tipo === 'administrador' ? 'administrador' : 'personal',
            email,
            puede_alta: tipo === 'entrenador' && p.puede_alta === true,
          });
    if (errAcceso) {
      await admin.auth.admin.deleteUser(id);
      console.error('personal: error al dar acceso', errAcceso.code ?? '');
      return respuesta(502, { mensaje: 'No se pudo dar el acceso. Probá de nuevo.' });
    }
    // La tabla de auditoría la llenan los disparadores, pero acá la clave secreta no tiene usuario: se anota quién fue.
    await admin.from('auditoria').insert({
      usuario: quien?.user?.id ?? null,
      tabla: tipo === 'puerta' ? 'puertas' : 'personal',
      operacion: 'CREAR_CUENTA',
      clave: id,
    });

    return respuesta(200, { ok: true });
  },
};
