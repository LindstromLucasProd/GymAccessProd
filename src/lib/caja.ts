// Caja: cuentas puras (sin base ni React) para la sección Caja y el modal de cobro. Todo en pesos enteros.
// Definiciones (iguales a las de la base, supabase/schema.sql «Caja y Productos»):
//   · Generado = total de los cobros del período (se hayan pagado o no).
//   · Cobrado  = toda la plata que entró en el período (incluye pagos de deudas de cobros anteriores).
//   · Deuda    = lo que quedó sin pagar de un cobro. Una cuota vencida NO es deuda.
import type { MethodId, PlanId } from '../data/types';
import { addDays, dayKey, diaSemana, diffDays, fmtShort, keyToDate } from './dates';

// ─── Tipos ──────────────────────────────────────────────────────────────────
export type CobroItem = {
  tipo: 'cuota' | 'producto';
  plan: PlanId | null;
  productoId: string | null;
  descripcion: string;
  cantidad: number;
  precioLista: number;
  /** Precio unitario cobrado. */
  precio: number;
  motivo: string | null;
};
export type PagoDeCobro = { id: string; amount: number; method: MethodId; at: number; anulado: boolean; group?: string };
export type Cobro = {
  id: string;
  dni: string | null;
  at: number;
  total: number;
  por: string | null;
  anulado: { at: number; motivo: string; por: string | null } | null;
  items: CobroItem[];
  pagos: PagoDeCobro[];
  comprobante?: string;
};
/** Un pago del período. `cobroAt`: cuándo se hizo el cobro que paga (null = pago de antes de la Caja, sin cobro). */
export type PagoCaja = {
  id: string;
  cobroId: string | null;
  dni: string | null;
  amount: number;
  method: MethodId;
  plan: PlanId | null;
  at: number;
  group?: string;
  anulado: boolean;
  cobroAt: number | null;
  por: string | null;
};
/** Un gasto o retiro anulado no se borra: queda tachado con su motivo y deja de contar. */
export type Anulacion = { at: number; motivo: string; por: string | null };
export type Gasto = {
  id: string;
  fecha: string;
  descripcion: string;
  categoria: string;
  method: MethodId;
  monto: number;
  por: string | null;
  creado: number;
  anulado: Anulacion | null;
  comprobante?: string;
};
export type Retiro = {
  id: string;
  at: number;
  monto: number;
  motivo: string;
  quien: string;
  por: string | null;
  anulado: Anulacion | null;
};
export type Deuda = { cobroId: string; dni: string; at: number; concepto: string; total: number; pagado: number; saldo: number };

export const CATEGORIAS = ['Alquiler', 'Sueldos', 'Servicios', 'Mantenimiento', 'Compra de productos', 'Otros'] as const;
export const MOTIVOS_PRECIO = ['Descuento efectivo', 'Promo', 'Familiar', 'Otro'] as const;
/** Descuento máximo de un entrenador sobre el precio del plan (la base lo hace cumplir). */
export const DESCUENTO_MAX_ENTRENADOR = 30;

// ─── Período ────────────────────────────────────────────────────────────────
export type TipoPeriodo = 'hoy' | 'semana' | 'mes' | 'año' | 'personalizado';
/** `desde` y `hasta` inclusive ('YYYY-MM-DD', días del gimnasio). */
export type Periodo = { tipo: TipoPeriodo; desde: string; hasta: string };

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const mayus = (s: string) => s[0].toUpperCase() + s.slice(1);
const ultimoDelMes = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const clave = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const nombreMesLargo = (m: number) => MESES[m - 1];

/** Período de tipo `tipo` que contiene el día `ancla` (la semana arranca el lunes). */
export function periodoDe(tipo: Exclude<TipoPeriodo, 'personalizado'>, ancla: string): Periodo {
  const y = Number(ancla.slice(0, 4));
  const m = Number(ancla.slice(5, 7));
  if (tipo === 'hoy') return { tipo, desde: ancla, hasta: ancla };
  if (tipo === 'semana') {
    const lunes = addDays(ancla, -((diaSemana(ancla) + 6) % 7));
    return { tipo, desde: lunes, hasta: addDays(lunes, 6) };
  }
  if (tipo === 'mes') return { tipo, desde: clave(y, m, 1), hasta: clave(y, m, ultimoDelMes(y, m)) };
  return { tipo, desde: clave(y, 1, 1), hasta: clave(y, 12, 31) };
}

