import { useEffect, useState } from 'react';
import { dayKey, zonaGimnasio } from '../lib/dates';
import { useZonaGimnasio } from '../lib/zonaGimnasio';

/** Fecha actual, refrescada cada `ms` milisegundos. Al cambiar la zona del gimnasio, quien la usa se vuelve a dibujar. */
export function useNow(ms = 1000) {
  // Solo para suscribirse: el cambio de zona vuelve a renderizar y fmtClock/fmtDayTime salen en la zona nueva.
  useZonaGimnasio();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

const ZONA_HORA = { hour: '2-digit', minute: '2-digit', hour12: false } as const;

export const fmtClock = (d: Date) => d.toLocaleTimeString('es-AR', { ...ZONA_HORA, timeZone: zonaGimnasio() });

export function fmtDayTime(d: Date) {
  const zona = zonaGimnasio();
  const day = d.toLocaleDateString('es-AR', { weekday: 'long', timeZone: zona });
  const month = d.toLocaleDateString('es-AR', { month: 'short', timeZone: zona }).replace('.', '');
  const dia = Number(dayKey(d).slice(8, 10));
  return `${day[0].toUpperCase()}${day.slice(1)} ${dia} ${month} · ${fmtClock(d)}`;
}
