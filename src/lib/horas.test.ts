// La PC corre en Tokio; el gimnasio, en Argentina. Tiene que darse igual que con la PC en Argentina.
const TZ_PREVIA = process.env.TZ;
process.env.TZ = 'Asia/Tokyo';

import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { horaDe, setZonaGimnasio } from './dates';
import { HORAS_DE_ATENCION, ingresosPorHora, rangoHoras } from './horas';
import { ZONA_DEFAULT } from './zonas';

const INGRESO = Date.UTC(2026, 10, 17, 22, 5); // 19:05 en Argentina
const A_0640 = Date.UTC(2026, 10, 17, 9, 40); // 06:40 en Argentina
const A_2315 = Date.UTC(2026, 10, 18, 2, 15); // 23:15 en Argentina

afterEach(() => {
  setZonaGimnasio(ZONA_DEFAULT);
});

afterAll(() => {
  if (TZ_PREVIA === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_PREVIA;
});

describe('zona de la PC', () => {
  it('el proceso está en Tokio (prueba de que el test es válido)', () => {
    expect(new Date(INGRESO).getHours()).toBe(7);
  });
});

describe('horaDe con la zona del gimnasio', () => {
  it('un ingreso a las 22:05 UTC cae en la hora 19 en Argentina', () => {
    expect(horaDe(INGRESO)).toBe(19);
  });

  it('y en la hora 23 con el gimnasio en Madrid', () => {
    setZonaGimnasio('Europe/Madrid');
    expect(horaDe(INGRESO)).toBe(23);
  });
});

describe('ingresosPorHora', () => {
  it('cuenta los instantes en cada hora del gimnasio', () => {
    const ats = [INGRESO, INGRESO + 60_000, A_0640];
    expect(ingresosPorHora(ats, [6, 7, 19])).toEqual([1, 0, 2]);
  });

  it('sin instantes devuelve ceros del largo de las horas', () => {
    expect(ingresosPorHora([], [7, 8, 9])).toEqual([0, 0, 0]);
  });
});

describe('rangoHoras', () => {
  it('sin instantes devuelve 7..22', () => {
    expect(rangoHoras([])).toEqual(Array.from({ length: 16 }, (_, i) => i + 7));
  });

  it('con 06:40 y 23:15 (hora Argentina) se extiende a 6..23', () => {
    const r = rangoHoras([A_0640, A_2315]);
    expect(r[0]).toBe(6);
    expect(r[r.length - 1]).toBe(23);
    expect(r).toHaveLength(18);
  });

  it('con solo 06:40 se extiende a 6..22', () => {
    const r = rangoHoras([A_0640]);
    expect(r[0]).toBe(6);
    expect(r[r.length - 1]).toBe(22);
    expect(r).toHaveLength(17);
  });

  it('es contiguo y respeta desde/hasta pasados', () => {
    expect(rangoHoras([INGRESO], 9, 20)).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it('con datos de varios días (como Estadísticas) toma el extremo más temprano y más tarde de todos', () => {
    const DIA_ANTERIOR_2315 = A_2315 - 2 * 86_400_000; // 23:15 de hace dos días
    const DIA_ANTERIOR_0550 = Date.UTC(2026, 10, 15, 8, 50); // 05:50 de hace dos días
    const r = rangoHoras([INGRESO, A_0640, DIA_ANTERIOR_2315, DIA_ANTERIOR_0550]);
    expect(r[0]).toBe(5);
    expect(r[r.length - 1]).toBe(23);
    expect(r).toHaveLength(19);
  });

  it('sin datos fuera de 7–22 el rango queda igual que el fijo de siempre', () => {
    expect(rangoHoras([INGRESO, A_0640 + 3 * 3_600_000])).toEqual(Array.from({ length: 16 }, (_, i) => i + 7));
  });
});

describe('ingresosPorHora con el rango extendido', () => {
  it('no descarta ingresos fuera de 7–22 si el eje los incluye', () => {
    const ats = [A_0640, A_2315, INGRESO];
    const horas = rangoHoras(ats);
    const conteos = ingresosPorHora(ats, horas);
    expect(horas[0]).toBe(6);
    expect(conteos.reduce((s, c) => s + c, 0)).toBe(ats.length);
    expect(conteos[horas.indexOf(6)]).toBe(1);
    expect(conteos[horas.indexOf(23)]).toBe(1);
  });
});

describe('rendimiento con muchos ingresos', () => {
  it('15000 instantes se cuentan en menos de 1500 ms y la suma coincide con los que caen en el rango', () => {
    // LCG con semilla fija para que el caso sea siempre el mismo.
    let semilla = 42;
    const rnd = () => {
      semilla = (semilla * 1664525 + 1013904223) % 4294967296;
      return semilla / 4294967296;
    };
    const BASE = Date.UTC(2026, 0, 1);
    const UN_ANIO_MS = 365 * 86_400_000;
    const ats = Array.from({ length: 15_000 }, () => BASE + Math.floor(rnd() * UN_ANIO_MS));

    const t0 = performance.now();
    const horas = rangoHoras(ats);
    const conteos = ingresosPorHora(ats, horas);
    const tiempo = performance.now() - t0;

    const enRango = ats.filter((at) => horas.includes(horaDe(at))).length;
    expect(conteos.reduce((s, c) => s + c, 0)).toBe(enRango);
    expect(enRango).toBe(ats.length);
    // La versión anterior hacía ~8x más llamadas a Intl: 1500 ms deja margen para un CI lento y sigue detectando la regresión.
    expect(tiempo).toBeLessThan(1500);
  });
});

describe('HORAS_DE_ATENCION', () => {
  it('es fija: de las 8 a las 23 h (16 horas), sin estirarse por un ingreso fuera de horario', () => {
    expect(HORAS_DE_ATENCION[0]).toBe(8);
    expect(HORAS_DE_ATENCION[HORAS_DE_ATENCION.length - 1]).toBe(23);
    expect(HORAS_DE_ATENCION).toHaveLength(16);
    expect(ingresosPorHora([A_0640, INGRESO], HORAS_DE_ATENCION).reduce((a, b) => a + b, 0)).toBe(1);
  });
});