/** Período personalizado (si vienen al revés, se dan vuelta). */
export function periodoPersonalizado(a: string, b: string): Periodo {
  return a <= b ? { tipo: 'personalizado', desde: a, hasta: b } : { tipo: 'personalizado', desde: b, hasta: a };
}

/** El período anterior (n = −1) o siguiente (n = 1). El personalizado se corre su propio largo. */
export function moverPeriodo(p: Periodo, n: number): Periodo {
  if (p.tipo === 'personalizado') {
    const largo = diffDays(p.hasta, p.desde) + 1;
    return { ...p, desde: addDays(p.desde, n * largo), hasta: addDays(p.hasta, n * largo) };
  }
  if (p.tipo === 'hoy') return periodoDe('hoy', addDays(p.desde, n));
  if (p.tipo === 'semana') return periodoDe('semana', addDays(p.desde, 7 * n));
  const y = Number(p.desde.slice(0, 4));
  const m = Number(p.desde.slice(5, 7));
  if (p.tipo === 'mes') {
    const i = y * 12 + (m - 1) + n;
    return periodoDe('mes', clave(Math.floor(i / 12), (i % 12) + 1, 1));
  }
  return periodoDe('año', clave(y + n, 1, 1));
}

/** El período ya terminó o es el actual: no se puede ir al futuro. */
export const puedeAvanzar = (p: Periodo, today: string) => p.hasta < today;

/** «Hoy», «Viernes 20/11», «16/11 – 22/11», «Noviembre 2026», «2026». */
export function etiquetaPeriodo(p: Periodo, today: string): string {
  const y = p.desde.slice(0, 4);
  if (p.tipo === 'hoy') {
    if (p.desde === today) return 'Hoy';
    if (p.desde === addDays(today, -1)) return 'Ayer';
    return `${mayus(DIAS[diaSemana(p.desde)])} ${fmtCorta(p.desde)}`;
  }
  if (p.tipo === 'mes') return `${mayus(MESES[Number(p.desde.slice(5, 7)) - 1])} ${y}`;
  if (p.tipo === 'año') return y;
  return `${fmtCorta(p.desde)} – ${fmtCorta(p.hasta)}`;
}

/** 'd/m' sin ceros adelante: «5/1», «21/11». */
export const fmtCorta = (key: string) => {
  const d = keyToDate(key);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
};

/** Días del período (máximo 400 para no colgar la pantalla con un rango enorme). */
export function diasDe(p: Periodo): string[] {
  const n = Math.min(400, diffDays(p.hasta, p.desde) + 1);
  return Array.from({ length: n }, (_, i) => addDays(p.desde, i));
}

// ─── Resumen del período ────────────────────────────────────────────────────
export type PorMedio = { method: MethodId; amount: number; count: number };
export type Resumen = {
  generado: number;
  cobrado: number;
  /** Parte de lo cobrado que paga deudas de cobros de antes del período. */
  deudasAnteriores: number;
  gastos: number;
  resultado: number;
  medios: PorMedio[];
  pagos: number;
};

const MEDIOS: MethodId[] = ['efectivo', 'transferencia', 'mercadopago'];

/**
 * `cobros`: los hechos en el período. `pagos`: los que entraron en el período. `desdeMs`: inicio del período.
 * Los pagos sin cobro (los de antes de la Caja) cuentan como generados y cobrados a la vez.
 */
