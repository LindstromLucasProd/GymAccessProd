import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Lo que hizo el servidor con la base (la "base" es un doble: acá solo importa a quién deja crear qué). */
const estado = vi.hoisted(() => ({
  esAdmin: true,
  inserts: [] as { tabla: string; fila: Record<string, unknown> }[],
  creados: 0,
  borrados: 0,
  emailExistente: false,
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, clave: string) => {
    // La clave secreta es la que usa el servidor para crear la cuenta; la anon + sesión del usuario es la de quien pide.
    const esServidor = clave === 'secreta';
    return {
      rpc: async () => ({ data: estado.esAdmin, error: null }),
      auth: {
        getUser: async () => ({ data: { user: { id: 'admin-1' } } }),
        admin: {
          createUser: async () => {
            if (estado.emailExistente) return { data: { user: null }, error: { message: 'User already registered', status: 422 } };
            estado.creados++;
            return { data: { user: { id: 'nuevo-1' } }, error: null };
          },
          deleteUser: async () => {
            estado.borrados++;
            return { error: null };
          },
        },
      },
      from: (tabla: string) => ({
        insert: async (fila: Record<string, unknown>) => {
          if (esServidor) estado.inserts.push({ tabla, fila });
          return { error: null };
        },
      }),
    };
  },
}));

import handler from './personal';

process.env.VITE_SUPABASE_URL = 'https://x.supabase.test';
process.env.VITE_SUPABASE_ANON_KEY = 'anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'secreta';

const pedir = (cuerpo: Record<string, unknown>, jwt: string | null = 'token') =>
  handler.fetch(
    new Request('http://x/api/personal', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(jwt ? { authorization: `Bearer ${jwt}` } : {}) },
      body: JSON.stringify(cuerpo),
    }),
  );

const base = { email: 'laura@gym.ar', password: 'Una-clave-larga-123', nombre: 'Laura' };
const filaPersonal = () => estado.inserts.find((i) => i.tabla === 'personal')?.fila;

beforeEach(() => {
  estado.esAdmin = true;
  estado.inserts = [];
  estado.creados = 0;
  estado.borrados = 0;
  estado.emailExistente = false;
});

describe('api/personal', () => {
  it('un administrador puede crear otra cuenta de administrador', async () => {
    const r = await pedir({ ...base, tipo: 'administrador' });
    expect(r.status).toBe(200);
    expect(filaPersonal()).toMatchObject({ rol: 'administrador', email: 'laura@gym.ar', nombre: 'Laura' });
  });

  it('el permiso de cobros solo se pasa a los entrenadores', async () => {
    await pedir({ ...base, tipo: 'administrador', puede_alta: true });
    expect(filaPersonal()).toMatchObject({ rol: 'administrador', puede_alta: false });
    estado.inserts = [];
    await pedir({ ...base, tipo: 'entrenador', puede_alta: true });
    expect(filaPersonal()).toMatchObject({ rol: 'personal', puede_alta: true });
  });

  it('un entrenador sin el permiso queda sin cobros', async () => {
    await pedir({ ...base, tipo: 'entrenador' });
    expect(filaPersonal()).toMatchObject({ rol: 'personal', puede_alta: false });
  });

  it('una pantalla de puerta va a su propia tabla', async () => {
    await pedir({ ...base, tipo: 'puerta' });
    expect(estado.inserts.map((i) => i.tabla)).toContain('puertas');
    expect(filaPersonal()).toBeUndefined();
  });

  it('quien no es administrador no puede crear cuentas (ni de administrador) y no se crea nada', async () => {
    estado.esAdmin = false;
    const r = await pedir({ ...base, tipo: 'administrador' });
    expect(r.status).toBe(403);
    expect(estado.creados).toBe(0);
    expect(estado.inserts).toHaveLength(0);
  });

  it('sin sesión se rechaza', async () => {
    const r = await pedir({ ...base, tipo: 'administrador' }, null);
    expect(r.status).toBe(401);
    expect(estado.creados).toBe(0);
  });

  it('un tipo desconocido se rechaza', async () => {
    const r = await pedir({ ...base, tipo: 'superusuario' });
    expect(r.status).toBe(400);
    expect(estado.creados).toBe(0);
  });

  it('una contraseña débil se rechaza antes de crear la cuenta', async () => {
    const r = await pedir({ ...base, tipo: 'administrador', password: 'corta' });
    expect(r.status).toBe(400);
    expect(estado.creados).toBe(0);
  });

  it.each(['123456', '654321', '789012', 'aaaaaa', '121212', 'abcabc', 'abcdef', 'QWERTY', 'admin123', 'Password1'])(
    'una contraseña fácil de adivinar se rechaza: %s',
    async (password) => {
      const r = await pedir({ ...base, tipo: 'administrador', password });
      expect(r.status).toBe(400);
      expect(estado.creados).toBe(0);
    },
  );

  it.each(['pesa42', 'Lx7mQa', '308517'])('una contraseña corta pero no obvia se acepta: %s', async (password) => {
    const r = await pedir({ ...base, tipo: 'administrador', password });
    expect(r.status).toBe(200);
  });

  it('si el email ya tiene cuenta no se habilita (409) ni se da acceso', async () => {
    estado.emailExistente = true;
    const r = await pedir({ ...base, tipo: 'administrador' });
    expect(r.status).toBe(409);
    expect(estado.inserts).toHaveLength(0);
  });
});
