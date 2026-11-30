/**
 * Widgets del Inicio: qué hay, de qué tamaño, y las reglas para armar el panel (agregar, mover, achicar, validar).
 * Todo puro (sin React ni base de datos) para poder probarlo.
 */

/** Tamaños de acceso rápido (en columnas y filas de la grilla). El tamaño real es libre: cualquier ancho y alto. */
export type Tam = 'S' | 'M' | 'L' | 'W';
export const TAMANOS: Record<Tam, { w: number; h: number; label: string }> = {
  S: { w: 3, h: 1, label: 'Chico' },
  M: { w: 6, h: 1, label: 'Mediano' },
  L: { w: 6, h: 2, label: 'Grande' },
  W: { w: 12, h: 1, label: 'Ancho' },
};
export const COLUMNAS = 12;
export const MAX_ALTO = 6;
/** Cómo se muestra una medida: columnas × filas. */
export const dimDe = (w: number, h: number) => `${w}×${h}`;

/** Qué diseño interno usa un widget según el espacio que tiene (chico, mediano, grande o ancho). */
export function tamanoVisual(w: number, h: number): Tam {
  if (w >= 9 && h === 1) return 'W';
  if (w >= 5 && h >= 2) return 'L';
  if (w >= 5) return 'M';
  return h >= 2 ? 'M' : 'S';
}

export type Periodo = 'hoy' | 'semana' | 'mes';
export const PERIODOS: { id: Periodo; label: string }[] = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
];

export type TipoWidget =
  | 'ingresos'
  | 'adentro'
  | 'activos'
  | 'recaudacion'
  | 'pagosHoy'
  | 'vencidas'
  | 'porVencer'
  | 'paraCobrar'
  | 'ultimos'
  | 'alertas'
  | 'asistencia'
  | 'inactivos'
  | 'nuevos'
  | 'atajos'
  | 'acciones'
  | 'movimientos';

export type Atajo = 'pago' | 'nuevo' | 'manual' | 'puerta' | 'buscar' | 'cobros';
export const ATAJOS: Atajo[] = ['pago', 'nuevo', 'manual', 'puerta', 'buscar', 'cobros'];
export const ATAJOS_INICIALES: Atajo[] = ['pago', 'nuevo', 'manual', 'puerta'];

/** Un widget en la grilla de 12 columnas: x e y desde 0 (arriba a la izquierda), w de ancho y h de alto. */
export type Rect = { x: number; y: number; w: number; h: number };
export type Widget = Rect & { id: string; type: TipoWidget; period?: Periodo; btns?: Atajo[] };

export type Categoria = 'Accesos' | 'Pagos' | 'Alumnos' | 'Reportes' | 'Atajos';
export const CATEGORIAS: Categoria[] = ['Accesos', 'Pagos', 'Alumnos', 'Reportes', 'Atajos'];
export type Miniatura = 'kpi' | 'list' | 'chart' | 'btns';

export type InfoWidget = {
  nombre: string;
  desc: string;
  cat: Categoria;
  /** Tamaños de acceso rápido que ofrece el menú. */
  tamanos: Tam[];
  def: Tam;
  /** Lo mínimo que puede medir (columnas × filas). */
  min: { w: number; h: number };
  /** Se puede elegir Hoy / Semana / Mes. */
  periodos?: boolean;
  periodoDef?: Periodo;
  /** Texto de la miniatura en la galería. */
  muestra: string;
  mini: Miniatura;
  /** Muestra plata: se oculta con el ojo. */
  dinero?: boolean;
};

const TODOS: Tam[] = ['S', 'M', 'L', 'W'];