export function resumenPeriodo(cobros: Cobro[], pagos: PagoCaja[], gastos: Gasto[], desdeMs: number): Resumen {
  const vivos = pagos.filter((p) => !p.anulado);
  const generado =
    cobros.filter((c) => !c.anulado).reduce((s, c) => s + c.total, 0) + vivos.filter((p) => !p.cobroId).reduce((s, p) => s + p.amount, 0);
  const cobrado = vivos.reduce((s, p) => s + p.amount, 0);
  const deudasAnteriores = vivos.filter((p) => p.cobroAt !== null && p.cobroAt < desdeMs).reduce((s, p) => s + p.amount, 0);
  const totalGastos = gastos.filter((g) => !g.anulado).reduce((s, g) => s + g.monto, 0);
  const medios = MEDIOS.map((method) => {
    const ps = vivos.filter((p) => p.method === method);
    return { method, amount: ps.reduce((s, p) => s + p.amount, 0), count: ps.length };
  });
  return { generado, cobrado, deudasAnteriores, gastos: totalGastos, resultado: cobrado - totalGastos, medios, pagos: vivos.length };
}

export type Barra = { clave: string; etiqueta: string; cobrado: number; gastos: number; resultado: number; futuro: boolean };
/** Barras de evolución: por día hasta 62 días; si el período es más largo, por mes. */
export function evolucion(p: Periodo, pagos: PagoCaja[], gastos: Gasto[], today: string): Barra[] {
  const dias = diasDe(p);
  const porMes = dias.length > 62;
  const k = (dia: string) => (porMes ? dia.slice(0, 7) : dia);
  const barras = new Map<string, Barra>();
  for (const d of dias) {
    const c = k(d);
    if (!barras.has(c)) {
      const etiqueta = porMes ? mayus(MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)) : String(Number(d.slice(8, 10)));
      barras.set(c, { clave: c, etiqueta, cobrado: 0, gastos: 0, resultado: 0, futuro: (porMes ? `${c}-01` : c) > today });
    }
  }
  for (const x of pagos) {
    if (x.anulado) continue;
    const b = barras.get(k(dayKey(x.at)));
    if (b) b.cobrado += x.amount;
  }
  for (const g of gastos) {
    if (g.anulado) continue;
    const b = barras.get(k(g.fecha));
    if (b) b.gastos += g.monto;
  }
  return [...barras.values()].map((b) => ({ ...b, resultado: b.cobrado - b.gastos }));
}

// ─── Cobros: filas de la lista ──────────────────────────────────────────────
export type EstadoCobro = 'pagado' | 'parcial' | 'sin_pago' | 'anulado';
export type FilaCobro = {
  id: string;
  at: number;
  dni: string | null;
  concepto: string;
  medios: MethodId[];
  por: string | null;
  total: number;
  pagado: number;
  /** Lo que entró en el período por este cobro: es lo que suma a «Cobrado». */
  pagadoPeriodo: number;
  /** `pagadoPeriodo` repartido por medio de pago. */
  porMedio: Partial<Record<MethodId, number>>;
  /** Último pago del período (sin pagos, la fecha del cobro): ordena la lista. */
  ultimoAt: number;
  /** Cobro de antes del período que aparece porque recibió un pago en el período. */
  deudaAnterior: boolean;
  debe: number;
  estado: EstadoCobro;
  esProducto: boolean;
  esMembresia: boolean;
  /** null = pago de antes de la Caja (sin cobro): no se puede anular desde acá. */
  cobro: Cobro | null;
};

/** «Mensual», «Agua ×2», «Mensual + Proteína». */
export const conceptoDe = (items: Pick<CobroItem, 'tipo' | 'descripcion' | 'cantidad'>[]) =>
  [...items]
    .sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === 'cuota' ? -1 : 1))
    .map((i) => (i.cantidad > 1 ? `${i.descripcion} ×${i.cantidad}` : i.descripcion))
    .join(' + ');

/**
 * `cobros`: los hechos en el período. `pagos`: los que entraron en el período.
 * `anteriores`: cobros de antes del período con algún pago en él. Sin filtros, la suma de `pagadoPeriodo` da «Cobrado».
 */
