import { describe, expect, it } from 'vitest';
import {
  ATAJOS_INICIALES,
  CATALOGO,
  COLUMNAS,
  DISENO_POR_DEFECTO,
  DISENO_VERSION,
  MAX_ALTO,
  MAX_WIDGETS,
  TAMANOS,
  TIPOS,
  acotar,
  agregar,
  cambiar,
  cambiarTamano,
  colocar,
  compactar,
  copiar,
  empaquetarDiseno,
  enOrden,
  iguales,
  leerDiseno,
  moverCelda,
  normalizar,
  nuevoWidget,
  primerHueco,
  quitar,
  tamanoVisual,
  type Rect,
  type Widget,
} from './widgets';

const w = (id: string, x: number, y: number, ancho = 3, alto = 1, type: Widget['type'] = 'activos'): Widget => ({
  id,
  type,
  x,
  y,
  w: ancho,
  h: alto,
});
const pos = (l: Widget[]) => Object.fromEntries(l.map((x) => [x.id, `${x.x},${x.y}`]));
const choca = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Ninguno pisa a otro, ninguno se sale de la grilla y nada queda flotando. */
function sano(l: Widget[]) {
  for (const a of l) {
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.x + a.w).toBeLessThanOrEqual(COLUMNAS);
    expect(a.h).toBeLessThanOrEqual(MAX_ALTO);
    for (const b of l) if (a !== b) expect(choca(a, b)).toBe(false);
    // Flotando: se podría subir una fila sin pisar a nadie.
    if (a.y > 0) expect(l.some((b) => b !== a && choca({ ...a, y: a.y - 1 }, b))).toBe(true);
  }
}

describe('catálogo y diseño por defecto', () => {
  it('el diseño por defecto es válido: se normaliza igual que está, sin pisarse', () => {
    expect(normalizar(DISENO_POR_DEFECTO)).toEqual(DISENO_POR_DEFECTO);
    sano(DISENO_POR_DEFECTO);
  });
  it('cada widget nuevo mide lo de su tamaño por defecto y respeta su mínimo', () => {
    for (const t of TIPOS) {
      const c = CATALOGO[t];
      const n = nuevoWidget(t);
      expect(c.tamanos).toContain(c.def);
      expect([n.w, n.h]).toEqual([TAMANOS[c.def].w, TAMANOS[c.def].h]);
      expect(n.w).toBeGreaterThanOrEqual(c.min.w);
      expect(n.h).toBeGreaterThanOrEqual(c.min.h);
      expect('period' in n).toBe(!!c.periodos);
    }
  });
  it('las dos primeras filas del diseño por defecto llenan las 12 columnas', () => {
    for (const fila of [0, 1]) {
      const enFila = DISENO_POR_DEFECTO.filter((x) => x.y === fila && x.h === 1);
      expect(enFila.reduce((s, x) => s + x.w, 0)).toBe(12);
    }
  });
  it('el diseño por defecto es el del rediseño (≥1600 px): acciones | recaudación | asistencia, cifras y listas', () => {
    const f = (x: Widget) => [x.type, x.x, x.y, x.w, x.h, x.period];
    expect(enOrden(DISENO_POR_DEFECTO).map(f)).toEqual([
      ['acciones', 0, 0, 3, 1, undefined],
      ['recaudacion', 3, 0, 4, 1, 'mes'],
      ['asistencia', 7, 0, 5, 1, 'hoy'],
      ['adentro', 0, 1, 3, 1, undefined],
      ['ingresos', 3, 1, 3, 1, 'hoy'],
      ['activos', 6, 1, 3, 1, undefined],
      ['vencidas', 9, 1, 3, 1, undefined],
      ['movimientos', 0, 2, 6, 3, undefined],
      ['ultimos', 6, 2, 6, 3, undefined],
    ]);
    // Lo que ya existía sigue en la galería, pero no viene armado.
    for (const t of ['paraCobrar', 'nuevos', 'pagosHoy', 'atajos'] as const) {
      expect(TIPOS).toContain(t);
      expect(DISENO_POR_DEFECTO.some((x) => x.type === t)).toBe(false);
    }
  });
  it('acciones y movimientos están en el catálogo con sus reglas', () => {
    expect(CATALOGO.acciones).toMatchObject({ cat: 'Atajos', min: { w: 3, h: 1 } });
    expect(CATALOGO.movimientos).toMatchObject({ cat: 'Pagos', dinero: true, def: 'L', min: { w: 5, h: 1 } });
    expect(nuevoWidget('movimientos')).toMatchObject({ w: 6, h: 2 });
    expect(acotar('movimientos', { x: 0, y: 0, w: 2, h: 1 }).w).toBe(5);
  });
  it('un atajo nuevo trae los botones iniciales', () => {
    expect(nuevoWidget('atajos').btns).toEqual(ATAJOS_INICIALES);
  });
  it('el diseño interno depende del espacio que tiene', () => {
    expect(tamanoVisual(3, 1)).toBe('S');
    expect(tamanoVisual(6, 1)).toBe('M');
    expect(tamanoVisual(12, 1)).toBe('W');
    expect(tamanoVisual(6, 2)).toBe('L');
    expect(tamanoVisual(12, 3)).toBe('L');
    expect(tamanoVisual(3, 2)).toBe('M');
  });
});