export const CATALOGO: Record<TipoWidget, InfoWidget> = {
  ingresos: {
    nombre: 'Ingresos',
    desc: 'Cuántas personas entraron, con su gráfico.',
    cat: 'Accesos',
    tamanos: TODOS,
    def: 'S',
    min: { w: 3, h: 1 },
    periodos: true,
    muestra: '87',
    mini: 'kpi',
  },
  adentro: {
    nombre: 'Personas en el gimnasio',
    desc: 'Quiénes están entrenando ahora.',
    cat: 'Accesos',
    tamanos: TODOS,
    def: 'S',
    min: { w: 3, h: 1 },
    muestra: '34',
    mini: 'kpi',
  },
  ultimos: {
    nombre: 'Últimos ingresos en vivo',
    desc: 'Quién entra y con qué estado.',
    cat: 'Accesos',
    tamanos: ['M', 'L', 'W'],
    def: 'L',
    min: { w: 5, h: 1 },
    muestra: '',
    mini: 'list',
  },
  asistencia: {
    nombre: 'Asistencia por hora',
    desc: 'Los horarios pico, y lo que falta del día.',
    cat: 'Reportes',
    tamanos: TODOS,
    def: 'W',
    min: { w: 3, h: 1 },
    periodos: true,
    muestra: '',
    mini: 'chart',
  },
  recaudacion: {
    nombre: 'Recaudación',
    desc: 'Lo cobrado, del día, la semana o el mes.',
    cat: 'Pagos',
    tamanos: TODOS,
    def: 'M',
    min: { w: 3, h: 1 },
    periodos: true,
    periodoDef: 'mes',
    muestra: '$2,3M',
    mini: 'kpi',
    dinero: true,
  },
  pagosHoy: {
    nombre: 'Últimos pagos',
    desc: 'Los cobros más recientes: quién pagó, qué plan y cuánto.',
    cat: 'Pagos',
    tamanos: TODOS,
    def: 'L',
    min: { w: 3, h: 1 },
    muestra: '$412K',
    mini: 'list',
    dinero: true,
  },
  vencidas: {
    nombre: 'Cuotas vencidas',
    desc: 'Alumnos con la cuota impaga y lo que falta cobrar.',
    cat: 'Pagos',
    tamanos: TODOS,
    def: 'S',
    min: { w: 3, h: 1 },
    muestra: '12',
    mini: 'kpi',
    dinero: true,
  },
  porVencer: {
    nombre: 'Cuotas por vencer',
    desc: 'Vencen en los próximos 7 días.',
    cat: 'Pagos',
    tamanos: TODOS,
    def: 'M',
    min: { w: 3, h: 1 },
    muestra: '27',
    mini: 'kpi',
  },
  paraCobrar: {
    nombre: 'Para cobrar',
    desc: 'Vencen hoy o vencieron ayer, con botón de cobrar.',
    cat: 'Pagos',
    tamanos: TODOS,
    def: 'L',
    min: { w: 3, h: 1 },
    muestra: '4',
    mini: 'kpi',
  },
  activos: {
    nombre: 'Alumnos activos',
    desc: 'Con la cuota vigente.',
    cat: 'Alumnos',
    tamanos: TODOS,
    def: 'S',
    min: { w: 3, h: 1 },
    muestra: '412',
    mini: 'kpi',
  },
  nuevos: {
    nombre: 'Alumnos nuevos',
    desc: 'Los últimos que se anotaron.',
    cat: 'Alumnos',
    tamanos: TODOS,
    def: 'L',
    min: { w: 3, h: 1 },
    muestra: '8',
    mini: 'kpi',
  },
  inactivos: {
    nombre: 'Alumnos inactivos',
    desc: 'Con cuota al día pero más de 14 días sin venir.',
    cat: 'Alumnos',
    tamanos: TODOS,
    def: 'S',
    min: { w: 3, h: 1 },
    muestra: '38',
    mini: 'kpi',
  },
  alertas: {
    nombre: 'Alertas',
    desc: 'Lo que necesita atención, con su cantidad.',
    cat: 'Alumnos',
    tamanos: ['S', 'M', 'L'],
    def: 'M',
    min: { w: 3, h: 1 },
    muestra: '',
    mini: 'list',
  },
  atajos: {
    nombre: 'Atajos rápidos',
    desc: 'Vos elegís qué botones muestra.',
    cat: 'Atajos',
    tamanos: TODOS,
    def: 'M',
    min: { w: 3, h: 1 },
    muestra: '',
    mini: 'btns',
  },
  acciones: {
    nombre: 'Acciones',
    desc: 'Registrar cobro, registrar gasto y nuevo alumno.',
    cat: 'Atajos',
    tamanos: TODOS,
    def: 'S',
    min: { w: 3, h: 1 },
    muestra: '',
    mini: 'btns',
  },
  movimientos: {
    nombre: 'Últimos movimientos',
    desc: 'Cobros, ventas y gastos de Caja, con filtros.',
    cat: 'Pagos',
    tamanos: ['M', 'L', 'W'],
    def: 'L',
    min: { w: 5, h: 1 },
    muestra: '',
    mini: 'list',
    dinero: true,
  },
};
export const TIPOS = Object.keys(CATALOGO) as TipoWidget[];

/** 39 y no 40: la base admite 40 elementos en la lista guardada y uno es la versión (ver `empaquetarDiseno`). */
export const MAX_WIDGETS = 39;

/** Copia sin referencias compartidas (el editor trabaja sobre una copia). */
export const copiar = (l: Widget[]): Widget[] => l.map((w) => ({ ...w, btns: w.btns ? [...w.btns] : undefined }));

let contador = 0;
/** Id nuevo para un widget que se agrega. */
export const nuevoId = () => `w${Date.now().toString(36)}${(contador++).toString(36)}`;

