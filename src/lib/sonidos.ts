/**
 * Sonidos de la puerta. Se generan en el momento con Web Audio: no hay archivos que bajar.
 * Los ids tienen que ser los mismos que acepta la base (check de `gimnasio` en supabase/schema.sql).
 */
type Onda = 'sine' | 'square' | 'sawtooth' | 'triangle';
/** Una nota: frecuencia en Hz, cuándo empieza y cuánto dura (en segundos). */
export type Nota = { hz: number; en: number; dura: number; onda: Onda };

export type Sonido = { id: string; nombre: string; notas: Nota[] };

const nota = (hz: number, en: number, dura: number, onda: Onda): Nota => ({ hz, en, dura, onda });
const SILENCIO = { id: 'silencio', nombre: 'Sin sonido', notas: [] };

export const SONIDOS_ACEPTADO = [
  { id: 'campanita', nombre: 'Campanita', notas: [nota(880, 0, 0.18, 'sine'), nota(1319, 0.12, 0.4, 'sine')] },
  { id: 'doble_pip', nombre: 'Doble pip', notas: [nota(1245, 0, 0.09, 'sine'), nota(1245, 0.14, 0.12, 'sine')] },
  {
    id: 'escalera',
    nombre: 'Escalera',
    notas: [523, 659, 784, 1047].map((hz, i) => nota(hz, i * 0.09, i === 3 ? 0.3 : 0.1, 'triangle')),
  },
  SILENCIO,
] as const satisfies readonly Sonido[];

export const SONIDOS_RECHAZADO = [
  { id: 'chicharra', nombre: 'Chicharra', notas: [nota(150, 0, 0.6, 'sawtooth'), nota(157, 0, 0.6, 'sawtooth')] },
  { id: 'doble_grave', nombre: 'Doble grave', notas: [nota(220, 0, 0.2, 'square'), nota(220, 0.28, 0.35, 'square')] },
  {
    id: 'bajada',
    nombre: 'Bajada',
    notas: [nota(440, 0, 0.18, 'triangle'), nota(330, 0.18, 0.18, 'triangle'), nota(220, 0.36, 0.45, 'triangle')],
  },
  SILENCIO,
] as const satisfies readonly Sonido[];

export type IdAceptado = (typeof SONIDOS_ACEPTADO)[number]['id'];
export type IdRechazado = (typeof SONIDOS_RECHAZADO)[number]['id'];
export type SonidosPuerta = { aceptado: IdAceptado; rechazado: IdRechazado };

export const SONIDOS_DEFAULT: SonidosPuerta = { aceptado: 'campanita', rechazado: 'chicharra' };

export const esIdAceptado = (v: unknown): v is IdAceptado => SONIDOS_ACEPTADO.some((s) => s.id === v);
export const esIdRechazado = (v: unknown): v is IdRechazado => SONIDOS_RECHAZADO.some((s) => s.id === v);

/**
 * Qué suena según lo que muestra la puerta: solo "ok" es aceptado. Cuota vencida, DNI no registrado
 * y sin conexión suenan como rechazado (en los tres casos el ingreso no quedó habilitado).
 */
export function sonidoPara(resultado: 'ok' | 'no' | 'unk' | 'err', elegidos: SonidosPuerta): Sonido {
  const [lista, id]: [readonly Sonido[], string] =
    resultado === 'ok' ? [SONIDOS_ACEPTADO, elegidos.aceptado] : [SONIDOS_RECHAZADO, elegidos.rechazado];
  return lista.find((s) => s.id === id) ?? lista[0];
}

/** Las ondas cuadradas y de sierra se oyen mucho más fuertes que las suaves: se compensa acá. */
const VOLUMEN: Record<Onda, number> = { sine: 0.7, triangle: 0.7, square: 0.25, sawtooth: 0.3 };

let contexto: AudioContext | null = null;

/**
 * Crea o reanuda el audio. Los navegadores solo lo permiten durante un toque, clic o tecla, y la puerta
 * recién suena cuando contesta la base: hay que llamarla en el gesto. Nunca tira error.
 */
export function prepararAudio(): AudioContext | null {
  try {
    if (typeof AudioContext === 'undefined') return null;
    contexto ??= new AudioContext();
    if (contexto.state !== 'running') void contexto.resume().catch(() => {});
    return contexto;
  } catch {
    return null;
  }
}

/** Reproduce un sonido. Si el navegador no puede, no pasa nada: la puerta sigue funcionando en silencio. */
export function tocar(sonido: Sonido) {
  if (!sonido.notas.length) return;
  const ctx = prepararAudio();
  if (!ctx) return;
  try {
    const ahora = ctx.currentTime;
    for (const n of sonido.notas) {
      const osc = ctx.createOscillator();
      const gan = ctx.createGain();
      const desde = ahora + n.en;
      osc.type = n.onda;
      osc.frequency.value = n.hz;
      // Entrada y salida suaves: sin esto cada nota empieza y termina con un chasquido.
      gan.gain.setValueAtTime(0.001, desde);
      gan.gain.exponentialRampToValueAtTime(VOLUMEN[n.onda], desde + 0.01);
      gan.gain.setValueAtTime(VOLUMEN[n.onda], desde + n.dura * 0.6);
      gan.gain.exponentialRampToValueAtTime(0.001, desde + n.dura);
      osc.connect(gan).connect(ctx.destination);
      osc.start(desde);
      osc.stop(desde + n.dura);
    }
  } catch {
    // Audio no disponible.
  }
}
