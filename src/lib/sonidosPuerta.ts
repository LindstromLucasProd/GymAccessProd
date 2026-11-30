import { SONIDOS_DEFAULT, esIdAceptado, esIdRechazado, type SonidosPuerta } from './sonidos';
import { errMsg, supabase } from './supabase';

/** Clave de localStorage con los últimos sonidos que respondió la base: sirven aunque no haya conexión. */
const CLAVE = 'gym.sonidos';

let enMemoria: SonidosPuerta = SONIDOS_DEFAULT;

function validar(v: unknown): SonidosPuerta | null {
  const s = v as Partial<SonidosPuerta> | null;
  return s && esIdAceptado(s.aceptado) && esIdRechazado(s.rechazado) ? { aceptado: s.aceptado, rechazado: s.rechazado } : null;
}

/** Los sonidos a usar ahora. Lee lo guardado cada vez, así toma lo que haya cambiado otra pestaña. Nunca tira. */
export function sonidosActuales(): SonidosPuerta {
  try {
    return validar(JSON.parse(localStorage.getItem(CLAVE) ?? 'null')) ?? enMemoria;
  } catch {
    return enMemoria;
  }
}

function recordar(s: SonidosPuerta) {
  enMemoria = s;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(s));
  } catch {
    // Sin almacenamiento quedan solo en memoria.
  }
}

/** Pregunta a la base qué sonidos eligió el administrador y los recuerda. Tira error si no puede. */
export async function leerSonidos(): Promise<SonidosPuerta> {
  const { data, error } = await supabase.rpc('sonidos_puerta');
  if (error) throw new Error(errMsg(error));
  const s = validar(data);
  if (!s) throw new Error('La base devolvió un sonido que esta versión no conoce: actualizá la página');
  recordar(s);
  return s;
}

/** Actualiza en segundo plano; si falla (sin conexión o base sin actualizar) quedan los que ya había. */
export function refrescarSonidos(): Promise<void> {
  return leerSonidos().then(
    () => undefined,
    () => undefined,
  );
}

/** Solo el administrador (lo controla la base). */
export async function guardarSonidos(s: SonidosPuerta): Promise<void> {
  const { error } = await supabase.rpc('fijar_sonidos_puerta', { p_aceptado: s.aceptado, p_rechazado: s.rechazado });
  if (error) throw new Error(errMsg(error));
  recordar(s);
}