describe('normalizar (lo guardado no es de fiar)', () => {
  it('lo que no es una lista se rechaza', () => {
    expect(normalizar(null)).toBeNull();
    expect(normalizar({})).toBeNull();
    expect(normalizar('x')).toBeNull();
  });
  it('descarta tipos desconocidos y entradas rotas', () => {
    const r = normalizar([{ id: 'a', type: 'activos' }, { id: 'b', type: 'hackeo' }, null, 5, 'x', { id: 'c' }]);
    expect(r?.map((x) => x.type)).toEqual(['activos']);
  });
  it('un diseño viejo (tamaño S/M/L/W, sin posición) se acomoda en orden', () => {
    const r = normalizar([
      { id: 'a', type: 'activos', size: 'S' },
      { id: 'b', type: 'recaudacion', size: 'M' },
      { id: 'c', type: 'nuevos', size: 'L' },
    ]);
    expect(r?.map((x) => [x.id, x.x, x.y, x.w, x.h])).toEqual([
      ['a', 0, 0, 3, 1],
      ['b', 3, 0, 6, 1],
      ['c', 0, 1, 6, 2],
    ]);
  });
  it('corrige medidas imposibles: mínimo, máximo y salirse de la grilla', () => {
    const r = normalizar([
      { id: 'a', type: 'activos', x: 11, y: 0, w: 3, h: 1 },
      { id: 'b', type: 'ultimos', x: 0, y: 5, w: 1, h: 99 },
      { id: 'c', type: 'activos', x: -4, y: -2, w: 50, h: 0 },
    ]);
    for (const x of r ?? []) {
      expect(x.x).toBeGreaterThanOrEqual(0);
      expect(x.x + x.w).toBeLessThanOrEqual(COLUMNAS);
      expect(x.h).toBeLessThanOrEqual(MAX_ALTO);
      expect(x.w).toBeGreaterThanOrEqual(CATALOGO[x.type].min.w);
    }
    sano(r ?? []);
  });
  it('lo que se pisa se acomoda', () => {
    const r = normalizar([
      { id: 'a', type: 'activos', x: 0, y: 0, w: 6, h: 2 },
      { id: 'b', type: 'vencidas', x: 3, y: 1, w: 6, h: 1 },
    ]);
    sano(r ?? []);
    expect(r).toHaveLength(2);
  });
  it('el período solo existe donde se puede elegir y se corrige si es inválido', () => {
    const r = normalizar([
      { id: 'a', type: 'ingresos', period: 'año' },
      { id: 'b', type: 'activos', period: 'mes' },
      { id: 'c', type: 'recaudacion' },
    ]);
    expect(r?.[0].period).toBe('hoy');
    expect(r?.[1].period).toBeUndefined();
    expect(r?.[2].period).toBe('mes');
  });
  it('los botones de atajos: solo los válidos y sin repetir; sin lista, los iniciales', () => {
    const r = normalizar([
      { id: 'a', type: 'atajos', btns: ['pago', 'pago', 'nada', 'buscar'] },
      { id: 'b', type: 'atajos' },
    ]);
    expect(r?.[0].btns).toEqual(['pago', 'buscar']);
    expect(r?.[1].btns).toEqual(ATAJOS_INICIALES);
  });
  it('ids repetidos o ausentes se vuelven únicos', () => {
    const r = normalizar([{ id: 'x', type: 'activos' }, { id: 'x', type: 'nuevos' }, { type: 'vencidas' }]) ?? [];
    expect(new Set(r.map((x) => x.id)).size).toBe(3);
  });
  it('corta en el máximo de widgets', () => {
    const muchos = Array.from({ length: MAX_WIDGETS + 10 }, (_, i) => ({ id: 'i' + i, type: 'activos' }));
    expect(normalizar(muchos)).toHaveLength(MAX_WIDGETS);
  });
});

