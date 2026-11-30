import { useSyncExternalStore } from 'react';
import { setZonaGimnasio, zonaGimnasio } from './dates';
import { supabase } from './supabase';
import { ZONA_DEFAULT, esZonaValida } from './zonas';

/** Sin zona guardada, si la base no contesta en este tiempo la app arranca con la zona por defecto. */
const TIEMPO_MAXIMO_MS = 4000;
/** Al volver la pestaña a primer plano, como mucho una consulta por este intervalo. */
const MINIMO_ENTRE_VUELTAS_MS = 60_000;
/** Clave de localStorage con la última zona válida que respondió la base. */
const CLAVE_GUARDADA = 'gym.zona';

const suscriptores = new Set<() => void>();

/** Avisa cada vez que se aplica una zona del gimnasio. Devuelve la función para dejar de escuchar. */
export function suscribirZona(cb: () => void): () => void {
  suscriptores.add(cb);
  return () => {
    suscriptores.delete(cb);
  };
}

/** Aplica la zona (si no es válida queda la de por defecto) y avisa a quien esté escuchando. */
export function aplicarZonaGimnasio(z: string) {
  setZonaGimnasio(z);
  suscriptores.forEach((cb) => cb());
}

/** Zona del gimnasio actual. El componente que la usa se vuelve a dibujar cuando cambia. */
export function useZonaGimnasio(): string {
  return useSyncExternalStore(suscribirZona, zonaGimnasio, zonaGimnasio);
}

/** Última zona válida guardada en este navegador, o null. Nunca tira: sin almacenamiento no hay zona guardada. */
function leerZonaGuardada(): string | null {
  try {
    const z = localStorage.getItem(CLAVE_GUARDADA);
    return esZonaValida(z) ? z : null;
  } catch {
    return null;
  }
}

function guardarZona(z: string) {
  try {
    localStorage.setItem(CLAVE_GUARDADA, z);
  } catch {
    // Sin almacenamiento (modo privado, cuota llena) la app funciona igual; solo no recuerda la zona.
  }
}

/** Pregunta la zona a la base. Nunca tira: si falla o la zona no está en la lista, devuelve null. */
async function consultarZona(): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('zona_gimnasio');
    return !error && esZonaValida(data) ? data : null;
  } catch {
    return null;
  }
}

// Cada consulta lleva un número de orden: una respuesta vieja nunca pisa a una más nueva que ya se aplicó.
let pedidos = 0;
let ultimaAplicada = 0;

/**
 * Consulta la zona. Si la respuesta es válida y es la más nueva, la guarda, la aplica si cambió y resuelve true.
 * Una respuesta tardía se aplica igual cuando llega. Nunca rechaza.
 */
function pedirZona(): Promise<boolean> {
  const numero = ++pedidos;
  return consultarZona().then((z) => {
    if (z === null || numero <= ultimaAplicada) return false;
    ultimaAplicada = numero;
    guardarZona(z);
    if (z !== zonaGimnasio()) aplicarZonaGimnasio(z);
    return true;
  });
}

/** Vuelve a preguntar la zona a la base y la aplica si cambió. Nunca tira error. */
export function refrescarZonaGimnasio(): Promise<void> {
  return pedirZona().then(() => undefined);
}

/**
 * Fija una zona que acaba de guardar este navegador. Pasa a ser la más nueva: ninguna consulta
 * lanzada antes (en vuelo) puede pisarla. Si z no es válida, no cambia nada.
 */
export function fijarZonaLocal(z: string) {
  if (!esZonaValida(z)) return;
  ultimaAplicada = ++pedidos;
  guardarZona(z);
  if (z !== zonaGimnasio()) aplicarZonaGimnasio(z);
}

/**
 * Carga la zona del gimnasio antes del primer render. No tira error.
 * - Con una zona guardada válida: la aplica y resuelve enseguida; la base confirma en segundo plano.
 * - Sin zona guardada: espera a la base hasta 4 s. Si no contesta a tiempo, queda Argentina, y si la base
 *   contesta después igual se aplica.
 * Devuelve la zona aplicada al resolver.
 */
export async function cargarZonaGimnasio(): Promise<string> {
  const guardada = leerZonaGuardada();
  if (guardada) {
    aplicarZonaGimnasio(guardada);
    void refrescarZonaGimnasio();
    return guardada;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), TIEMPO_MAXIMO_MS);
  });
  const confirmada = await Promise.race([pedirZona(), tope]);
  clearTimeout(timer);
  if (!confirmada) aplicarZonaGimnasio(ZONA_DEFAULT);
  return zonaGimnasio();
}

/**
 * Mantiene la zona al día mientras la app está abierta: al volver la pestaña a primer plano vuelve a
 * consultarla (como mucho una vez por minuto). Devuelve la función para dejar de escuchar.
 */
export function vigilarZonaGimnasio(): () => void {
  let ultimaConsulta = 0;
  const alCambiarVisibilidad = () => {
    if (document.visibilityState !== 'visible') return;
    const ahora = Date.now();
    if (ahora - ultimaConsulta < MINIMO_ENTRE_VUELTAS_MS) return;
    ultimaConsulta = ahora;
    void refrescarZonaGimnasio();
  };
  document.addEventListener('visibilitychange', alCambiarVisibilidad);
  return () => document.removeEventListener('visibilitychange', alCambiarVisibilidad);
}
