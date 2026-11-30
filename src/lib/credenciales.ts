// Lógica pura de las credenciales de los alumnos (códigos de activación). Nada de acá toca la red ni el almacenamiento del
// navegador: el código existe solo en lo que devuelve la base y en la memoria de la pantalla.
//
// Cómo entra un alumno a la app: recepción le genera un código de activación (8 números, un solo uso, vence a los 7 días);
// el alumno entra con su DNI + ese código y crea su propio PIN de 6 números. El personal nunca ve el PIN: en la base queda
// solo su hash (bcrypt), igual que el del código.
import { diffDays } from './dates';
import { numeroWhatsApp, type PaisWa } from './caja';

/** Cuántos alumnos van en cada llamada a la base (el máximo de la función es 100). */
export const TAMANO_LOTE = 50;

export const PIN_LEN = 6;
export const CODIGO_LEN = 8;
/** Días que vale un código de activación (lo fija la base: `alumno_generar_codigo`). */
export const DIAS_CODIGO = 7;

export type ModoCodigos = 'nuevos' | 'sin_uso' | 'todos';
export type EstadoCodigo = 'nuevo' | 'reemplazado' | 'ya_tenia' | 'no_existe';

/** Una fila del resultado. `incierto`: la respuesta del lote no llegó (puede que la base sí haya guardado los códigos). `error`: el lote falló y no quedó nada. */
export type FilaCodigo = {
  dni: string;
  codigo: string | null;
  estado: EstadoCodigo | 'incierto' | 'error';
  mensaje?: string;
};

/** Estado de acceso de un alumno (lo que devuelve `alumnos_acceso`, sin hashes). Sin fila: nunca tuvo PIN ni código. */
export type FilaAcceso = {
  dni: string;
  /** Tiene PIN creado. */
  tienePin: boolean;
  /** Cuándo se creó el PIN (null sin PIN). */
  desde: string | null;
  /** Última vez que entró a la app (null si nunca). */
  ultimoIngreso: string | null;
  bloqueado: boolean;
  /** Hasta cuándo vale su código de activación sin usar (null si no tiene uno vigente). */
  codigoVence: string | null;
};

/** Ya activó su cuenta: entró al menos una vez con su PIN. */
export const activo = (f: FilaAcceso | undefined): boolean => f?.ultimoIngreso != null;
/** Tiene un código vigente que todavía no usó. */
export const codigoPendiente = (f: FilaAcceso | undefined): boolean => !activo(f) && f?.codigoVence != null;

export type FiltroCredenciales = 'sin_activar_vigente' | 'sin_activar' | 'codigo_pendiente' | 'todos';

export function partirEnLotes<T>(items: readonly T[], tamano = TAMANO_LOTE): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < items.length; i += tamano) lotes.push(items.slice(i, i + tamano));
  return lotes;
}

/**
 * Alumnos que entran en cada filtro.
 *  · `sin_activar_vigente`: no activó, no tiene código pendiente y tiene la cuota al día (la selección inicial).
 *  · `sin_activar`: no activó, tenga o no código o cuota al día.
 *  · `codigo_pendiente`: tiene un código vigente sin usar.
 *  · `todos`: todos los alumnos.
 */
export function candidatos<T extends { dni: string; paidUntil: string }>(
  alumnos: readonly T[],
  acceso: ReadonlyMap<string, FilaAcceso>,
  filtro: FiltroCredenciales,
  hoy: string,
): T[] {
  return alumnos.filter((a) => {
    const fila = acceso.get(a.dni);
    switch (filtro) {
      case 'sin_activar_vigente':
        return !activo(fila) && !codigoPendiente(fila) && diffDays(a.paidUntil, hoy) >= 0;
      case 'sin_activar':
        return !activo(fila);
      case 'codigo_pendiente':
        return codigoPendiente(fila);
      case 'todos':
        return true;
    }
  });
}

export type RespuestaLote =
  | { filas: { dni: string; codigo: string | null; estado: EstadoCodigo }[] }
  | { error: string; incierto: boolean };

/**
 * Genera códigos en lotes de a `TAMANO_LOTE`, en serie. Un lote que falla no frena a los que siguen:
 *  · error con respuesta de la base: la transacción se deshizo y no quedó ningún código → `error`.
 *  · sin respuesta (corte de red): puede que la base haya guardado los códigos → `incierto`. Se recuperan con el modo `sin_uso`,
 *    que es seguro porque esos códigos nunca se mostraron ni se usaron.
 */