describe('normalizar con los tipos nuevos', () => {
  it('acepta acciones y movimientos y respeta su mínimo', () => {
    const r = normalizar([
      { id: 'a', type: 'acciones', x: 0, y: 0, w: 1, h: 1 },
      { id: 'b', type: 'movimientos', x: 3, y: 0, w: 2, h: 1 },
    ]);
    expect(r?.map((x) => [x.type, x.w])).toEqual([
      ['acciones', 3],
      ['movimientos', 5],
    ]);
    expect(r?.every((x) => x.period === undefined && x.btns === undefined)).toBe(true);
  });
});

describe('versión del diseño (reset de lo guardado)', () => {
  it('lo que se guarda lleva la versión primero y la lista cabe en las 40 posiciones de la base', () => {
    const g = empaquetarDiseno(DISENO_POR_DEFECTO);
    expect(g[0]).toEqual({ v: DISENO_VERSION });
    expect(g).toHaveLength(DISENO_POR_DEFECTO.length + 1);
    const lleno = empaquetarDiseno(Array.from({ length: 60 }, (_, i) => w('i' + i, 0, i)));
    expect(lleno.length).toBeLessThanOrEqual(40);
  });
  it('lo guardado con la versión actual se lee igual que se guardó', () => {
    expect(leerDiseno(JSON.parse(JSON.stringify(empaquetarDiseno(DISENO_POR_DEFECTO))))).toEqual(DISENO_POR_DEFECTO);
  });
  it('una lista sin versión (diseño de antes) se ignora', () => {
    expect(leerDiseno([{ id: 'a', type: 'activos', x: 0, y: 0, w: 3, h: 1 }])).toBeNull();
    expect(leerDiseno([])).toBeNull();
  });
  it('una versión menor se ignora y una mayor se acepta', () => {
    expect(leerDiseno([{ v: DISENO_VERSION - 1 }, { id: 'a', type: 'activos', x: 0, y: 0, w: 3, h: 1 }])).toBeNull();
    expect(leerDiseno([{ v: DISENO_VERSION + 1 }, { id: 'a', type: 'activos', x: 0, y: 0, w: 3, h: 1 }])).toHaveLength(1);
  });
  it('lo que no es una lista, o trae la marca rota, se ignora', () => {
    for (const raw of [null, undefined, 5, 'x', {}, { v: DISENO_VERSION, widgets: [] }, [null], [{ v: 'dos' }], [5]]) {
      expect(leerDiseno(raw)).toBeNull();
    }
  });
  it('la marca de versión no es un widget: un cliente viejo la descarta', () => {
    expect(normalizar(empaquetarDiseno(DISENO_POR_DEFECTO))).toHaveLength(DISENO_POR_DEFECTO.length);
  });
});