export function filasDeCobros(
  cobros: Cobro[],
  pagos: PagoCaja[],
  planNombre: (p: PlanId) => string,
  anteriores: Cobro[] = [],
): FilaCobro[] {
  const delPeriodo = new Map<string, PagoCaja[]>();
  for (const p of pagos) if (p.cobroId) delPeriodo.set(p.cobroId, [...(delPeriodo.get(p.cobroId) ?? []), p]);

  const filaDe = (c: Cobro, deudaAnterior: boolean): FilaCobro => {
    const vivos = c.pagos.filter((p) => !p.anulado);
    const pagado = c.anulado ? c.pagos.reduce((s, p) => s + p.amount, 0) : vivos.reduce((s, p) => s + p.amount, 0);
    const debe = c.anulado ? 0 : Math.max(0, c.total - pagado);
    // En un cobro anulado sus pagos también lo están: se muestran tachados con su monto.
    const entraron = (delPeriodo.get(c.id) ?? []).filter((p) => c.anulado || !p.anulado);
    const medios = [...new Set((entraron.length ? entraron : c.pagos).map((p) => p.method))];
    const porMedio: FilaCobro['porMedio'] = {};
    for (const p of entraron) porMedio[p.method] = (porMedio[p.method] ?? 0) + p.amount;
    return {
      id: c.id,
      at: c.at,
      dni: c.dni,
      concepto: conceptoDe(c.items),
      medios,
      por: c.por,
      total: c.total,
      pagado,
      pagadoPeriodo: entraron.reduce((s, p) => s + p.amount, 0),
      porMedio,
      ultimoAt: entraron.length ? Math.max(...entraron.map((p) => p.at)) : c.at,
      deudaAnterior,
      debe,
      estado: c.anulado ? 'anulado' : debe === 0 ? 'pagado' : pagado === 0 ? 'sin_pago' : 'parcial',
      esProducto: c.items.some((i) => i.tipo === 'producto'),
      esMembresia: c.items.some((i) => i.tipo === 'cuota'),
      cobro: c,
    };
  };
  const filas: FilaCobro[] = [...cobros.map((c) => filaDe(c, false)), ...anteriores.map((c) => filaDe(c, true))];
  // Pagos de antes de la Caja: un pago mixto (mismo grupo) es una fila.
  const grupos = new Map<string, FilaCobro>();
  for (const p of pagos) {
    if (p.cobroId) continue;
    const g = p.group ? grupos.get(p.group) : undefined;
    if (g) {
      g.total += p.amount;
      g.pagado += p.amount;
      g.pagadoPeriodo += p.amount;
      g.porMedio[p.method] = (g.porMedio[p.method] ?? 0) + p.amount;
      g.ultimoAt = Math.max(g.ultimoAt, p.at);
      if (!g.medios.includes(p.method)) g.medios.push(p.method);
      continue;
    }
    const f: FilaCobro = {
      id: p.group ?? p.id,
      at: p.at,
      dni: p.dni,
      concepto: p.plan ? planNombre(p.plan) : 'Cobro',
      medios: [p.method],
      por: p.por,
      total: p.amount,
      pagado: p.amount,
      pagadoPeriodo: p.amount,
      porMedio: { [p.method]: p.amount },
      ultimoAt: p.at,
      deudaAnterior: false,
      debe: 0,
      estado: p.anulado ? 'anulado' : 'pagado',
      esProducto: false,
      esMembresia: Boolean(p.plan),
      cobro: null,
    };
    if (p.group) grupos.set(p.group, f);
    filas.push(f);
  }
  return filas.sort((a, b) => b.ultimoAt - a.ultimoAt);
}

/** Monto de una fila: lo pagado en el período o, con filtro de medio, solo la parte pagada con ese medio. */
export const montoDeFila = (f: Pick<FilaCobro, 'pagadoPeriodo' | 'porMedio'>, medio: MethodId | null) =>
  medio ? (f.porMedio[medio] ?? 0) : f.pagadoPeriodo;

// ─── Modal de cobro ─────────────────────────────────────────────────────────
/** Texto del botón principal según lo cargado. */
export function textoCobrar(total: number, paga: number, fmt: (n: number) => string): string {
  if (total <= 0) return 'Cobrar';
  if (paga <= 0) return `Dejar todo pendiente · ${fmt(total)}`;
  if (paga < total) return `Cobrar ${fmt(paga)} · queda debiendo ${fmt(total - paga)}`;
  return `Cobrar ${fmt(paga)}`;
}

