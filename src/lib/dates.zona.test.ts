// La PC corre en Tokio; el gimnasio, en Argentina. Tiene que darse igual que con la PC en Argentina.
const TZ_PREVIA = process.env.TZ;
process.env.TZ = 'Asia/Tokyo';

import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  addDays,
  addMonthsAnchored,
  dayKey,
  diffDays,
  fmtFull,
  fmtHoraEn,
  fmtShort,
  fmtTime,
  horaDe,
  setZonaGimnasio,
  startOfDayMs,
  zonaGimnasio,
} from './dates';
import { ZONA_DEFAULT, ZONAS, esZonaValida } from './zonas';

const INGRESO = Date.UTC(2026, 10, 17, 22, 5); // 19:05 en Argentina, 07:05 del 18 en Tokio

afterEach(() => {
  setZonaGimnasio(ZONA_DEFAULT);
});

afterAll(() => {
  if (TZ_PREVIA === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_PREVIA;
});

describe('zona de la PC', () => {
  it('el proceso está en Tokio (prueba de que el test es válido)', () => {
    expect(new Date(Date.UTC(2026, 10, 17, 22, 5)).getHours()).toBe(7);
  });
});

describe('zona del gimnasio (Argentina) con la PC en Tokio', () => {
  it('fmtTime, horaDe y dayKey usan la zona del gimnasio', () => {
    expect(zonaGimnasio()).toBe('America/Argentina/Buenos_Aires');
    expect(fmtTime(INGRESO)).toBe('19:05');
    expect(horaDe(INGRESO)).toBe(19);
    expect(dayKey(INGRESO)).toBe('2026-11-17');
  });

  it('dayKey cerca de medianoche usa el día de Argentina', () => {
    expect(dayKey(Date.UTC(2026, 10, 18, 2, 30))).toBe('2026-11-17');
  });

  it('startOfDayMs da la medianoche de Argentina (UTC-3)', () => {
    expect(startOfDayMs('2026-11-17')).toBe(Date.UTC(2026, 10, 17, 3, 0, 0));
  });

  it('las cuentas de calendario dan lo mismo que con la PC en Argentina', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-03-10', '2026-03-01')).toBe(9);
    expect(addMonthsAnchored('2026-01-31', 1, 31)).toBe('2026-02-28');
    expect(addMonthsAnchored('2026-11-15', 12, 15)).toBe('2027-11-15');
    expect(fmtShort('2026-11-17')).toBe('17/11');
    expect(fmtFull('2026-11-17')).toBe('17/11/26');
  });
});

describe('setZonaGimnasio', () => {
  it('cambia los resultados a la zona nueva', () => {
    setZonaGimnasio('Europe/Madrid');
    expect(zonaGimnasio()).toBe('Europe/Madrid');
    expect(fmtTime(INGRESO)).toBe('23:05');
    expect(horaDe(INGRESO)).toBe(23);
  });

  it('startOfDayMs respeta el horario de verano de Madrid', () => {
    setZonaGimnasio('Europe/Madrid');
    expect(startOfDayMs('2026-11-17')).toBe(Date.UTC(2026, 10, 16, 23, 0));
  });

  it('una zona inválida vuelve al default', () => {
    setZonaGimnasio('Europe/Madrid');
    setZonaGimnasio('Marte/Olympus');
    expect(zonaGimnasio()).toBe(ZONA_DEFAULT);
    expect(fmtTime(INGRESO)).toBe('19:05');
  });
});

// Propiedad: startOfDayMs(key) es el primer instante del día key en la zona del gimnasio.
function expectPrimerInstante(key: string) {
  const t = startOfDayMs(key);
  expect(dayKey(t)).toBe(key);
  expect(dayKey(t - 1) < key).toBe(true);
  return t;
}

describe('transiciones de horario de verano', () => {
  it('Madrid 2026-03-29 (la medianoche existe)', () => {
    setZonaGimnasio('Europe/Madrid');
    expect(expectPrimerInstante('2026-03-29')).toBe(Date.UTC(2026, 2, 28, 23));
  });

  it('Madrid 2026-10-25 (la medianoche existe)', () => {
    setZonaGimnasio('Europe/Madrid');
    expect(expectPrimerInstante('2026-10-25')).toBe(Date.UTC(2026, 9, 24, 22));
  });

  it('Santiago 2026-09-06: la medianoche no existe, el día empieza a las 01:00', () => {
    setZonaGimnasio('America/Santiago');
    expect(expectPrimerInstante('2026-09-06')).toBe(Date.UTC(2026, 8, 6, 4));
    expect(dayKey(Date.UTC(2026, 8, 6, 3, 59))).toBe('2026-09-05');
    expect(dayKey(Date.UTC(2026, 8, 6, 4))).toBe('2026-09-06');
  });

  it('Santiago 2026-04-05: el reloj vuelve atrás, el día empieza en la primera vez que marca 00:00', () => {
    setZonaGimnasio('America/Santiago');
    expect(expectPrimerInstante('2026-04-05')).toBe(Date.UTC(2026, 3, 5, 4));
    expect(dayKey(Date.UTC(2026, 3, 5, 2, 59))).toBe('2026-04-04');
    expect(dayKey(Date.UTC(2026, 3, 5, 3, 30))).toBe('2026-04-04');
    expect(dayKey(Date.UTC(2026, 3, 5, 4))).toBe('2026-04-05');
  });

  it('diffDays y addMonthsAnchored cruzando las fechas dan lo mismo que sin horario de verano', () => {
    setZonaGimnasio('America/Santiago');
    expect(diffDays('2026-09-06', '2026-09-05')).toBe(1);
    expect(diffDays('2026-04-05', '2026-04-04')).toBe(1);
    expect(addDays('2026-09-05', 1)).toBe('2026-09-06');
    expect(addMonthsAnchored('2026-08-06', 1, 6)).toBe('2026-09-06');
    expect(addMonthsAnchored('2026-03-05', 1, 5)).toBe('2026-04-05');
    setZonaGimnasio('Europe/Madrid');
    expect(diffDays('2026-10-25', '2026-03-29')).toBe(210);
    expect(addMonthsAnchored('2026-03-29', 7, 29)).toBe('2026-10-29');
  });
});

describe('fmtHoraEn', () => {
  it('da la hora de la zona pedida, sin depender de la zona del gimnasio', () => {
    expect(fmtHoraEn('Europe/Madrid', INGRESO)).toBe('23:05');
    expect(fmtHoraEn('America/Santiago', INGRESO)).toBe('19:05');
    expect(fmtHoraEn(ZONA_DEFAULT, INGRESO)).toBe('19:05');
    expect(zonaGimnasio()).toBe(ZONA_DEFAULT);
  });

  it('a medianoche muestra 00:00 y no 24:00', () => {
    expect(fmtHoraEn(ZONA_DEFAULT, Date.UTC(2026, 10, 17, 3, 0))).toBe('00:00');
  });
});

describe('ZONAS', () => {
  it('tiene las 10 zonas y Argentina va primero', () => {
    expect(ZONAS).toHaveLength(10);
    expect(ZONAS[0]).toEqual({ id: 'America/Argentina/Buenos_Aires', pais: 'Argentina' });
    expect(ZONAS.every((z) => z.pais.length > 0)).toBe(true);
  });

  it('esZonaValida acepta solo las de la lista', () => {
    expect(esZonaValida('Europe/Madrid')).toBe(true);
    expect(esZonaValida('Europe/Paris')).toBe(false);
    expect(esZonaValida(undefined)).toBe(false);
  });
});