describe('acomodar la grilla', () => {
  it('acotar respeta mínimo, máximo y bordes', () => {
    expect(acotar('activos', { x: 20, y: -3, w: 3, h: 1 })).toEqual({ x: 9, y: 0, w: 3, h: 1 });
    expect(acotar('activos', { x: 0, y: 0, w: 99, h: 99 })).toEqual({ x: 0, y: 0, w: 12, h: MAX_ALTO });
    expect(acotar('activos', { x: 0, y: 0, w: 0, h: 0 })).toMatchObject({ w: 3, h: 1 });
    expect(acotar('ultimos', { x: 0, y: 0, w: 2, h: 1 }).w).toBe(5);
  });
  it('primerHueco recorre de arriba a abajo y de izquierda a derecha', () => {
    const l = [w('a', 0, 0, 6, 1)];
    expect(primerHueco(l, 6, 1)).toEqual({ x: 6, y: 0 });
    expect(primerHueco(l, 9, 1)).toEqual({ x: 0, y: 1 });
    expect(primerHueco([], 12, 2)).toEqual({ x: 0, y: 0 });
  });
  it('compactar sube a los que flotan y no toca las columnas', () => {
    const r = compactar([w('a', 0, 0), w('b', 3, 5), w('c', 0, 7)]);
    expect(pos(r)).toEqual({ a: '0,0', b: '3,0', c: '0,1' });
    sano(r);
  });
  it('mover a un lugar ocupado: el de abajo se corre y el resto se acomoda', () => {
    const l = [w('a', 0, 0), w('b', 3, 0), w('c', 0, 1)];
    const r = colocar(l, 'a', { x: 3, y: 0, w: 3, h: 1 });
    sano(r);
    expect(r.find((x) => x.id === 'a')).toMatchObject({ x: 3, y: 0 });
    expect(r).toHaveLength(3);
  });
  it('bajar un widget debajo de otro los intercambia', () => {
    const l = [w('a', 0, 0), w('b', 0, 1)];
    expect(pos(colocar(l, 'a', { x: 0, y: 1, w: 3, h: 1 }))).toEqual({ a: '0,1', b: '0,0' });
  });
  it('mover horizontalmente dentro de la fila', () => {
    const l = [w('a', 0, 0), w('b', 3, 0), w('c', 6, 0)];
    const r = colocar(l, 'a', { x: 9, y: 0, w: 3, h: 1 });
    sano(r);
    expect(r.find((x) => x.id === 'a')?.x).toBe(9);
  });
  it('agrandar el alto empuja a los de abajo; achicarlo los hace subir', () => {
    const l = [w('a', 0, 0), w('b', 0, 1), w('c', 3, 0)];
    const alto = cambiarTamano(l, 'a', { w: 3, h: 3 });
    expect(pos(alto)).toMatchObject({ a: '0,0', b: '0,3' });
    sano(alto);
    const bajo = cambiarTamano(alto, 'a', { w: 3, h: 1 });
    expect(pos(bajo)).toMatchObject({ a: '0,0', b: '0,1' });
  });
  it('agrandar el ancho corre a los vecinos hacia abajo', () => {
    const l = [w('a', 0, 0), w('b', 3, 0), w('c', 6, 0)];
    const r = cambiarTamano(l, 'a', { w: 9, h: 1 });
    sano(r);
    expect(r.find((x) => x.id === 'a')?.w).toBe(9);
    expect(r.filter((x) => x.y === 0).reduce((s, x) => s + x.w, 0)).toBeLessThanOrEqual(12);
  });
  it('si al agrandar se sale por la derecha, se corre a la izquierda', () => {
    const r = cambiarTamano([w('a', 9, 0)], 'a', { w: 6, h: 1 });
    expect(r[0]).toMatchObject({ x: 6, w: 6 });
  });
  it('no baja del mínimo ni sube del máximo', () => {
    const r = cambiarTamano([w('a', 0, 0, 6, 2, 'ultimos')], 'a', { w: 1, h: 0 });
    expect([r[0].w, r[0].h]).toEqual([5, 1]);
    expect(cambiarTamano([w('a', 0, 0)], 'a', { w: 40, h: 40 })[0]).toMatchObject({ w: 12, h: MAX_ALTO });
  });
  it('mover de a un casillero, sin salirse', () => {
    const l = [w('a', 0, 0), w('b', 6, 0)];
    expect(moverCelda(l, 'a', 1, 0).find((x) => x.id === 'a')?.x).toBe(1);
    expect(moverCelda(l, 'a', -1, 0).find((x) => x.id === 'a')?.x).toBe(0);
    expect(moverCelda(l, 'zzz', 1, 0)).toBe(l);
  });
  it('agregar: al primer hueco o donde se pide, acomodando a los demás', () => {
    const l = [w('a', 0, 0, 6, 1), w('b', 6, 0, 6, 1)];
    expect(pos(agregar(l, w('n', 0, 0, 3, 1)))).toMatchObject({ n: '0,1' });
    const r = agregar(l, w('n', 0, 0, 6, 1), { x: 0, y: 0 });
    sano(r);
    expect(r.find((x) => x.id === 'n')).toMatchObject({ x: 0, y: 0 });
    expect(r).toHaveLength(3);
  });
  it('quitar hace subir a los de abajo', () => {
    const r = quitar([w('a', 0, 0), w('b', 0, 1), w('c', 0, 2)], 'a');
    expect(pos(r)).toEqual({ b: '0,0', c: '0,1' });
  });
  it('con muchos widgets y movimientos al azar, la grilla siempre queda sana', () => {
    let semilla = 5;
    const azar = (n: number) => ((semilla = (semilla * 9301 + 49297) % 233280), Math.floor((semilla / 233280) * n));
    let l: Widget[] = copiar(DISENO_POR_DEFECTO);
    for (let i = 0; i < 300; i++) {
      const o = l[azar(l.length)];
      l =
        azar(2) === 0
          ? colocar(l, o.id, { x: azar(12), y: azar(8), w: o.w, h: o.h })
          : cambiarTamano(l, o.id, { w: 1 + azar(12), h: 1 + azar(6) });
      sano(l);
      expect(l).toHaveLength(DISENO_POR_DEFECTO.length);
    }
  });
});