/** Descuento en % (redondeado) de `precio` sobre `lista`; 0 si no hay descuento. */
export const descuentoPct = (lista: number, precio: number) =>
  lista > 0 && precio < lista ? Math.round(((lista - precio) / lista) * 100) : 0;

export type EstadoModal = {
  sinAlumno: boolean;
  hayAlumno: boolean;
  cuota: { precio: number; lista: number; motivo: string | null } | null;
  productos: { cantidad: number; stock: number; nombre: string }[];
  deudas: number;
  total: number;
  paga: number;
  medios: MethodId[];
  /** Lo que se paga con el 2.º medio (solo si hay dos). */
  monto2: number;
  esEntrenador: boolean;
};

/** Primer problema del cobro para mostrar en la caja roja, o null si se puede cobrar. */
export function validarCobro(e: EstadoModal): string | null {
  if (!e.sinAlumno && !e.hayAlumno) return 'Buscá el alumno o elegí «Venta sin alumno».';
  if (e.sinAlumno && e.cuota) return 'Una venta sin alumno es solo de productos.';
  if (e.total <= 0) return 'No hay nada para cobrar: agregá la cuota o un producto.';
  if (e.cuota) {
    if (e.cuota.precio <= 0) return 'El precio de la cuota tiene que ser mayor a cero.';
    if (e.cuota.precio !== e.cuota.lista && !e.cuota.motivo) return 'Elegí el motivo del cambio de precio.';
    if (e.esEntrenador && descuentoPct(e.cuota.lista, e.cuota.precio) > DESCUENTO_MAX_ENTRENADOR)
      return `Como entrenador podés hacer hasta ${DESCUENTO_MAX_ENTRENADOR} % de descuento. Para más, pedíselo a un administrador.`;
  }
  for (const p of e.productos) if (p.cantidad > p.stock) return `No hay stock suficiente de ${p.nombre} (quedan ${p.stock}).`;
  if (e.paga < 0) return 'Lo que paga no puede ser negativo.';
  if (e.paga > e.total) return 'Paga más de lo que hay que cobrar.';
  if (e.sinAlumno && e.paga !== e.total) return 'Una venta sin alumno se cobra completa.';
  if (e.paga > 0 && !e.medios.length) return 'Elegí el medio de pago.';
  if (e.paga > 0 && e.medios.length === 2 && (e.monto2 <= 0 || e.monto2 >= e.paga))
    return 'Con dos medios, cada uno tiene que ser mayor a cero y entre los dos sumar lo que paga.';
  if (e.cuota === null && e.productos.length === 0 && e.deudas > 0 && e.paga === 0) return 'Para cobrar una deuda, cargá cuánto paga.';
  return null;
}

/** Partes del pago para la base: un medio, o dos (el primero paga el resto). */
export function partesDelPago(paga: number, medios: MethodId[], monto2: number): { medio: MethodId; monto: number }[] {
  if (paga <= 0 || !medios.length) return [];
  if (medios.length === 1) return [{ medio: medios[0], monto: paga }];
  return [
    { medio: medios[0], monto: paga - monto2 },
    { medio: medios[1], monto: monto2 },
  ];
}

/** «Al día», «Vence en 3 días», «Vencido hace 5 días» (estado de la cuota de memberStatus). */
export function estadoCuota(s: { kind: 'ok' | 'soon' | 'over'; days: number }): string {
  if (s.kind === 'over') return s.days === 1 ? 'Vencido hace 1 día' : `Vencido hace ${s.days} días`;
  if (s.kind === 'soon') return s.days === 0 ? 'Vence hoy' : s.days === 1 ? 'Vence mañana' : `Vence en ${s.days} días`;
  return 'Al día';
}

// ─── Caja del día ───────────────────────────────────────────────────────────
export type CajaDia = {
  dia: string;
  fondo: number;
  abiertaEn: number | null;
  abiertaPor: string | null;
  cerradaEn: number | null;
  cerradaPor: string | null;
  contado: number | null;
  observacion: string | null;
  esperadoAlCerrar: number | null;
  efCobros: number;
  nEfCobros: number;
  efGastos: number;
  nEfGastos: number;
  retiros: number;
  nRetiros: number;
  transferencias: number;
  nTransferencias: number;
  mercadopago: number;
  nMercadopago: number;
  esperado: number;
};

