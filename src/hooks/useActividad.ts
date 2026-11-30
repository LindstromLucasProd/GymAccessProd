import { useCallback, useEffect, useState } from 'react';
import { gymActiveList, gymActivity } from '../lib/api';

const EVENTO = 'gym-actividad';

/** Avisa que cambió la gente que está entrenando (por ejemplo, al terminar una rutina): las pantallas lo vuelven a pedir ya. */
export const avisarActividad = () => window.dispatchEvent(new Event(EVENTO));

export type Presente = { dni: string; name: string; since: number };

/**
 * Gente que está entrenando ahora. `list: true` (solo personal) también trae los nombres.
 * Se actualiza cada `ms`, al volver a la pestaña y cuando alguien llama a `avisarActividad()`.
 * `count` es null hasta la primera respuesta (o si no hay conexión).
 */
export function useActividad({ ms = 15000, list = false }: { ms?: number; list?: boolean } = {}) {
  const [count, setCount] = useState<number | null>(null);
  const [people, setPeople] = useState<Presente[]>([]);

  const load = useCallback(async () => {
    if (document.hidden) return;
    try {
      if (list) {
        const l = await gymActiveList();
        setPeople(l);
        setCount(l.length);
      } else {
        setCount(await gymActivity());
      }
    } catch {
      /* sin conexión: queda el último número */
    }
  }, [list]);

  useEffect(() => {
    load();
    const id = setInterval(load, ms);
    window.addEventListener(EVENTO, load);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    return () => {
      clearInterval(id);
      window.removeEventListener(EVENTO, load);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('focus', load);
    };
  }, [load, ms]);

  return { count, people };
}