export async function generarEnLotes(
  dnis: readonly string[],
  modo: ModoCodigos,
  llamar: (lote: string[], modo: ModoCodigos) => Promise<RespuestaLote>,
  onProgreso?: (hechos: number, total: number) => void,
): Promise<FilaCodigo[]> {
  const unicos = [...new Set(dnis)];
  const salida: FilaCodigo[] = [];
  onProgreso?.(0, unicos.length);
  for (const lote of partirEnLotes(unicos)) {
    let r: RespuestaLote;
    try {
      r = await llamar(lote, modo);
    } catch (e) {
      r = { error: e instanceof Error ? e.message : 'Se cortó la conexión', incierto: true };
    }
    if ('error' in r) {
      for (const dni of lote) salida.push({ dni, codigo: null, estado: r.incierto ? 'incierto' : 'error', mensaje: r.error });
    } else {
      salida.push(...r.filas);
    }
    onProgreso?.(salida.length, unicos.length);
  }
  return salida;
}

/** Filas cuyo lote quedó sin respuesta: se reintentan con el modo `sin_uso`. */
export const dnisInciertos = (filas: readonly FilaCodigo[]): string[] => filas.filter((f) => f.estado === 'incierto').map((f) => f.dni);

/** Filas cuyo lote falló del todo: se reintentan con el modo original. */
export const dnisConError = (filas: readonly FilaCodigo[]): string[] => filas.filter((f) => f.estado === 'error').map((f) => f.dni);

/** El código en dos grupos de 4, más fácil de dictar y copiar: «4829 1307». */
export const fmtCodigo = (c: string): string => (c.length === CODIGO_LEN ? `${c.slice(0, 4)} ${c.slice(4)}` : c);

/** Mensaje de WhatsApp con el código. Sin el DNI: el que lo lea sin el DNI no puede activar la cuenta. `nombre` es el de pila. */
export function textoWhatsAppCodigo({
  nombre,
  codigo,
  gimnasio,
  url,
}: {
  nombre: string;
  codigo: string;
  gimnasio: string;
  url: string;
}): string {
  return (
    `Hola ${nombre.trim().split(/\s+/)[0]}, activá tu cuenta en la app de ${gimnasio}: ${url}\n` +
    `Tocá «Registrarse», escribí tu DNI y poné este código:${fmtCodigo(codigo)}\n` +
    `Ahí creás tu propio PIN. El código sirve una sola vez y vence en ${DIAS_CODIGO} días.`
  );
}

/**
 * Link para abrir el chat de WhatsApp con el mensaje ya escrito: `wa.me/<número>?text=…`. Sin `texto` abre solo el chat.
 * Ojo: con texto, el código viaja en la dirección (queda en el historial del navegador). null si el teléfono no sirve.
 */
export function linkWhatsApp(telefono: string | undefined, pais: PaisWa = 'AR', texto?: string): string | null {
  const n = numeroWhatsApp(telefono, pais);
  if (!n) return null;
  return texto ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : `https://wa.me/${n}`;
}

/** Dirección que lleva el QR: la de la app, sin DNI ni código ni parámetros. */
export const urlDeLaApp = (origen: string): string => `${origen.replace(/\/$/, '')}/`;

/**
 * Modo con el que se reintenta un grupo de filas de la corrida, sin tocar el modo original de la corrida:
 *  · `error` (la base no guardó nada): el mismo modo de la corrida, para que haga lo mismo que no pudo hacer.
 *  · `incierto` (puede que la base sí haya guardado): `sin_uso`, el mínimo necesario. Recupera los códigos que quedaron guardados
 *    sin mostrarse y no toca a quien ya activó; si la base no había guardado nada, esos siguen igual.
 */
export const modoDeReintento = (original: ModoCodigos, grupo: 'error' | 'incierto'): ModoCodigos =>
  grupo === 'error' ? original : 'sin_uso';

/**
 * PIN fácil de adivinar (la base aplica la misma regla en `pin_debil`): todos iguales (111111), escalera para arriba o para
 * abajo (123456, 987654, también dando la vuelta: 890123) o los últimos 6 números del DNI.
 */
export function pinDebil(pin: string, dni: string): boolean {
  if (!/^\d{6}$/.test(pin)) return false;
  if (/^(\d)\1{5}$/.test(pin) || pin === dni.slice(-6)) return true;
  const d = pin.split('').map(Number);
  const sube = d.every((x, i) => i === 0 || x === (d[i - 1] + 1) % 10);
  const baja = d.every((x, i) => i === 0 || x === (d[i - 1] + 9) % 10);
  return sube || baja;
}