describe('otras reglas', () => {
  it('cambiar no toca la posición ni la lista original', () => {
    const base = [{ ...w('a', 0, 0, 3, 1, 'ingresos'), period: 'hoy' as const }];
    const c = cambiar(base, 'a', { period: 'mes' });
    expect(c[0]).toMatchObject({ period: 'mes', x: 0, y: 0 });
    expect(base[0].period).toBe('hoy');
  });
  it('copiar separa también la lista de botones', () => {
    const o: Widget[] = [{ ...w('a', 0, 0, 6, 1, 'atajos'), btns: ['pago'] }];
    const c = copiar(o);
    c[0].btns?.push('nuevo');
    expect(o[0].btns).toEqual(['pago']);
  });
  it('detecta cambios sin guardar, sin importar el orden de la lista', () => {
    const base = [w('a', 0, 0), w('b', 3, 0)];
    expect(iguales(base, copiar(base))).toBe(true);
    expect(iguales(base, [base[1], base[0]])).toBe(true);
    expect(iguales(base, moverCelda(base, 'a', 1, 0))).toBe(false);
  });
  it('enOrden lee de arriba a abajo y de izquierda a derecha', () => {
    expect(enOrden([w('c', 0, 1), w('b', 3, 0), w('a', 0, 0)]).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