export type Diferencia = { tipo: 'cuadra' | 'falta' | 'sobra'; monto: number };
export function diferencia(esperado: number, contado: number): Diferencia {
  const d = contado - esperado;
  return d === 0 ? { tipo: 'cuadra', monto: 0 } : d < 0 ? { tipo: 'falta', monto: -d } : { tipo: 'sobra', monto: d };
}

/** «hoy», «hace 12 días». */
export const antiguedad = (ms: number, today: string) => {
  const n = diffDays(today, dayKey(ms));
  return n <= 0 ? 'Hoy' : n === 1 ? 'Ayer' : `hace ${n} días`;
};

/** «de hoy», «de ayer», «del 19/11» (para frases: «la caja de ayer»). */
export const delDia = (key: string, today: string) =>
  key === today ? 'de hoy' : key === addDays(today, -1) ? 'de ayer' : `del ${fmtCorta(key)}`;
/** «hoy», «ayer», «el 19/11» (para frases: «cobrado el 19/11»). */
export const elDia = (key: string, today: string) => (key === today ? 'hoy' : key === addDays(today, -1) ? 'ayer' : `el ${fmtCorta(key)}`);
/** «1 cierre», «3 cierres». */
export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** 'dd/mm' para listas (reusa el formato del resto del panel). */
export const fmtDia = (key: string, today: string) => (key === today ? 'Hoy' : key === addDays(today, -1) ? 'Ayer' : fmtShort(key));

// ─── Productos ──────────────────────────────────────────────────────────────
export type Producto = { id: string; nombre: string; precio: number; stock: number; stockMinimo: number; activo: boolean };
export type EstadoStock = 'ok' | 'bajo' | 'sin';
export const estadoStock = (p: Pick<Producto, 'stock' | 'stockMinimo'>): EstadoStock =>
  p.stock <= 0 ? 'sin' : p.stock <= p.stockMinimo ? 'bajo' : 'ok';

// ─── WhatsApp ───────────────────────────────────────────────────────────────
/** Países con zona horaria en la app: código de llamada y largos del número nacional (sin el 0 inicial). */
export const PAISES = {
  AR: { nombre: 'Argentina', codigo: '54', largos: [10] },
  UY: { nombre: 'Uruguay', codigo: '598', largos: [8] },
  CL: { nombre: 'Chile', codigo: '56', largos: [9] },
  PY: { nombre: 'Paraguay', codigo: '595', largos: [9] },
  BO: { nombre: 'Bolivia', codigo: '591', largos: [8] },
  BR: { nombre: 'Brasil', codigo: '55', largos: [10, 11] },
  PE: { nombre: 'Perú', codigo: '51', largos: [9] },
  CO: { nombre: 'Colombia', codigo: '57', largos: [10] },
  MX: { nombre: 'México', codigo: '52', largos: [10] },
  ES: { nombre: 'España', codigo: '34', largos: [9] },
} as const;
export type PaisWa = keyof typeof PAISES;
export const PAISES_WA = Object.keys(PAISES) as PaisWa[];

const PAIS_DE_ZONA: Record<string, PaisWa> = {
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Montevideo': 'UY',
  'America/Santiago': 'CL',
  'America/Asuncion': 'PY',
  'America/La_Paz': 'BO',
  'America/Sao_Paulo': 'BR',
  'America/Lima': 'PE',
  'America/Bogota': 'CO',
  'America/Mexico_City': 'MX',
  'Europe/Madrid': 'ES',
};

/** País del gimnasio según su zona horaria (Argentina si la zona no está en la lista). */
export const paisDeZona = (zona: string): PaisWa => PAIS_DE_ZONA[zona] ?? 'AR';

