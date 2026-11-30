// Fotos de alumnos y comprobantes (Supabase Storage, buckets PRIVADOS). Son datos personales: el archivo se llama
// con un código al azar, se ve con una dirección firmada que vence y no se guarda para usar sin conexión.
import { comprimir } from './fotos';
import { errMsg, supabase } from './supabase';

export type Deposito = 'alumnos' | 'comprobantes';

/** Lado mayor y calidad del JPEG. Un comprobante necesita más resolución para que se pueda leer. */
const TAMANO: Record<Deposito, { lado: number; calidad: number }> = {
  alumnos: { lado: 640, calidad: 0.82 },
  comprobantes: { lado: 1800, calidad: 0.82 },
};

type Respuesta = PromiseLike<{ data: unknown; error: unknown }>;

async function subir(deposito: Deposito, file: File): Promise<string> {
  const { lado, calidad } = TAMANO[deposito];
  const blob = await comprimir(file, lado, calidad);
  const ruta = `${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(deposito).upload(ruta, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(errMsg(error));
  return ruta;
}

/** Elimina archivos que ya nadie usa. Devuelve false si alguno quedó sin borrar. Nunca tira error. */
export async function quitarArchivos(deposito: Deposito, rutas: string[]): Promise<boolean> {
  if (!rutas.length) return true;
  rutas.forEach((r) => firmadas.delete(`${deposito}/${r}`));
  try {
    const { data, error } = await supabase.storage.from(deposito).remove(rutas);
    return !error && data?.length === rutas.length;
  } catch {
    return false;
  }
}

/**
 * Sube el archivo nuevo (o ninguno, para quitar), cambia la referencia en la base y elimina el anterior.
 * Si la base rechaza el cambio, lo recién subido se borra.
 */
async function reemplazar(deposito: Deposito, file: File | null, fijar: (ruta: string | null) => Respuesta): Promise<void> {
  const nueva = file ? await subir(deposito, file) : null;
  const { data, error } = await fijar(nueva);
  if (error) {
    if (nueva) await quitarArchivos(deposito, [nueva]);
    throw new Error(errMsg(error));
  }
  if (typeof data === 'string') await quitarArchivos(deposito, [data]);
}

export const fijarFotoAlumno = (dni: string, file: File | null) =>
  reemplazar('alumnos', file, (ruta) => supabase.rpc('alumno_fijar_foto', { p_dni: dni, p_ruta: ruta }));

/** Por id del cobro, o por DNI (el último cobro propio de ese alumno: la renovación y el alta no devuelven el id). */
export const fijarComprobanteCobro = (destino: { cobro: string } | { dni: string }, file: File | null) =>
  reemplazar('comprobantes', file, (ruta) =>
    supabase.rpc('cobro_fijar_comprobante', {
      p_ruta: ruta,
      ...('cobro' in destino ? { p_cobro: destino.cobro } : { p_dni: destino.dni }),
    }),
  );

export const fijarComprobanteGasto = (gasto: string, file: File | null) =>
  reemplazar('comprobantes', file, (ruta) => supabase.rpc('gasto_fijar_comprobante', { p_gasto: gasto, p_ruta: ruta }));

/**
 * Para usar justo después de cobrar o cargar un gasto: la operación ya quedó hecha, así que un fallo al subir NO
 * puede parecer un fallo del cobro. Devuelve el texto a sumar al aviso ('' si salió bien o no había archivo).
 */
export async function adjuntarDespues(
  file: File | null,
  donde: 'Cobros' | 'Gastos',
  adjuntar: (f: File) => Promise<void>,
  /** La Caja es solo del administrador: a un entrenador se le dice que se lo pida. */
  esAdmin = true,
) {
  if (!file) return '';
  try {
    await adjuntar(file);
    return '';
  } catch {
    const como = esAdmin ? 'se puede agregar en' : 'pedile al administrador que lo agregue en';
    return ` · No se pudo guardar el comprobante: ${como} Caja › ${donde}`;
  }
}

/** Lo que devuelve `alumno_borrar`: los archivos que quedaron sin dueño. Devuelve false si alguno no se pudo eliminar. */
export async function quitarDeAlumno(r: { fotos?: string[]; comprobantes?: string[] } | null): Promise<boolean> {
  const [a, b] = await Promise.all([quitarArchivos('alumnos', r?.fotos ?? []), quitarArchivos('comprobantes', r?.comprobantes ?? [])]);
  return a && b;
}

const VALE_SEGUNDOS = 3600;
/** Direcciones firmadas ya pedidas (solo en memoria), para no pedir una por cada vez que se dibuja. */
const firmadas = new Map<string, { url: string; hasta: number }>();

/** Dirección para ver un archivo privado, o null si no se puede (sin permiso, sin conexión o ya no está). */
export async function urlFirmada(deposito: Deposito, ruta: string): Promise<string | null> {
  const clave = `${deposito}/${ruta}`;
  const guardada = firmadas.get(clave);
  if (guardada && guardada.hasta > Date.now()) return guardada.url;
  try {
    const { data, error } = await supabase.storage.from(deposito).createSignedUrl(ruta, VALE_SEGUNDOS);
    if (error || !data) return null;
    // Se renueva antes de que venza.
    firmadas.set(clave, { url: data.signedUrl, hasta: Date.now() + (VALE_SEGUNDOS - 600) * 1000 });
    return data.signedUrl;
  } catch {
    return null;
  }
}
