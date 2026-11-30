/**
 * Avisos del fin del descanso: pitido corto y vibración. Todo va con try/catch: si el navegador
 * no soporta audio o vibración, la app sigue igual.
 */

type VentanaAudio = Window & { webkitAudioContext?: typeof AudioContext };

let ctx: AudioContext | null = null;

/**
 * Crea (o reanuda) el contexto de audio. Llamarlo dentro de un gesto del usuario:
 * los navegadores no dejan sonar un audio que nació sin un toque previo.
 */
export function prepararAudio(): void {
  try {
    if (!ctx) {
      const AC: typeof AudioContext | undefined = window.AudioContext ?? (window as VentanaAudio).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch {
    /* sin audio: no pasa nada */
  }
}

/** Un tono senoidal de 0,2 s. La rampa de entrada y salida evita el clic al empezar y terminar. */
function tono(c: AudioContext, frecuencia: number, inicio: number): void {
  const osc = c.createOscillator();
  const vol = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = frecuencia;
  vol.gain.setValueAtTime(0.0001, inicio);
  vol.gain.exponentialRampToValueAtTime(0.2, inicio + 0.02);
  vol.gain.setValueAtTime(0.2, inicio + 0.16);
  vol.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.2);
  osc.connect(vol).connect(c.destination);
  osc.start(inicio);
  osc.stop(inicio + 0.2);
}

/** Dos tonos cortos (880 Hz y después 1175 Hz). Si no hubo gesto previo, no suena y no rompe. */
export function pitido(): void {
  try {
    const c = ctx;
    if (!c) return;
    if (c.state === 'suspended') void c.resume().catch(() => {});
    const t = c.currentTime + 0.02;
    tono(c, 880, t);
    tono(c, 1175, t + 0.25);
  } catch {
    /* sin audio: no pasa nada */
  }
}

/** Vibración corta en dos golpes (donde el dispositivo la soporta). */
export function vibrar(): void {
  try {
    navigator.vibrate?.([180, 90, 180]);
  } catch {
    /* sin vibración: no pasa nada */
  }
}