/**
 * Número listo para wa.me, o null si el teléfono no sirve. Sin código de país, se le agrega el de `pais`.
 *  1. Con «+» o «00» al principio ya es internacional: se acepta con 8 a 15 dígitos.
 *  2. Si ya empieza con el código del país y tiene el largo justo, se deja como está (en Argentina también 549 + 10).
 *  3. Si no, se saca el 0 inicial (en Argentina, también el 15 del celular) y se antepone el código (en Argentina, 549).
 */
export function numeroWhatsApp(telefono: string | undefined, pais: PaisWa = 'AR'): string | null {
  const original = (telefono ?? '').replace(/\s/g, '');
  const digitos = original.replace(/\D/g, '');
  const enRango = (n: string) => (n.length >= 8 && n.length <= 15 ? n : null);
  if (original.startsWith('+') || original.startsWith('00')) return enRango(original.startsWith('+') ? digitos : digitos.slice(2));
  if (digitos.length < 8) return null;

  const { codigo, largos } = PAISES[pais];
  const completo =
    largos.some((l) => codigo.length + l === digitos.length) || (pais === 'AR' && digitos.length === 13 && digitos.startsWith('549'));
  if (digitos.startsWith(codigo) && completo) return digitos;

  let n = digitos.replace(/^0/, '');
  if (pais === 'AR') {
    // 54 + 9 + área + número, sin el 15 del celular.
    if (n.length === 12 && n.slice(2, 4) === '15') n = n.slice(0, 2) + n.slice(4);
    return enRango(`549${n}`);
  }
  return enRango(`${codigo}${n}`);
}

/** Link de WhatsApp con el recordatorio de la deuda (null si el teléfono no sirve). `nombre` es el nombre de pila. */
export function linkWhatsApp(
  telefono: string | undefined,
  nombre: string,
  saldo: string,
  concepto: string,
  pais: PaisWa = 'AR',
): string | null {
  const n = numeroWhatsApp(telefono, pais);
  if (!n) return null;
  const texto = `Hola ${nombre.split(' ')[0]}, te recordamos que quedó un saldo de ${saldo} (${concepto}). ¡Gracias!`;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

/** Textos por defecto de los avisos de cuota. Variables: {nombre} {plan} {vence} {gimnasio}. */
export const MSG_VENCIDA_DEFECTO =
  'Hola {nombre}, tu cuota {plan} de {gimnasio} venció el {vence}. Podés renovarla en recepción o avisarnos por acá. ¡Te esperamos!';
export const MSG_POR_VENCER_DEFECTO =
  'Hola {nombre}, tu cuota {plan} de {gimnasio} vence el {vence}. Si querés renovarla, avisanos por acá o pasá por recepción. ¡Nos vemos!';

export type VariablesMensaje = { nombre: string; plan: string; vence: string; gimnasio: string };

/** Reemplaza {nombre} {plan} {vence} {gimnasio} en la plantilla. Lo que no es una variable conocida queda como está. */
export function aplicarPlantilla(plantilla: string, v: VariablesMensaje): string {
  return plantilla.replace(/\{(nombre|plan|vence|gimnasio)\}/g, (_, k: keyof VariablesMensaje) => v[k]);
}

/**
 * Link de WhatsApp para avisar de la cuota (null si el teléfono no sirve). `nombre` es el nombre de pila, `plan` el nombre corto del
 * plan («Mensual») y `vence` el día en «dd/mm». Sin opciones sale el texto de siempre con «GymAccess»; con `gimnasio`, `plantilla`
 * (la del gimnasio, o null para la de por defecto) y `pais`, sale el del gimnasio.
 */
export function linkWhatsAppCuota(
  telefono: string | undefined,
  nombre: string,
  plan: string,
  vence: string,
  vencida: boolean,
  opciones: { gimnasio?: string; plantilla?: string | null; pais?: PaisWa } = {},
): string | null {
  const n = numeroWhatsApp(telefono, opciones.pais);
  if (!n) return null;
  const plantilla = opciones.plantilla || (vencida ? MSG_VENCIDA_DEFECTO : MSG_POR_VENCER_DEFECTO);
  const texto = aplicarPlantilla(plantilla, { nombre: nombre.split(' ')[0], plan, vence, gimnasio: opciones.gimnasio ?? 'GymAccess' });
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}
