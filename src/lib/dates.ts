import { ZONA_DEFAULT, esZonaValida } from './zonas';

export const DAY = 86_400_000;
const MINUTO = 60_000;
const pad = (n: number) => String(n).padStart(2, '0');

// Zona del gimnasio. Todo lo que es hora o día de un instante se calcula en esta zona, no en la de la PC.
let zona: string = ZONA_DEFAULT;
export function setZonaGimnasio(z: string) {
  zona = esZonaValida(z) ? z : ZONA_DEFAULT;
}
export const zonaGimnasio = () => zona;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(z: string) {
  let f = formatters.get(z);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: z,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    formatters.set(z, f);
  }
  return f;
}

/** Partes de calendario de un instante en la zona del gimnasio. */
function partes(ms: number) {
  const p: Record<string, string> = {};
  for (const x of formatter(zona).formatToParts(ms)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute };
}

// Claves 'YYYY-MM-DD' <-> ms de medianoche UTC. Las cuentas de calendario van en UTC para no depender de la PC.
const claveAMs = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const msAClave = (ms: number) => {
  const x = new Date(ms);
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
};

/** Día del instante en la zona del gimnasio, 'YYYY-MM-DD'. */
export function dayKey(d: Date | number = new Date()) {
  const p = partes(new Date(d).getTime());
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

/** Date a medianoche UTC de la clave. Leelo con getUTC*, nunca con getDay/getDate locales. */
export function keyToDate(key: string) {
  return new Date(claveAMs(key));
}

/** Día de la semana de la clave: 0 = domingo. */
export const diaSemana = (key: string) => new Date(claveAMs(key)).getUTCDay();

/** Día del mes de la clave (1–31). */
export const diaDelMes = (key: string) => new Date(claveAMs(key)).getUTCDate();

export function addDays(key: string, n: number) {
  return msAClave(claveAMs(key) + n * DAY);
}

/** a − b en días. */
export const diffDays = (a: string, b: string) => Math.round((claveAMs(a) - claveAMs(b)) / DAY);

/**
 * Suma `months` meses de calendario a `base` y cae en el día `day` (si ese mes no lo tiene, el último día).
 * Igual que proximo_vencimiento en la base: del 5 al 5 del mes siguiente, sin importar cuántos días tenga cada mes.
 */
export function addMonthsAnchored(base: string, months: number, day: number) {
  const b = new Date(claveAMs(base));
  const y = b.getUTCFullYear();
  const m = b.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return msAClave(Date.UTC(y, m, Math.min(day, last)));
}

// Ningún desfase real supera 26 h de distancia con la medianoche UTC del día: es el margen de la búsqueda.
const VENTANA_DIA = 26 * 60 * MINUTO;

/**
 * Primer instante (ms) del día `key` en la zona del gimnasio.
 * Busca por minuto el primer punto donde dayKey ya es `key`: así sirve aunque la medianoche no exista
 * (el reloj salta de 00:00 a 01:00) o se repita (el reloj vuelve de 00:00 a 23:00 del día anterior).
 */
export function startOfDayMs(key: string) {
  const medianocheUtc = claveAMs(key);
  // lo: dayKey < key (seguro); hi: dayKey >= key (seguro). Invariante durante la búsqueda.
  let lo = (medianocheUtc - VENTANA_DIA) / MINUTO;
  let hi = (medianocheUtc + VENTANA_DIA) / MINUTO;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (dayKey(mid * MINUTO) >= key) hi = mid;
    else lo = mid;
  }
  return hi * MINUTO;
}

export const fmtShort = (key: string) => {
  const d = new Date(claveAMs(key));
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
};

/** 'HH:MM' del instante en la zona del gimnasio. */
export const fmtTime = (ms: number) => {
  const p = partes(ms);
  return `${pad(p.h)}:${pad(p.min)}`;
};

const formattersHora = new Map<string, Intl.DateTimeFormat>();
/** 'HH:MM' del instante en la zona `zona` (no la del gimnasio). Para mostrar la hora de otras zonas. */
export function fmtHoraEn(zona: string, ms: number): string {
  let f = formattersHora.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    formattersHora.set(zona, f);
  }
  return f.format(ms);
}

/** Hora 0–23 del instante en la zona del gimnasio. */
export const horaDe = (ms: number) => partes(ms).h;

export function fmtWhen(ms: number, today = dayKey()) {
  const k = dayKey(ms);
  const n = diffDays(today, k);
  if (n === 0) return `Hoy ${fmtTime(ms)}`;
  if (n === 1) return `Ayer ${fmtTime(ms)}`;
  return `${fmtShort(k)} ${fmtTime(ms)}`;
}

export function fmtDayLong(key: string, today = dayKey()) {
  const n = diffDays(today, key);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Ayer';
  const s = new Date(claveAMs(key))
    .toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace('.', '');
  return s[0].toUpperCase() + s.slice(1);
}

/** "hoy", "ayer", "hace 5 días". */
export function relDays(ms: number | undefined, today = dayKey()) {
  if (ms === undefined) return 'nunca';
  const n = diffDays(today, dayKey(ms));
  return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`;
}

export const fmtFull = (key: string) => {
  const d = new Date(claveAMs(key));
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${String(d.getUTCFullYear()).slice(2)}`;
};
