// La PC corre en Tokio; el gimnasio, en otra zona. Meses, días y horas tienen que salir de la zona del gimnasio.
const TZ_PREVIA = process.env.TZ;
process.env.TZ = 'Asia/Tokyo';

import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { setZonaGimnasio } from './dates';
import {
  armarCobros,
  diaYHoraDelCobro,
  limitesDelMes,
  repartirPagos,
  textoEmision,
  textoHorario,
  type CobroBD,
  type ItemBD,
  type PagoBD,
} from './informeCobros';
import { ZONA_DEFAULT } from './zonas';

afterEach(() => {
  setZonaGimnasio(ZONA_DEFAULT);
});

afterAll(() => {
  if (TZ_PREVIA === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_PREVIA;
});

const enRango = (t: number, m: { desde: Date; hasta: Date }) => t >= m.desde.getTime() && t < m.hasta.getTime();

describe('limitesDelMes', () => {
  it('Argentina (UTC−3): el mes va de las 00:00 del día 1 a las 00:00 del mes siguiente', () => {
    const m = limitesDelMes({ año: 2026, mes: 11 });
    expect(m.desde.getTime()).toBe(Date.UTC(2026, 10, 1, 3));
    expect(m.hasta.getTime()).toBe(Date.UTC(2026, 11, 1, 3));
    expect(m.dias).toBe(30);
  });

  it('diciembre cruza al año siguiente', () => {
    const m = limitesDelMes({ año: 2026, mes: 12 });
    expect(m.hasta.getTime()).toBe(Date.UTC(2027, 0, 1, 3));
    expect(m.dias).toBe(31);
  });

  it('febrero de año bisiesto tiene 29 días', () => {
    const m = limitesDelMes({ año: 2028, mes: 2 });
    expect(m.hasta.getTime()).toBe(Date.UTC(2028, 2, 1, 3));
    expect(m.dias).toBe(29);
  });

  it('Madrid: octubre arranca y termina con el horario que corresponde a cada extremo', () => {
    setZonaGimnasio('Europe/Madrid');
    const m = limitesDelMes({ año: 2026, mes: 10 });
    expect(m.desde.getTime()).toBe(Date.UTC(2026, 8, 30, 22)); // 1/10 00:00 (CEST, UTC+2)
    expect(m.hasta.getTime()).toBe(Date.UTC(2026, 9, 31, 23)); // 1/11 00:00 (CET, UTC+1)
  });

  it('Madrid: 23:30 del 31/10 cae en octubre y 00:30 del 1/11 cae en noviembre', () => {
    setZonaGimnasio('Europe/Madrid');
    const octubre = limitesDelMes({ año: 2026, mes: 10 });
    const noviembre = limitesDelMes({ año: 2026, mes: 11 });
    const fin = Date.UTC(2026, 9, 31, 22, 30); // 23:30 del 31/10 en Madrid
    const inicio = Date.UTC(2026, 9, 31, 23, 30); // 00:30 del 1/11 en Madrid
    expect(enRango(fin, octubre)).toBe(true);
    expect(enRango(fin, noviembre)).toBe(false);
    expect(enRango(inicio, octubre)).toBe(false);
    expect(enRango(inicio, noviembre)).toBe(true);
  });

  it('Argentina: 23:30 del 31/10 (02:30 UTC del 1/11) sigue en octubre', () => {
    const octubre = limitesDelMes({ año: 2026, mes: 10 });
    expect(enRango(Date.UTC(2026, 10, 1, 2, 30), octubre)).toBe(true);
  });
});

describe('diaYHoraDelCobro', () => {
  it('Argentina con la PC en Tokio: el cobro de las 19:05 es del 17 a las 19:05', () => {
    const r = diaYHoraDelCobro(Date.UTC(2026, 10, 17, 22, 5));
    expect(r.fecha).toBe(Date.UTC(2026, 10, 17));
    expect(r.hora).toBe((19 * 60 + 5) / 1440);
  });

  it('Madrid: 23:30 del 31/10 es del 31 y 00:30 del 1/11 es del 1/11', () => {
    setZonaGimnasio('Europe/Madrid');
    expect(diaYHoraDelCobro(Date.UTC(2026, 9, 31, 22, 30))).toEqual({ fecha: Date.UTC(2026, 9, 31), hora: (23 * 60 + 30) / 1440 });
    expect(diaYHoraDelCobro(Date.UTC(2026, 9, 31, 23, 30))).toEqual({ fecha: Date.UTC(2026, 10, 1), hora: 30 / 1440 });
  });
});

describe('armarCobros', () => {
  const alumnos = new Map([['111', 'Juan Pérez']]);
  const quien = new Map([['staff-1', 'Marta']]);
  const pago = (over: Partial<PagoBD>): PagoBD => ({
    id: 'p',
    dni: '111',
    monto: 1000,
    medio: 'efectivo',
    plan: 'mensual',
    fecha: '2026-10-31T22:30:00.000Z', // 23:30 del 31/10 en Madrid
    registrado_por: 'staff-1',
    grupo: null,
    ...over,
  });

  it('usa el día y la hora de la zona del gimnasio y arma la fila', () => {
    setZonaGimnasio('Europe/Madrid');
    const [c] = armarCobros([pago({})], alumnos, quien);
    expect(c).toMatchObject({
      n: 1,
      fecha: Date.UTC(2026, 9, 31),
      hora: (23 * 60 + 30) / 1440,
      dni: 111,
      alumno: 'Juan Pérez',
      por: 'Marta',
      total: 1000,
    });
    expect(c.medio2).toBeUndefined();
  });

  it('un cobro de las 00:30 del 1/11 en Madrid queda como del 1/11', () => {
    setZonaGimnasio('Europe/Madrid');
    const [c] = armarCobros([pago({ fecha: '2026-10-31T23:30:00.000Z' })], alumnos, quien);
    expect(c.fecha).toBe(Date.UTC(2026, 10, 1));
  });

  it('un pago mixto (dos filas con el mismo grupo) es un solo cobro, con el medio de mayor monto primero', () => {
    const filas = [
      pago({ id: 'a', monto: 500, medio: 'mercadopago', grupo: 'g1' }),
      pago({ id: 'b', monto: 3000, medio: 'efectivo', grupo: 'g1' }),
    ];
    const cobros = armarCobros(filas, alumnos, quien);
    expect(cobros).toHaveLength(1);
    expect(cobros[0]).toMatchObject({ medio: 'efectivo', importe: 3000, medio2: 'mercadopago', importe2: 500, total: 3500 });
  });

  it('alumno dado de baja y registrado por desconocido', () => {
    const [c] = armarCobros([pago({ dni: '999', registrado_por: null })], alumnos, quien);
    expect(c.alumno).toBe('(alumno dado de baja)');
    expect(c.por).toBe('—');
  });

  it('numera los cobros en orden', () => {
    const cobros = armarCobros([pago({ id: 'a' }), pago({ id: 'b', monto: 2000 })], alumnos, quien);
    expect(cobros.map((c) => c.n)).toEqual([1, 2]);
  });

  const cuota = (precio: number): ItemBD => ({ tipo: 'cuota', plan: 'mensual', descripcion: 'Mensual', cantidad: 1, precio });
  const agua = (cantidad = 1): ItemBD => ({ tipo: 'producto', plan: null, descripcion: 'Agua', cantidad, precio: 1500 });
  const delCobro = (id: string, monto: number, fecha: string, anulado = false) => ({ id, monto, fecha, anulado });
  const OCT = '2026-10-20T15:00:00.000Z';
  const NOV = '2026-11-10T15:00:00.000Z';

  it('cuota + producto pagados juntos: separa los importes y arma el concepto', () => {
    const cobro: CobroBD = { cobro_items: [agua(2), cuota(50000)], pagos: [delCobro('a', 53000, NOV)] };
    const [c] = armarCobros([pago({ id: 'a', monto: 53000, fecha: NOV, cobros: cobro })], alumnos, quien);
    expect(c).toMatchObject({ plan: 'mensual', cuotas: 50000, productos: 3000, total: 53000, concepto: 'Mensual + Agua ×2' });
  });

  it('pago parcial en dos meses: el pago anterior cuenta para el acumulado pero no aparece', () => {
    const cobro: CobroBD = { cobro_items: [cuota(50000), agua()], pagos: [delCobro('nov', 31500, NOV), delCobro('oct', 20000, OCT)] };
    const cobros = armarCobros([pago({ id: 'nov', monto: 31500, fecha: NOV, cobros: cobro })], alumnos, quien);
    expect(cobros).toHaveLength(1);
    expect(cobros[0]).toMatchObject({ cuotas: 30000, productos: 1500, total: 31500, concepto: 'Mensual + Agua' });
  });

  it('un pago que solo cubre productos no lleva plan y nombra solo los productos', () => {
    const cobro: CobroBD = { cobro_items: [cuota(50000), agua()], pagos: [delCobro('oct', 50000, OCT), delCobro('nov', 1500, NOV)] };
    const [c] = armarCobros([pago({ id: 'nov', monto: 1500, fecha: NOV, cobros: cobro })], alumnos, quien);
    expect(c).toMatchObject({ plan: null, cuotas: 0, productos: 1500, concepto: 'Agua' });
  });

  it('venta sin alumno: sin DNI, sin plan y todo a productos', () => {
    const cobro: CobroBD = { cobro_items: [agua(2)], pagos: [delCobro('a', 3000, NOV)] };
    const [c] = armarCobros([pago({ id: 'a', dni: null, plan: null, monto: 3000, fecha: NOV, cobros: cobro })], alumnos, quien);
    expect(c).toMatchObject({ dni: null, alumno: 'Venta sin alumno', plan: null, cuotas: 0, productos: 3000, concepto: 'Agua ×2' });
  });

  it('pago mixto: un renglón con sus dos medios y la suma del reparto', () => {
    const cobro: CobroBD = {
      cobro_items: [cuota(50000), agua()],
      pagos: [delCobro('a', 30000, NOV), delCobro('b', 21500, NOV)],
    };
    const filas = [
      pago({ id: 'a', monto: 30000, medio: 'efectivo', fecha: NOV, grupo: 'g1', cobros: cobro }),
      pago({ id: 'b', monto: 21500, medio: 'transferencia', fecha: NOV, grupo: 'g1', cobros: cobro }),
    ];
    const cobros = armarCobros(filas, alumnos, quien);
    expect(cobros).toHaveLength(1);
    expect(cobros[0]).toMatchObject({
      medio: 'efectivo',
      importe: 30000,
      medio2: 'transferencia',
      importe2: 21500,
      plan: 'mensual',
      cuotas: 50000,
      productos: 1500,
      total: 51500,
    });
  });

  it('pago sin cobro (de antes de la Caja): 100 % cuota de su plan', () => {
    const [c] = armarCobros([pago({ monto: 40000, plan: 'trimestral', cobros: null })], alumnos, quien);
    expect(c).toMatchObject({ plan: 'trimestral', cuotas: 40000, productos: 0, concepto: 'Trimestral' });
  });

  it('en todos los renglones, cuotas + productos = total, y la suma es lo cobrado', () => {
    const parcial: CobroBD = {
      cobro_items: [cuota(50000), agua()],
      pagos: [delCobro('p1', 20000, OCT), delCobro('p2', 10000, NOV), delCobro('p3', 21500, NOV.replace('15:00', '16:00'))],
    };
    const mixto: CobroBD = { cobro_items: [cuota(10000), agua(2)], pagos: [delCobro('m1', 8000, NOV), delCobro('m2', 5000, NOV)] };
    const venta: CobroBD = { cobro_items: [agua()], pagos: [delCobro('v', 1500, NOV)] };
    const filas = [
      pago({ id: 'p2', monto: 10000, fecha: NOV, cobros: parcial }),
      pago({ id: 'p3', monto: 21500, fecha: NOV.replace('15:00', '16:00'), cobros: parcial }),
      pago({ id: 'm1', monto: 8000, medio: 'efectivo', fecha: NOV, grupo: 'g', cobros: mixto }),
      pago({ id: 'm2', monto: 5000, medio: 'mercadopago', fecha: NOV, grupo: 'g', cobros: mixto }),
      pago({ id: 'v', dni: null, plan: null, monto: 1500, fecha: NOV, cobros: venta }),
      pago({ id: 'viejo', monto: 7000, plan: 'dia', fecha: NOV, cobros: null }),
    ];
    const cobros = armarCobros(filas, alumnos, quien);
    for (const c of cobros) expect(c.cuotas + c.productos).toBe(c.total);
    expect(cobros.reduce((s, c) => s + c.total, 0)).toBe(filas.reduce((s, p) => s + p.monto, 0));
  });
});

describe('repartirPagos', () => {
  const items: ItemBD[] = [
    { tipo: 'cuota', plan: 'mensual', descripcion: 'Mensual', cantidad: 1, precio: 50000 },
    { tipo: 'producto', plan: null, descripcion: 'Agua', cantidad: 1, precio: 1500 },
  ];
  const p = (id: string, monto: number, fecha: string, anulado = false) => ({ id, monto, fecha, anulado });

  it('Mensual $50.000 + Agua $1.500 con pagos de $20.000 y $31.500', () => {
    const r = repartirPagos(items, [p('b', 31500, '2026-11-02T10:00:00Z'), p('a', 20000, '2026-11-01T10:00:00Z')]);
    expect(r.get('a')).toEqual({ cuotas: 20000, productos: 0 });
    expect(r.get('b')).toEqual({ cuotas: 30000, productos: 1500 });
  });

  it('a igual fecha desempata por id', () => {
    const f = '2026-11-01T10:00:00Z';
    const r = repartirPagos(items, [p('b', 1500, f), p('a', 50000, f)]);
    expect(r.get('a')).toEqual({ cuotas: 50000, productos: 0 });
    expect(r.get('b')).toEqual({ cuotas: 0, productos: 1500 });
  });

  it('los pagos anulados no cuentan para el acumulado', () => {
    const r = repartirPagos(items, [p('x', 50000, '2026-11-01T10:00:00Z', true), p('a', 51500, '2026-11-02T10:00:00Z')]);
    expect(r.has('x')).toBe(false);
    expect(r.get('a')).toEqual({ cuotas: 50000, productos: 1500 });
  });

  it('sin productos, todo es cuota; solo productos, todo es producto', () => {
    expect(repartirPagos([items[0]], [p('a', 60000, '2026-11-01T10:00:00Z')]).get('a')).toEqual({ cuotas: 60000, productos: 0 });
    expect(repartirPagos([items[1]], [p('a', 1500, '2026-11-01T10:00:00Z')]).get('a')).toEqual({ cuotas: 0, productos: 1500 });
  });
});

describe('textoHorario', () => {
  it('nombra el país de la zona del gimnasio, sin UTC−3', () => {
    expect(textoHorario()).toBe('Fechas y horas en horario de Argentina.');
    expect(textoHorario('Europe/Madrid')).toBe('Fechas y horas en horario de España.');
    expect(textoHorario('Europe/Madrid')).not.toContain('UTC');
  });

  it('sigue a la zona vigente cuando se cambia', () => {
    setZonaGimnasio('America/Lima');
    expect(textoHorario()).toBe('Fechas y horas en horario de Perú.');
  });
});

describe('textoEmision', () => {
  it('usa la fecha y la hora de la zona del gimnasio', () => {
    setZonaGimnasio('Europe/Madrid');
    expect(textoEmision(Date.UTC(2026, 9, 31, 22, 30), 'Ana')).toBe(
      'Emitido el 31/10/2026 a las 23:30 por Ana · Importes en pesos argentinos (ARS)',
    );
  });

  it('Argentina: 00:30 del 1/11 en UTC es 21:30 del 31/10', () => {
    expect(textoEmision(Date.UTC(2026, 10, 1, 0, 30), 'Ana')).toBe(
      'Emitido el 31/10/2026 a las 21:30 por Ana · Importes en pesos argentinos (ARS)',
    );
  });
});
