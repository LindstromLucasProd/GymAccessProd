import { useEffect } from 'react';
import { pitido, vibrar } from '../lib/entreno/aviso';

/**
 * Avisa cuando termina el descanso: programa un temporizador hasta `restEnd` y, al llegar, suena y/o vibra
 * según `opciones`. Si el descanso cambia o se apaga, el temporizador anterior se limpia.
 */
export function useAvisoDescanso(restEnd: number, opciones: { sonido: boolean; vibracion: boolean }): void {
  const { sonido, vibracion } = opciones;
  useEffect(() => {
    const ms = restEnd - Date.now();
    if (!restEnd || ms <= 0 || (!sonido && !vibracion)) return;
    const id = setTimeout(() => {
      if (sonido) pitido();
      if (vibracion) vibrar();
    }, ms);
    return () => clearTimeout(id);
  }, [restEnd, sonido, vibracion]);
}

/**
 * Mantiene la pantalla encendida mientras `activa` sea true. Suelta el bloqueo al apagarse o desmontarse,
 * y lo vuelve a pedir cuando la pestaña vuelve a estar visible (el navegador lo libera al ocultarla).
 * Sin soporte (navigator.wakeLock), no hace nada.
 */
export function usePantallaEncendida(activa: boolean): void {
  useEffect(() => {
    if (!activa || !('wakeLock' in navigator)) return;
    let vivo = true;
    let sentinela: WakeLockSentinel | null = null;
    // Un solo pedido a la vez: si ya hay uno en vuelo o un sentinela activo, no se pide otro.
    let pidiendo = false;

    const pedir = async () => {
      if (pidiendo || sentinela || document.visibilityState !== 'visible') return;
      pidiendo = true;
      try {
        const s = await navigator.wakeLock.request('screen');
        // Si mientras esperaba se apagó o se desmontó, lo suelta enseguida.
        if (!vivo) {
          void s.release().catch(() => {});
          return;
        }
        sentinela = s;
        s.addEventListener('release', () => {
          if (sentinela === s) sentinela = null;
        });
      } catch {
        /* sin permiso, batería baja o navegador sin soporte: la pantalla sigue su curso */
      } finally {
        pidiendo = false;
      }
    };
    const alVolver = () => {
      if (document.visibilityState === 'visible') void pedir();
    };

    void pedir();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vivo = false;
      document.removeEventListener('visibilitychange', alVolver);
      const s = sentinela;
      sentinela = null;
      if (s) void s.release().catch(() => {});
    };
  }, [activa]);
}