const choca = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const porPosicion = (a: Rect, b: Rect) => a.y - b.y || a.x - b.x;
const entre = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Ajusta una medida a lo permitido para ese tipo: mínimo del widget, máximo de la grilla, sin salirse por la derecha. */
export function acotar(tipo: TipoWidget, r: Rect): Rect {
  const { min } = CATALOGO[tipo];
  const w = entre(Math.round(r.w), min.w, COLUMNAS);
  const h = entre(Math.round(r.h), min.h, MAX_ALTO);
  return { w, h, x: entre(Math.round(r.x), 0, COLUMNAS - w), y: Math.max(0, Math.round(r.y)) };
}

/** El primer lugar libre (de arriba hacia abajo, de izquierda a derecha) donde entra un bloque de w × h. */
export function primerHueco(ocupados: Rect[], w: number, h: number): { x: number; y: number } {
  for (let y = 0; ; y++) {
    for (let x = 0; x + w <= COLUMNAS; x++) {
      const r = { x, y, w, h };
      if (!ocupados.some((o) => choca(r, o))) return { x, y };
    }
  }
}

/** La fila más alta donde el bloque entra sin pisar a nadie, manteniendo su columna. */
function subir(ocupados: Rect[], r: Rect): number {
  for (let y = 0; ; y++) if (!ocupados.some((o) => choca({ ...r, y }, o))) return y;
}

/** Junta todo hacia arriba: nadie queda flotando ni pisado. Mantiene las columnas. */
export function compactar(lista: Widget[]): Widget[] {
  const colocados: Widget[] = [];
  for (const w of [...lista].sort(porPosicion)) colocados.push({ ...w, y: subir(colocados, w) });
  return colocados;
}

/**
 * Pone el widget `id` en `rect` (acotado) y acomoda a los demás: los que quedan debajo se corren, los que
 * quedan libres suben a ocupar el hueco. Devuelve el diseño nuevo, sin huecos.
 */
export function colocar(lista: Widget[], id: string, rect: Rect): Widget[] {
  const w = lista.find((x) => x.id === id);
  if (!w) return lista;
  const movido: Widget = { ...w, ...acotar(w.type, rect) };
  const colocados: Widget[] = [movido];
  for (const o of lista.filter((x) => x.id !== id).sort(porPosicion)) colocados.push({ ...o, y: subir(colocados, o) });
  return compactar(colocados);
}

/** Cambia solo el tamaño (queda en su lugar si entra; si no, se corre a la izquierda). */
export const cambiarTamano = (lista: Widget[], id: string, tam: { w: number; h: number }) => {
  const w = lista.find((x) => x.id === id);
  return w ? colocar(lista, id, { x: w.x, y: w.y, ...tam }) : lista;
};

/** Mueve un casillero (para quien no puede arrastrar). */
export function moverCelda(lista: Widget[], id: string, dx: number, dy: number): Widget[] {
  const w = lista.find((x) => x.id === id);
  return w ? colocar(lista, id, { x: w.x + dx, y: w.y + dy, w: w.w, h: w.h }) : lista;
}

/**
 * Agrega un widget en `donde` (acotado); sin lugar indicado va al primer hueco libre.
 * Los demás se acomodan alrededor.
 */
export function agregar(lista: Widget[], w: Widget, donde?: { x: number; y: number }): Widget[] {
  const medida = acotar(w.type, { x: 0, y: 0, w: w.w, h: w.h });
  const pos = donde ?? primerHueco(lista, medida.w, medida.h);
  return colocar([...lista, { ...w, ...medida, x: 0, y: 1_000_000 }], w.id, { ...medida, ...pos });
}

export const quitar = (lista: Widget[], id: string) => compactar(lista.filter((x) => x.id !== id));
/** Cambia lo que no es de posición (período, botones). */
export const cambiar = (lista: Widget[], id: string, patch: Partial<Pick<Widget, 'period' | 'btns'>>) =>
  lista.map((x) => (x.id === id ? { ...x, ...patch } : x));
/** El diseño ordenado como se lee (de arriba a abajo, de izquierda a derecha): es el orden en pantallas angostas. */
export const enOrden = (lista: Widget[]): Widget[] => [...lista].sort(porPosicion);

/** Un widget nuevo, con el tamaño que le toca por defecto, todavía sin lugar en la grilla. */
export function nuevoWidget(type: TipoWidget, id = nuevoId()): Widget {
  const c = CATALOGO[type];
  const t = TAMANOS[c.def];
  return {
    id,
    type,
    x: 0,
    y: 0,
    w: t.w,
    h: t.h,
    ...(c.periodos ? { period: c.periodoDef ?? 'hoy' } : {}),
    ...(type === 'atajos' ? { btns: [...ATAJOS_INICIALES] } : {}),
  };
}

