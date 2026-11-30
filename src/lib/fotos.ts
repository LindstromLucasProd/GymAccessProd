// Fotos de las máquinas de cada ejercicio (Supabase Storage, bucket público `ejercicios`).
// Las sube el personal al armar la rutina; el alumno solo las ve. No son datos sensibles.
import type { ExercisePhotos } from '../data/types';
import { supabase } from './supabase';

export const BUCKET = 'ejercicios';
/** Lado mayor de la foto guardada: alcanza para verla a pantalla completa en un celular y pesa ~100 KB. */
const LADO_MAX = 1024;
const CALIDAD = 0.82;

export type Lado = 'start' | 'end';
export const NOMBRE_LADO: Record<Lado, string> = { start: 'Inicio', end: 'Final' };

/** Error con un mensaje que ya se puede mostrar tal cual (en español). */
export class ErrorFoto extends Error {}

/** Achica y convierte a JPEG. Respeta la orientación de la cámara y no depende del tamaño original (los celulares sacan fotos de 5-12 MB). */
export async function comprimir(file: File, ladoMax = LADO_MAX, calidad = CALIDAD): Promise<Blob> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    throw new ErrorFoto('Elegí un archivo de imagen (foto).');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, ladoMax / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('sin canvas');
    ctx.fillStyle = '#fff'; // los PNG con transparencia no quedan negros
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', calidad));
    if (!blob) throw new Error('sin blob');
    return blob;
  } catch {
    throw new ErrorFoto('No se pudo leer la foto. Probá con otra (JPG o PNG).');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Sube la foto con un nombre único (así nunca se ve una versión vieja en caché) y devuelve su ruta. */
export async function subirFoto(rutinaId: string, ejercicioId: string, lado: Lado, blob: Blob): Promise<string> {
  const ruta = `${rutinaId}/${ejercicioId}-${lado === 'start' ? 'inicio' : 'final'}-${Date.now().toString(36)}.jpg`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return ruta;
}

/** Borra fotos que ya no se usan. Si falla no pasa nada grave (queda un archivo suelto), por eso no avisa. */
export async function borrarFotos(rutas: string[]) {
  const unicas = [...new Set(rutas)];
  if (!unicas.length) return;
  try {
    await supabase.storage.from(BUCKET).remove(unicas);
  } catch {
    /* ignorar */
  }
}

/** Dirección pública de una foto. Siempre cuelga del bucket: una ruta rara no puede apuntar a otro sitio. */
export const urlFoto = (ruta: string) => supabase.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;

/** Fotos que tiene un ejercicio, en orden (inicio, final). */
export function fotosDe(p?: ExercisePhotos): { lado: Lado; ruta: string }[] {
  const out: { lado: Lado; ruta: string }[] = [];
  if (p?.start) out.push({ lado: 'start', ruta: p.start });
  if (p?.end) out.push({ lado: 'end', ruta: p.end });
  return out;
}

/** Copia las fotos poniendo (o quitando, con `ruta` undefined) una de las dos. Siempre en el mismo orden de claves. */
export function conFoto(p: ExercisePhotos | undefined, lado: Lado, ruta?: string): ExercisePhotos | undefined {
  const start = lado === 'start' ? ruta : p?.start;
  const end = lado === 'end' ? ruta : p?.end;
  if (!start && !end) return undefined;
  return { ...(start ? { start } : {}), ...(end ? { end } : {}) };
}

/** Todas las rutas de fotos de una lista de ejercicios. */
export const rutasDe = (ejercicios: { photos?: ExercisePhotos }[] | undefined) =>
  (ejercicios ?? []).flatMap((e) => fotosDe(e.photos).map((f) => f.ruta));
