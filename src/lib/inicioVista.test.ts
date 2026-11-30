import { describe, expect, it } from 'vitest';
import { DISENO_POR_DEFECTO } from './widgets';
import {
  etiquetaIngreso,
  etiquetasEje,
  indicesVisibles,
  paraSinCaja,
  sinConexionDesde,
  textoActivos,
  textoAdentro,
  textoIngresos,
  textoPagos,
  textoPico,
  textoVencidas,
} from './inicioVista';

const HORAS = Array.from({ length: 16 }, (_, i) => 7 + i); // 7 a 22
const AHORA = 10; // 17 h

describe('eje de Asistencia', () => {
  it('desde 700 px rotula todas las horas y «Ahora»', () => {
    const e = etiquetasEje(HORAS, AHORA, 1000);
    expect(e.filter(Boolean)).toHaveLength(16);
    expect(e[0]).toBe('7 h');
    expect(e[AHORA]).toBe('Ahora');
    expect(e[AHORA + 1]).toBe('18 h');
  });

  it('de 500 a 699 px una de cada dos, sin las vecinas de «Ahora»', () => {
    const e = etiquetasEje(HORAS, AHORA, 600);
    expect(e[AHORA]).toBe('Ahora');
    expect(e[AHORA - 1]).toBeNull();
    expect(e[AHORA + 1]).toBeNull();
    expect(e[0]).toBe('7 h');
    expect(e[1]).toBeNull();
    expect(e[2]).toBe('9 h');
  });

  it('con menos de 500 px una de cada tres', () => {
    const e = etiquetasEje(HORAS, AHORA, 400);
    expect(e.filter(Boolean)).toEqual(['7 h', '10 h', '13 h', 'Ahora', '19 h', '22 h']);
  });

  it('en el celular: de las 14 h, con la primera, «Ahora», 19 h y la última', () => {
    const vis = indicesVisibles(HORAS, AHORA, true);
    expect(vis.map((i) => HORAS[i])).toEqual([14, 15, 16, 17, 18, 19, 20, 21, 22]);
    const horas = vis.map((i) => HORAS[i]);
    const e = etiquetasEje(horas, horas.indexOf(17), 300, true);
    expect(e.filter(Boolean)).toEqual(['14 h', 'Ahora', '19 h', '22 h']);
  });

  it('sin «Ahora» (fuera de horario) no hay etiqueta «Ahora»', () => {
    expect(etiquetasEje(HORAS, -1, 1000)).not.toContain('Ahora');
  });

  it('en el celular, si «Ahora» es anterior a las 14 h, arranca ahí', () => {
    expect(indicesVisibles(HORAS, 3, true).map((i) => HORAS[i])[0]).toBe(10);
  });
});

describe('textos de las cifras', () => {
  it('pagos del mes con el nombre del mes', () => {
    expect(textoPagos('32 pagos este mes', 'noviembre')).toBe('32 pagos en noviembre');
    expect(textoPagos('3 pagos', 'noviembre')).toBe('3 pagos');
  });
  it('en el gimnasio', () => {
    expect(textoAdentro(34, false)).toBe('entrenando ahora');
    expect(textoAdentro(0, false)).toBe('nadie entrenando ahora');
    expect(textoAdentro(0, true)).toBe('el gimnasio está cerrado');
  });
  it('ingresos de hoy', () => {
    expect(textoIngresos(87, 7, false)).toBe('personas entraron desde las 7 h');
    expect(textoIngresos(142, 7, true)).toBe('personas entraron hoy');
    expect(textoIngresos(0, undefined, false)).toBe('todavía no entró nadie hoy');
  });
  it('alumnos activos', () => {
    expect(textoActivos(120, 8)).toBe('con la cuota al día · +8 este mes');
    expect(textoActivos(120, 0)).toBe('con la cuota al día');
    expect(textoActivos(0, 0)).toBeNull();
  });
  it('cuotas vencidas', () => {
    expect(textoVencidas(93, '$5.115.000')).toBe('$5.115.000 sin cobrar');
    expect(textoVencidas(93, '$ •••••')).toBe('$ ••••• sin cobrar');
    expect(textoVencidas(0, '$0')).toBe('nadie debe cuotas');
  });
});

describe('Inicio de quien no ve Caja', () => {
  const DEFECTO = DISENO_POR_DEFECTO;
  it('saca los widgets de plata y rellena los huecos', () => {
    const l = paraSinCaja(DEFECTO);
    expect(l.map((w) => w.type)).not.toContain('recaudacion');
    expect(l.map((w) => w.type)).not.toContain('movimientos');
    const por = (t: string) => l.find((w) => w.type === t)!;
    expect(por('acciones')).toMatchObject({ x: 0, w: 3, y: 0 });
    expect(por('asistencia')).toMatchObject({ x: 3, w: 9, y: 0 });
    expect(por('ultimos')).toMatchObject({ x: 0, w: 12 });
    expect(por('ultimos').y).toBe(2);
  });
  it('no pisa a nadie', () => {
    const l = paraSinCaja(DEFECTO);
    for (const a of l) for (const b of l) if (a !== b) expect(a.y !== b.y || a.x + a.w <= b.x || b.x + b.w <= a.x).toBe(true);
  });
});

describe('conexión', () => {
  it('con todo en orden no avisa', () => {
    expect(sinConexionDesde(true, false, 1000)).toBeNull();
  });
  it('sin red, o con las consultas fallando online, avisa con la hora del último dato bueno', () => {
    expect(sinConexionDesde(false, false, 1000)).toBe(1000);
    expect(sinConexionDesde(true, true, 1000)).toBe(1000);
  });
});

describe('etiqueta de un ingreso', () => {
  it('traduce el resultado de la puerta', () => {
    expect(etiquetaIngreso('ok', 'OK')).toEqual({ texto: 'Al día', tono: 'ok' });
    expect(etiquetaIngreso('ok', 'Vence en 2 días')).toEqual({ texto: 'Vence en 2 días', tono: 'warn' });
    expect(etiquetaIngreso('no', 'Cuota vencida')).toEqual({ texto: 'Vencida · no entró', tono: 'no' });
    expect(etiquetaIngreso('unk', 'DNI no registrado')).toEqual({ texto: 'No registrado', tono: 'neutro' });
  });
  it('el pico', () => {
    expect(textoPico('hora pico')).toBe('Pico del día');
    expect(textoPico('pico esperado')).toBe('Pico esperado');
    expect(textoPico('día con más gente')).toBe('Día con más gente');
  });
});
