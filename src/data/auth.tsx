import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { rolDesdeBase } from '../lib/mapeo';
import { errMsg, supabase, supabaseConfigured } from '../lib/supabase';

export type Role = 'admin' | 'coach';

export const ROLE_LABEL: Record<Role, string> = { admin: 'Administrador', coach: 'Entrenador' };
/** Etiqueta corta para barras angostas. */
export const ROLE_SHORT: Record<Role, string> = { admin: 'Administrador', coach: 'Entrenador' };

type Auth = {
  /** Rol del usuario con sesión (null = no es personal o no inició sesión). */
  role: Role | null;
  name: string | null;
  /** true si la sesión es de una pantalla de puerta (solo puede anotar ingresos). */
  isDoor: boolean;
  /** true mientras se verifica la sesión guardada. */
  checking: boolean;
  /** true si el rol puede ver dinero (cobros, precios, pagos). */
  canMoney: boolean;
  /**
   * true si puede dar de alta alumnos, cobrar cuotas y ver los precios: el administrador y los entrenadores con ese permiso.
   * (El historial de cobros, los ingresos y las estadísticas son solo del administrador: `canMoney`.)
   */
  canCreate: boolean;
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
};

const Ctx = createContext<Auth | null>(null);

type FilaPersonal = { rol: string; nombre: string; puede_alta?: boolean };

/**
 * Lee el rol del usuario. Si la base todavía no tiene la columna `puede_alta` (falta correr supabase/schema.sql),
 * reintenta sin ella: así quien ya tenía acceso (el administrador) no queda afuera mientras se actualiza la base.
 */
async function leerPersonal(userId: string): Promise<{ fila: FilaPersonal | null; error: boolean }> {
  const completo = await supabase.from('personal').select('rol,nombre,puede_alta').eq('usuario_id', userId).maybeSingle();
  if (!completo.error) return { fila: (completo.data as FilaPersonal | null) ?? null, error: false };
  const basico = await supabase.from('personal').select('rol,nombre').eq('usuario_id', userId).maybeSingle();
  return { fila: (basico.data as FilaPersonal | null) ?? null, error: Boolean(basico.error) };
}

/** Cuenta de pantalla de puerta (tabla `puertas`): null si no lo es o si falló la consulta. */
async function leerPuerta(userId: string): Promise<{ nombre: string } | null> {
  const { data, error } = await supabase.from('puertas').select('nombre').eq('usuario_id', userId).maybeSingle();
  return error ? null : ((data as { nombre: string } | null) ?? null);
}

/** Sesión del personal con Supabase Auth; el rol sale de la tabla `personal`. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [puedeAlta, setPuedeAlta] = useState(false);
  const [isDoor, setIsDoor] = useState(false);
  const [checking, setChecking] = useState(supabaseConfigured);

  const loadRole = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setRole(null);
      setName(null);
      setPuedeAlta(false);
      setIsDoor(false);
      return;
    }
    const { fila, error } = await leerPersonal(userId);
    // Un corte de red no es "no tiene rol": se mantiene lo que había en vez de sacarlo del panel.
    if (error) return;
    const puerta = fila ? null : await leerPuerta(userId);
    setRole(rolDesdeBase(fila?.rol));
    setName(fila?.nombre ?? puerta?.nombre ?? null);
    setPuedeAlta(Boolean(fila?.puede_alta));
    setIsDoor(Boolean(puerta));
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    supabase.auth.getSession().then(async ({ data }) => {
      await loadRole(data.session?.user.id);
      setChecking(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        // Fuera del callback (recomendación de supabase-js para no bloquear).
        setTimeout(() => loadRole(session?.user.id), 0);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [loadRole]);

  const login = useCallback(
    async (email: string, password: string) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return errMsg(error);
      const { fila: st } = await leerPersonal(data.user.id);
      if (!st) {
        // ¿Es la cuenta de una pantalla de puerta? Entra solo a /puerta.
        const puerta = await leerPuerta(data.user.id);
        if (puerta) {
          setRole(null);
          setName(puerta.nombre);
          setPuedeAlta(false);
          setIsDoor(true);
          return null;
        }
      }
      if (!st || !rolDesdeBase(st.rol)) {
        await supabase.auth.signOut();
        return 'Este usuario no tiene acceso al panel. Pedile al administrador que lo habilite.';
      }
      setRole(rolDesdeBase(st.rol));
      setName(st.nombre);
      setPuedeAlta(Boolean(st.puede_alta));
      setIsDoor(false);
      return null;
    },
    [],
  );

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setRole(null);
    setName(null);
    setPuedeAlta(false);
    setIsDoor(false);
  }, []);

  return (
    <Ctx.Provider value={{ role, name, isDoor, checking, canMoney: role === 'admin', canCreate: role === 'admin' || (role === 'coach' && puedeAlta), login, logout }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth fuera de AuthProvider');
  return a;
}