/** El Inicio que viene armado (el rediseño: grilla de ≥1600 px; las filas miden 160). */
export const DISENO_POR_DEFECTO: Widget[] = [
  { id: 'a1', type: 'acciones', x: 0, y: 0, w: 3, h: 1 },
  { id: 'a2', type: 'recaudacion', x: 3, y: 0, w: 4, h: 1, period: 'mes' },
  { id: 'a3', type: 'asistencia', x: 7, y: 0, w: 5, h: 1, period: 'hoy' },
  { id: 'a4', type: 'adentro', x: 0, y: 1, w: 3, h: 1 },
  { id: 'a5', type: 'ingresos', x: 3, y: 1, w: 3, h: 1, period: 'hoy' },
  { id: 'a6', type: 'activos', x: 6, y: 1, w: 3, h: 1 },
  { id: 'a7', type: 'vencidas', x: 9, y: 1, w: 3, h: 1 },
  { id: 'a8', type: 'movimientos', x: 0, y: 2, w: 6, h: 3 },
  { id: 'a9', type: 'ultimos', x: 6, y: 2, w: 6, h: 3 },
];

/**
 * Versión del diseño por defecto. Cada vez que cambia el Inicio de fábrica y se quiere que todos lo reciban,
 * se sube: lo guardado con una versión menor (o sin versión) se ignora y se usa el diseño por defecto.
 */
export const DISENO_VERSION = 2;

/**
 * Lo que se guarda (base y navegador). La columna `layout` de la base exige una lista de hasta 40 elementos, así que la
 * versión va en el primer elemento: `{ v: 2 }` (no es un widget, normalizar lo descarta) y los widgets detrás.
 */
export const empaquetarDiseno = (d: Widget[]): unknown[] => [{ v: DISENO_VERSION }, ...d.slice(0, MAX_WIDGETS)];

/** Lee lo guardado: null si no trae la versión actual (una lista de antes de las versiones, o una versión menor). */
export function leerDiseno(raw: unknown): Widget[] | null {
  if (!Array.isArray(raw)) return null;
  const marca = raw[0] as Record<string, unknown> | null | undefined;
  const v = marca && typeof marca === 'object' ? marca.v : undefined;
  return typeof v === 'number' && v >= DISENO_VERSION ? normalizar(raw.slice(1)) : null;
}

const esTam = (x: unknown): x is Tam => typeof x === 'string' && x in TAMANOS;
const esPeriodo = (x: unknown): x is Periodo => x === 'hoy' || x === 'semana' || x === 'mes';
const esTipo = (x: unknown): x is TipoWidget => typeof x === 'string' && x in CATALOGO;
const esAtajo = (x: unknown): x is Atajo => typeof x === 'string' && (ATAJOS as string[]).includes(x);
const esNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/**
 * Valida un diseño guardado (viene de la base o del navegador, así que no se confía en su forma).
 * Devuelve null si no es una lista. Descarta lo que no existe, corrige medidas y períodos inválidos, repite ids
 * y acomoda lo que se pisa. Los diseños viejos (con tamaño S/M/L/W y sin posición) se acomodan en orden.
 */
export function normalizar(raw: unknown): Widget[] | null {
  if (!Array.isArray(raw)) return null;
  const usados = new Set<string>();
  const conLugar: Widget[] = [];
  const sinLugar: Widget[] = [];
  for (const r of raw.slice(0, MAX_WIDGETS)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (!esTipo(o.type)) continue;
    const c = CATALOGO[o.type];
    let id = typeof o.id === 'string' && o.id.length > 0 && o.id.length <= 40 ? o.id : nuevoId();
    while (usados.has(id)) id = nuevoId();
    usados.add(id);
    const t = esTam(o.size) ? TAMANOS[o.size] : TAMANOS[c.def];
    const medida = acotar(o.type, {
      x: esNum(o.x) ? o.x : 0,
      y: esNum(o.y) ? o.y : 0,
      w: esNum(o.w) ? o.w : t.w,
      h: esNum(o.h) ? o.h : t.h,
    });
    const w: Widget = { id, type: o.type, ...medida };
    if (c.periodos) w.period = esPeriodo(o.period) ? o.period : (c.periodoDef ?? 'hoy');
    if (o.type === 'atajos') w.btns = Array.isArray(o.btns) ? [...new Set(o.btns.filter(esAtajo))] : [...ATAJOS_INICIALES];
    (esNum(o.x) && esNum(o.y) ? conLugar : sinLugar).push(w);
  }
  const out = compactar(conLugar);
  for (const w of sinLugar) out.push({ ...w, ...primerHueco(out, w.w, w.h) });
  return out;
}

/** Los dos diseños son el mismo (para saber si hay cambios sin guardar). */
export const iguales = (a: Widget[], b: Widget[]) => JSON.stringify(enOrden(a)) === JSON.stringify(enOrden(b));
