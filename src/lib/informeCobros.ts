// Informe de cobros mensual en Excel (.xlsx), con formato contable.
//  · Hoja "Resumen": título, período, totales y cuadros por medio de pago, por concepto y por día (con fórmulas) + control de cuadre.
//  · Hoja "Detalle": un renglón por pago (un pago mixto es UN renglón, con sus dos medios), con su parte de cuotas y de productos,
//    numerado, con filtros, total (SUBTOTAL: respeta los filtros) y listo para imprimir.
// El total es el "Cobrado" de la Caja: todos los pagos no anulados con fecha en el mes.
// ExcelJS pesa ~1 MB: se descarga recién cuando se pide el informe (import dinámico), no al abrir la app.
import type { Borders, Font, Workbook, Worksheet } from 'exceljs';
import { METHODS, METHOD_LIST, PLANS, PLAN_LIST, type MethodId, type PlanId } from '../data/types';
import { addDays, dayKey, fmtTime, keyToDate, startOfDayMs, zonaGimnasio } from './dates';
import { acentoSobre, derivarAcento } from './acento';
import { marcaActual } from './marca';
import { sinDni } from './pagos';
import { errMsg, fetchAll, supabase } from './supabase';
import { ZONAS } from './zonas';

export type Mes = { año: number; mes: number }; // mes: 1 a 12
const ms = (iso: string) => new Date(iso).getTime();

/** Límites del mes a medianoche de la zona del gimnasio: desde el día 1 hasta el día 1 del mes siguiente. */
export function limitesDelMes({ año, mes }: Mes) {
  const dias = new Date(Date.UTC(año, mes, 0)).getUTCDate();
  const primero = `${año}-${String(mes).padStart(2, '0')}-01`;
  return { desde: new Date(startOfDayMs(primero)), hasta: new Date(startOfDayMs(addDays(primero, dias))), dias };
}

/** Día (medianoche UTC del día, como en Fila.fecha) y hora (fracción del día) de un cobro, en la zona del gimnasio. */
export function diaYHoraDelCobro(utcMs: number) {
  const [h, min] = fmtTime(utcMs).split(':').map(Number);
  return { fecha: keyToDate(dayKey(utcMs)).getTime(), hora: (h * 60 + min) / 1440 };
}

/** Pie: "Fechas y horas en horario de <país de la zona>." */
export function textoHorario(zona: string = zonaGimnasio()) {
  const pais = (ZONAS.find((z) => z.id === zona) ?? ZONAS[0]).pais;
  return `Fechas y horas en horario de ${pais}.`;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', ...opts });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "noviembre de 2026" */
export const nombreMes = (m: Mes) => fmt({ month: 'long', year: 'numeric' }).format(Date.UTC(m.año, m.mes - 1, 1));
const dmy = (utcMs: number) => fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(utcMs);

/** "Emitido el dd/mm/aaaa a las HH:MM por …", con la fecha y la hora de la zona del gimnasio. */
export function textoEmision(instante: number, emitidoPor: string) {
  return `Emitido el ${dmy(keyToDate(dayKey(instante)).getTime())} a las ${fmtTime(instante)} por ${emitidoPor} · Importes en pesos argentinos (ARS)`;
}

// ——— estilo ———
const NEGRO = 'FF0B0B0B';
const AMARILLO = 'FFFFC700'; // acento por defecto
const GRIS = 'FF5E5E5A';
const GRIS_FONDO = 'FFF4F4F1';
const GRIS_LINEA = 'FFD9D8D2';
const VERDE = 'FF13803D';
const ROJO = 'FFC21A11';
const FUENTE = 'Calibri';
/** Colores de la marca del gimnasio: título sobre Tinta (4,5:1) y pestaña de la hoja Resumen (el acento tal cual). */
function coloresMarca() {
  const { acento } = marcaActual();
  const d = acento ? derivarAcento(acento) : null;
  if (!acento || !d) return { titulo: AMARILLO, pestana: AMARILLO };
  const argb = (hex: string) => 'FF' + hex.slice(1).toUpperCase();
  return { titulo: argb(acentoSobre(acento, '#0b0b0b', 4.5)), pestana: argb(d.oscuro.y) };
}
const letra = (o: Partial<Font> = {}): Partial<Font> => ({ name: FUENTE, size: 10, ...o });
const FMT_PESOS = '_("$"* #,##0_);_("$"* (#,##0);_("$"* "-"_);_(@_)'; // formato "Contabilidad" de Excel
const FMT_FECHA = 'dd/mm/yyyy';
const FMT_NUM = '#,##0';
const FMT_PCT = '0.0%';
const linea = (color = GRIS_LINEA): Partial<Borders> => ({ bottom: { style: 'thin', color: { argb: color } } });
const COLUMNAS_DETALLE = 15;

type Fila = {
  n: number;
  fecha: number;
  hora: number;
  /** null = venta sin alumno. */
  dni: number | null;
  alumno: string;
  /** Qué pagó este renglón: "Mensual + Agua ×2". */
  concepto: string;
  /** Plan de la parte de cuota; null si el renglón no paga cuota. */
  plan: PlanId | null;
  cuotas: number;
  productos: number;
  /** Medio con el que se pagó (el de mayor monto, si fue mixto). */
  medio: MethodId;
  importe: number;
  /** Segundo medio, solo en un pago mixto. */
  medio2?: MethodId;
  importe2?: number;
  /** Lo que pagó en total. */
  total: number;
  por: string;
};

/** Ítem del cobro de un pago, tal como lo devuelve la consulta del informe. */
export type ItemBD = { tipo: 'cuota' | 'producto'; plan: PlanId | null; descripcion: string; cantidad: number; precio: number };
/** Pago del mismo cobro (de cualquier mes): hace falta para saber cuánto de la cuota ya estaba cubierto. */
export type PagoDelCobroBD = { id: string; monto: number; fecha: string; anulado: boolean };
export type CobroBD = { cobro_items: ItemBD[] | null; pagos: PagoDelCobroBD[] | null };

/** Fila de la tabla pagos tal como la devuelve la consulta del informe. */
export type PagoBD = {
  id: string;
  /** null = venta sin alumno. */
  dni: string | null;
  monto: number;
  medio: MethodId;
  /** null = el cobro no tiene cuota. */
  plan: PlanId | null;
  fecha: string;
  registrado_por: string | null;
  grupo: string | null;
  /** Sin cobro = pago de antes de la Caja: es 100 % cuota de su plan. */
  cobros?: CobroBD | null;
};

export type Reparto = { cuotas: number; productos: number };

/**
 * Reparte los pagos de UN cobro entre cuota y productos: los pagos vivos, en orden (fecha, id), cubren primero la cuota
 * y después los productos, de forma acumulada. Si el cobro no tiene productos, todo es cuota.
 */
export function repartirPagos(items: ItemBD[], pagos: PagoDelCobroBD[]): Map<string, Reparto> {
  const hayProductos = items.some((i) => i.tipo === 'producto');
  const cuota = items.filter((i) => i.tipo === 'cuota').reduce((s, i) => s + i.precio * i.cantidad, 0);
  const tope = hayProductos ? cuota : Infinity;
  const vivos = pagos.filter((p) => !p.anulado).sort((a, b) => ms(a.fecha) - ms(b.fecha) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const reparto = new Map<string, Reparto>();
  let acumulado = 0;
  for (const p of vivos) {
    const cuotas = Math.max(0, Math.min(p.monto, tope - acumulado));
    reparto.set(p.id, { cuotas, productos: p.monto - cuotas });
    acumulado += p.monto;
  }
  return reparto;
}

/** Parte de cuota y de productos de una fila de pagos, con el plan de su cuota. */
function repartoDelPago(p: PagoBD): Reparto & { plan: PlanId | null } {
  const items = p.cobros?.cobro_items ?? [];
  const plan = items.find((i) => i.tipo === 'cuota')?.plan ?? p.plan;
  if (!plan) return { plan: null, cuotas: 0, productos: p.monto };
  if (!p.cobros) return { plan, cuotas: p.monto, productos: 0 };
  const r = repartirPagos(items, p.cobros.pagos ?? []).get(p.id) ?? { cuotas: p.monto, productos: 0 };
  return { plan: r.cuotas > 0 ? plan : null, ...r };
}

/** "Mensual + Agua ×2": solo lo que paga este renglón (la cuota, los productos o los dos). */
function conceptoDelPago(p: PagoBD, { cuotas, productos }: Reparto, plan: PlanId | null) {
  const items = p.cobros?.cobro_items ?? [];
  const nombres = (tipo: ItemBD['tipo']) =>
    items
      .filter((i) => i.tipo === tipo)
      .map((i) => (i.cantidad > 1 ? `${i.descripcion} ×${i.cantidad}` : i.descripcion))
      .sort((a, b) => a.localeCompare(b, 'es'));
  const deCuota = nombres('cuota');
  const partes = [
    ...(cuotas > 0 ? (deCuota.length ? deCuota : plan ? [PLANS[plan].short] : []) : []),
    ...(productos > 0 ? nombres('producto') : []),
  ];
  return partes.join(' + ') || 'Productos';
}

/**
 * Arma un renglón por pago. Un pago mixto son dos filas con el mismo grupo: en el informe es UN cobro con dos medios
 * y la suma de su reparto. Día y hora salen de la zona del gimnasio (diaYHoraDelCobro), no de la PC.
 */
export function armarCobros(filas: PagoBD[], alumnos: Map<string, string>, quien: Map<string, string>): Fila[] {
  const unidas: PagoBD[] = [];
  const partes = new Map<string, PagoBD>();
  for (const p of filas) {
    const g = p.grupo ? partes.get(p.grupo) : undefined;
    if (!g) {
      unidas.push(p);
      if (p.grupo) partes.set(p.grupo, p);
    }
  }
  const segundas = new Map<string, PagoBD>();
  for (const p of filas) if (p.grupo && partes.get(p.grupo) !== p) segundas.set(p.grupo, p);
  return unidas.map((p0, i) => {
    // El medio de mayor monto va primero.
    const otra = p0.grupo ? segundas.get(p0.grupo) : undefined;
    const [p, p2] = otra && otra.monto > p0.monto ? [otra, p0] : [p0, otra];
    const { fecha, hora } = diaYHoraDelCobro(ms(p0.fecha));
    const r1 = repartoDelPago(p);
    const r2 = p2 ? repartoDelPago(p2) : null;
    const reparto = { cuotas: r1.cuotas + (r2?.cuotas ?? 0), productos: r1.productos + (r2?.productos ?? 0) };
    const plan = r1.plan ?? r2?.plan ?? null;
    return {
      n: i + 1,
      fecha,
      hora,
      dni: p.dni === null ? null : Number(p.dni),
      alumno: p.dni === null ? sinDni(plan !== null) : (alumnos.get(p.dni) ?? '(alumno dado de baja)'),
      concepto: conceptoDelPago(p, reparto, plan),
      plan,
      ...reparto,
      medio: p.medio,
      importe: p.monto,
      ...(p2 ? { medio2: p2.medio, importe2: p2.monto } : {}),
      total: p.monto + (p2?.monto ?? 0),
      por: (p0.registrado_por && quien.get(p0.registrado_por)) || '—',
    };
  });
}

/** Trae los cobros del mes directo de la base (el panel solo guarda los últimos 31 días). */
async function traerCobros(m: Mes, alumnos: Map<string, string>): Promise<Fila[]> {
  const { desde, hasta } = limitesDelMes(m);
  const [filas, staff] = await Promise.all([
    fetchAll<PagoBD>(
      (a, b) =>
        supabase
          .from('pagos')
          .select(
            'id,dni,monto,medio,plan,fecha,registrado_por,grupo,' +
              'cobros(cobro_items(tipo,plan,descripcion,cantidad,precio),pagos(id,monto,fecha,anulado))',
          )
          // Lo mismo que "Cobrado" en la Caja: todo pago no anulado del mes (cuotas, productos, ventas sin alumno y deudas viejas).
          .eq('anulado', false)
          .gte('fecha', desde.toISOString())
          .lt('fecha', hasta.toISOString())
          .order('fecha')
          .order('id')
          .range(a, b) as unknown as PromiseLike<{ data: PagoBD[] | null; error: unknown }>,
    ),
    supabase.from('personal').select('usuario_id,nombre'),
  ]);
  const quien = new Map((staff.data ?? []).map((s: { usuario_id: string; nombre: string }) => [s.usuario_id, s.nombre]));
  return armarCobros(filas, alumnos, quien);
}

/** Encabezado de cada hoja: marca, nombre del informe, período y datos de emisión. */
function encabezado(ws: Worksheet, columnas: number, titulo: string, periodo: string, emision: string) {
  ws.mergeCells(1, 1, 1, columnas);
  const marca = ws.getCell(1, 1);
  marca.value = marcaActual().nombre.toUpperCase();
  marca.font = letra({ size: 18, bold: true, color: { argb: coloresMarca().titulo } });
  marca.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NEGRO } };
  marca.alignment = { vertical: 'middle', indent: 1 };
  ws.getRow(1).height = 32;

  ws.mergeCells(2, 1, 2, columnas);
  Object.assign(ws.getCell(2, 1), { value: titulo });
  ws.getCell(2, 1).font = letra({ size: 14, bold: true });
  ws.getCell(2, 1).alignment = { vertical: 'middle', indent: 1 };
  ws.getRow(2).height = 24;

  ws.mergeCells(3, 1, 3, columnas);
  ws.getCell(3, 1).value = periodo;
  ws.getCell(3, 1).font = letra({ size: 10, bold: true, color: { argb: GRIS } });
  ws.getCell(3, 1).alignment = { indent: 1 };

  ws.mergeCells(4, 1, 4, columnas);
  ws.getCell(4, 1).value = emision;
  ws.getCell(4, 1).font = letra({ size: 9, italic: true, color: { argb: GRIS } });
  ws.getCell(4, 1).alignment = { indent: 1 };
}

/** Rótulo de sección ("2. Cobros por medio de pago") con una línea gruesa debajo. */
function seccion(ws: Worksheet, fila: number, texto: string, columnas: number) {
  for (let c = 1; c <= columnas; c++) ws.getCell(fila, c).border = { bottom: { style: 'medium', color: { argb: NEGRO } } };
  ws.getCell(fila, 1).value = texto;
  ws.getCell(fila, 1).font = letra({ size: 11, bold: true });
  ws.getRow(fila).height = 20;
}

/** Fila de títulos de columnas de una tabla. */
function titulosDeTabla(ws: Worksheet, fila: number, textos: string[], derecha: number[] = []) {
  textos.forEach((t, i) => {
    const c = ws.getCell(fila, i + 1);
    c.value = t;
    c.font = letra({ bold: true, color: { argb: 'FFFFFFFF' } });
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B2B2B' } };
    c.alignment = { vertical: 'middle', horizontal: derecha.includes(i + 1) ? 'right' : 'left', wrapText: true, indent: 1 };
  });
  ws.getRow(fila).height = 22;
}

/** Fila de total: negrita, línea simple arriba y doble abajo (convención contable). */
function filaTotal(ws: Worksheet, fila: number, columnas: number) {
  for (let c = 1; c <= columnas; c++) {
    const x = ws.getCell(fila, c);
    x.font = letra({ bold: true });
    x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRIS_FONDO } };
    x.border = { top: { style: 'thin', color: { argb: NEGRO } }, bottom: { style: 'double', color: { argb: NEGRO } } };
  }
  ws.getRow(fila).height = 20;
}

/**
 * Arma y descarga el informe del mes. Devuelve la cantidad de cobros, o 0 si ese mes no tuvo
 * (en ese caso no descarga nada).
 */
export async function descargarInformeCobros(
  m: Mes,
  { emitidoPor, alumnos }: { emitidoPor: string; alumnos: Map<string, string> },
): Promise<number> {
  let cobros: Fila[];
  try {
    cobros = await traerCobros(m, alumnos);
  } catch (e) {
    throw new Error(errMsg(e));
  }
  if (!cobros.length) return 0;

  const wb = await armarLibroCobros(cobros, m, emitidoPor);
  const mesTxt = nombreMes(m);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `GymAccess - Informe de cobros - ${m.año}-${String(m.mes).padStart(2, '0')} (${cap(mesTxt.split(' ')[0])}).xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return cobros.length;
}

/** Arma el libro del informe (hojas Resumen y Detalle) con los renglones ya calculados. */
export async function armarLibroCobros(cobros: Fila[], m: Mes, emitidoPor: string): Promise<Workbook> {
  const ExcelJS = (await import('exceljs')).default;
  const { dias } = limitesDelMes(m);
  const inicioUtc = Date.UTC(m.año, m.mes - 1, 1);
  const finUtc = Date.UTC(m.año, m.mes - 1, dias);
  const mesTxt = nombreMes(m);
  const periodo = `Período: ${mesTxt} (del ${dmy(inicioUtc)} al ${dmy(finUtc)})`;
  const emision = textoEmision(Date.now(), emitidoPor);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'GymAccess';
  wb.lastModifiedBy = emitidoPor;
  wb.company = marcaActual().nombre;
  wb.title = `Informe de cobros — ${mesTxt}`;
  wb.subject = 'Cobros de cuotas y productos';
  wb.created = new Date();
  wb.modified = new Date();

  const resumen = wb.addWorksheet('Resumen', {
    properties: { tabColor: { argb: coloresMarca().pestana } },
    views: [{ showGridLines: false }],
  });
  const detalle = wb.addWorksheet('Detalle', {
    properties: { tabColor: { argb: NEGRO } },
    views: [{ state: 'frozen', ySplit: 5, xSplit: 0 }],
  });

  // ═══════════ Hoja "Detalle" (se arma primero: el resumen la usa en sus fórmulas) ═══════════
  const D0 = 6; // primera fila de datos
  const D1 = D0 + cobros.length - 1; // última
  encabezado(detalle, COLUMNAS_DETALLE, `Detalle de cobros — ${mesTxt}`, periodo, emision);
  titulosDeTabla(
    detalle,
    5,
    [
      'N°',
      'Fecha',
      'Hora',
      'DNI',
      'Alumno',
      'Concepto',
      'Plan',
      'Cuotas',
      'Productos',
      'Medio de pago',
      'Importe',
      '2.º medio (pago mixto)',
      'Importe 2.º medio',
      'Total cobrado',
      'Registrado por',
    ],
    [1, 4, 8, 9, 11, 13, 14],
  );
  detalle.columns = [
    { width: 7 },
    { width: 13 },
    { width: 8 },
    { width: 13 },
    { width: 30 },
    { width: 32 },
    { width: 22 },
    { width: 15 },
    { width: 15 },
    { width: 17 },
    { width: 16 },
    { width: 17 },
    { width: 16 },
    { width: 17 },
    { width: 22 },
  ];
  cobros.forEach((c, i) => {
    const r = D0 + i;
    const fila = detalle.getRow(r);
    fila.values = [
      c.n,
      new Date(c.fecha),
      c.hora,
      c.dni ?? '',
      c.alumno,
      c.concepto,
      c.plan ? PLANS[c.plan].label : '',
      c.cuotas,
      c.productos,
      METHODS[c.medio].label,
      c.importe,
      c.medio2 ? METHODS[c.medio2].label : '',
      c.importe2 ?? '',
      { formula: `K${r}+N(M${r})`, result: c.total },
      c.por,
    ];
    fila.font = letra();
    fila.getCell(1).alignment = { horizontal: 'center' };
    fila.getCell(2).numFmt = FMT_FECHA;
    fila.getCell(2).alignment = { horizontal: 'center' };
    fila.getCell(3).numFmt = 'hh:mm';
    fila.getCell(3).alignment = { horizontal: 'center' };
    fila.getCell(4).numFmt = FMT_NUM;
    for (const col of [8, 9, 11, 13, 14]) fila.getCell(col).numFmt = FMT_PESOS;
    fila.getCell(14).font = letra({ bold: true });
    for (let k = 1; k <= COLUMNAS_DETALLE; k++) {
      fila.getCell(k).border = linea();
      if (i % 2 === 1) fila.getCell(k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRIS_FONDO } };
    }
  });
  const totalCobros = cobros.reduce((s, c) => s + c.total, 0);
  const T = D1 + 1;
  detalle.getRow(T).values = [
    '',
    '',
    '',
    '',
    'TOTAL DEL PERÍODO',
    '',
    '',
    { formula: `SUBTOTAL(109,H${D0}:H${D1})`, result: cobros.reduce((s, c) => s + c.cuotas, 0) },
    { formula: `SUBTOTAL(109,I${D0}:I${D1})`, result: cobros.reduce((s, c) => s + c.productos, 0) },
    '',
    { formula: `SUBTOTAL(109,K${D0}:K${D1})`, result: cobros.reduce((s, c) => s + c.importe, 0) },
    '',
    { formula: `SUBTOTAL(109,M${D0}:M${D1})`, result: cobros.reduce((s, c) => s + (c.importe2 ?? 0), 0) },
    { formula: `SUBTOTAL(109,N${D0}:N${D1})`, result: totalCobros },
    '',
  ];
  filaTotal(detalle, T, COLUMNAS_DETALLE);
  detalle.getCell(T, 6).value = { formula: `SUBTOTAL(103,N${D0}:N${D1})`, result: cobros.length };
  detalle.getCell(T, 6).numFmt = '#,##0" cobros"';
  detalle.getCell(T, 6).alignment = { horizontal: 'left' };
  for (const col of [8, 9, 11, 13, 14]) detalle.getCell(T, col).numFmt = FMT_PESOS;
  detalle.getCell(T + 2, 1).value = 'Los totales usan SUBTOTAL: si filtrás la tabla, se recalculan solo con lo que se ve.';
  detalle.getCell(T + 2, 1).font = letra({ size: 9, italic: true, color: { argb: GRIS } });
  detalle.autoFilter = { from: { row: 5, column: 1 }, to: { row: D1, column: COLUMNAS_DETALLE } };
  detalle.pageSetup = {
    orientation: 'landscape',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: '5:5',
    margins: { left: 0.5, right: 0.5, top: 0.7, bottom: 0.7, header: 0.3, footer: 0.3 },
    horizontalCentered: true,
  };
  detalle.headerFooter.oddFooter = `&L&8GymAccess · Informe de cobros · ${mesTxt}&R&8Página &P de &N`;

  // ═══════════ Hoja "Resumen" ═══════════
  resumen.columns = [{ width: 38 }, { width: 14 }, { width: 22 }, { width: 14 }];
  encabezado(resumen, 4, `Informe de cobros — ${mesTxt}`, periodo, emision);

  const rImp = `Detalle!$N$${D0}:$N$${D1}`; // total cobrado de cada operación
  const rMedio = `Detalle!$J$${D0}:$J$${D1}`;
  const rImp1 = `Detalle!$K$${D0}:$K$${D1}`;
  const rMedio2 = `Detalle!$L$${D0}:$L$${D1}`;
  const rImp2 = `Detalle!$M$${D0}:$M$${D1}`;
  const rPlan = `Detalle!$G$${D0}:$G$${D1}`;
  const rCuotas = `Detalle!$H$${D0}:$H$${D1}`;
  const rProductos = `Detalle!$I$${D0}:$I$${D1}`;
  const rFecha = `Detalle!$B$${D0}:$B$${D1}`;
  const importes = cobros.map((c) => c.total);

  // 1. Resumen del período
  seccion(resumen, 6, '1. Resumen del período', 4);
  const sumaTodo = totalCobros;
  const diasConCobros = new Set(cobros.map((c) => c.fecha)).size;

  // posiciones de las tablas (necesarias para las fórmulas cruzadas)
  const filaMedios = 17; // primera fila de datos de "por medio"
  const filaTotMedios = filaMedios + METHOD_LIST.length;
  const filaConceptos = filaTotMedios + 5;
  const filaTotConceptos = filaConceptos + PLAN_LIST.length + 1; // cada plan + "Productos"
  const filaDias = filaTotConceptos + 5;
  const filaTotDias = filaDias + dias;

  const resumenFilas: [string, string | { formula: string; result: number }, string][] = [
    ['Total cobrado', { formula: `SUM(${rImp})`, result: sumaTodo }, FMT_PESOS],
    ['Cantidad de cobros', { formula: `COUNT(${rImp})`, result: cobros.length }, FMT_NUM],
    ['Importe promedio por cobro', { formula: 'IF(C8=0,0,C7/C8)', result: Math.round((sumaTodo / cobros.length) * 100) / 100 }, FMT_PESOS],
    ['Cobro de mayor importe', { formula: `MAX(${rImp})`, result: Math.max(...importes) }, FMT_PESOS],
    ['Cobro de menor importe', { formula: `MIN(${rImp})`, result: Math.min(...importes) }, FMT_PESOS],
    [
      'Días del mes con cobros',
      { formula: `COUNTIF(C${filaDias}:C${filaTotDias - 1},">0")`, result: diasConCobros },
      '0" de ' + dias + '"',
    ],
  ];
  resumenFilas.forEach(([texto, valor, formato], i) => {
    const r = 7 + i;
    resumen.getCell(r, 1).value = texto;
    resumen.getCell(r, 1).font = letra({ bold: i === 0 });
    resumen.getCell(r, 3).value = valor;
    resumen.getCell(r, 3).numFmt = formato;
    resumen.getCell(r, 3).font = letra({ bold: i === 0, size: i === 0 ? 12 : 10 });
    for (let c = 1; c <= 4; c++) resumen.getCell(r, c).border = linea();
  });
  resumen.getCell(13, 1).value = 'Control de cuadre (medios = conceptos = días = total)';
  resumen.getCell(13, 1).font = letra({ italic: true, color: { argb: GRIS } });
  resumen.getCell(13, 3).value = {
    formula: `IF(AND(C${filaTotMedios}=C7,C${filaTotConceptos}=C7,C${filaTotDias}=C7),"Cuadra","REVISAR")`,
    result: 'Cuadra',
  };
  resumen.getCell(13, 3).font = letra({ bold: true, color: { argb: VERDE } });
  resumen.getCell(13, 3).alignment = { horizontal: 'right' };
  resumen.addConditionalFormatting({
    ref: 'C13',
    rules: [
      { type: 'cellIs', operator: 'equal', formulae: ['"REVISAR"'], priority: 1, style: { font: { bold: true, color: { argb: ROJO } } } },
      { type: 'cellIs', operator: 'equal', formulae: ['"Cuadra"'], priority: 2, style: { font: { bold: true, color: { argb: VERDE } } } },
    ],
  });

  /** Cuadro con cantidad, importe y % del total, cada uno con fórmulas hacia la hoja Detalle. */
  const cuadro = (
    fila0: number,
    titulo: string,
    primera: string,
    items: { etiqueta: string; cantidad: (r: number) => string; suma: (r: number) => string; cobros: number; importe: number }[],
    columnaCant = 'Cobros',
  ) => {
    seccion(resumen, fila0 - 2, titulo, 4);
    titulosDeTabla(resumen, fila0 - 1, [primera, columnaCant, 'Importe', '% del total'], [2, 3, 4]);
    items.forEach((it, i) => {
      const r = fila0 + i;
      resumen.getCell(r, 1).value = it.etiqueta;
      resumen.getCell(r, 2).value = { formula: it.cantidad(r), result: it.cobros };
      resumen.getCell(r, 3).value = { formula: it.suma(r), result: it.importe };
      resumen.getCell(r, 4).value = { formula: `IF($C$7=0,0,C${r}/$C$7)`, result: sumaTodo ? it.importe / sumaTodo : 0 };
      resumen.getCell(r, 2).numFmt = FMT_NUM;
      resumen.getCell(r, 3).numFmt = FMT_PESOS;
      resumen.getCell(r, 4).numFmt = FMT_PCT;
      for (let c = 1; c <= 4; c++) {
        resumen.getCell(r, c).font = letra();
        resumen.getCell(r, c).border = linea();
      }
      resumen.getCell(r, 1).alignment = { indent: 1 };
    });
    const ult = fila0 + items.length - 1;
    const rt = ult + 1;
    resumen.getCell(rt, 1).value = 'Total';
    resumen.getCell(rt, 2).value = { formula: `SUM(B${fila0}:B${ult})`, result: items.reduce((s, x) => s + x.cobros, 0) };
    resumen.getCell(rt, 3).value = { formula: `SUM(C${fila0}:C${ult})`, result: items.reduce((s, x) => s + x.importe, 0) };
    resumen.getCell(rt, 4).value = { formula: `SUM(D${fila0}:D${ult})`, result: sumaTodo ? 1 : 0 };
    resumen.getCell(rt, 2).numFmt = FMT_NUM;
    resumen.getCell(rt, 3).numFmt = FMT_PESOS;
    resumen.getCell(rt, 4).numFmt = FMT_PCT;
    filaTotal(resumen, rt, 4);
    resumen.getCell(rt, 1).alignment = { indent: 1 };
  };

  cuadro(
    filaMedios,
    '2. Cobros por medio de pago',
    'Medio de pago',
    METHOD_LIST.map((mm) => {
      // Un pago mixto aparece en cada uno de sus dos medios, con la parte que se pagó con ese medio.
      const a = cobros.filter((c) => c.medio === mm.id);
      const b = cobros.filter((c) => c.medio2 === mm.id);
      return {
        etiqueta: mm.label,
        cantidad: (r: number) => `COUNTIFS(${rMedio},$A${r})+COUNTIFS(${rMedio2},$A${r})`,
        suma: (r: number) => `SUMIFS(${rImp1},${rMedio},$A${r})+SUMIFS(${rImp2},${rMedio2},$A${r})`,
        cobros: a.length + b.length,
        importe: a.reduce((s, x) => s + x.importe, 0) + b.reduce((s, x) => s + (x.importe2 ?? 0), 0),
      };
    }),
    'Pagos',
  );
  const conProductos = cobros.filter((c) => c.productos > 0);
  cuadro(filaConceptos, '3. Cobros por concepto', 'Concepto', [
    ...PLAN_LIST.map((p) => {
      const xs = cobros.filter((c) => c.plan === p.id);
      return {
        etiqueta: p.label,
        cantidad: (r: number) => `COUNTIFS(${rPlan},$A${r})`,
        suma: (r: number) => `SUMIFS(${rCuotas},${rPlan},$A${r})`,
        cobros: xs.length,
        importe: xs.reduce((s, x) => s + x.cuotas, 0),
      };
    }),
    {
      etiqueta: 'Productos',
      cantidad: () => `COUNTIFS(${rProductos},">0")`,
      suma: () => `SUM(${rProductos})`,
      cobros: conProductos.length,
      importe: conProductos.reduce((s, x) => s + x.productos, 0),
    },
  ]);

  // 4. Por día: todos los días del mes, aunque no hayan tenido cobros
  seccion(resumen, filaDias - 2, '4. Cobros por día', 4);
  titulosDeTabla(resumen, filaDias - 1, ['Fecha', 'Cobros', 'Importe', '% del total'], [2, 3, 4]);
  for (let d = 1; d <= dias; d++) {
    const r = filaDias + d - 1;
    const diaUtc = Date.UTC(m.año, m.mes - 1, d);
    const delDia = cobros.filter((c) => c.fecha === diaUtc);
    const imp = delDia.reduce((s, x) => s + x.total, 0);
    resumen.getCell(r, 1).value = new Date(diaUtc);
    resumen.getCell(r, 1).numFmt = 'dddd dd/mm/yyyy';
    resumen.getCell(r, 1).alignment = { horizontal: 'left', indent: 1 };
    resumen.getCell(r, 2).value = { formula: `COUNTIFS(${rFecha},$A${r})`, result: delDia.length };
    resumen.getCell(r, 3).value = { formula: `SUMIFS(${rImp},${rFecha},$A${r})`, result: imp };
    resumen.getCell(r, 4).value = { formula: `IF($C$7=0,0,C${r}/$C$7)`, result: sumaTodo ? imp / sumaTodo : 0 };
    resumen.getCell(r, 2).numFmt = FMT_NUM;
    resumen.getCell(r, 3).numFmt = FMT_PESOS;
    resumen.getCell(r, 4).numFmt = FMT_PCT;
    const finDeSemana = [0, 6].includes(new Date(diaUtc).getUTCDay());
    for (let c = 1; c <= 4; c++) {
      resumen.getCell(r, c).font = letra({ color: { argb: finDeSemana ? GRIS : NEGRO } });
      resumen.getCell(r, c).border = linea();
      if (finDeSemana) resumen.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRIS_FONDO } };
    }
  }
  resumen.getCell(filaTotDias, 1).value = 'Total';
  resumen.getCell(filaTotDias, 2).value = { formula: `SUM(B${filaDias}:B${filaTotDias - 1})`, result: cobros.length };
  resumen.getCell(filaTotDias, 3).value = { formula: `SUM(C${filaDias}:C${filaTotDias - 1})`, result: sumaTodo };
  resumen.getCell(filaTotDias, 4).value = { formula: `SUM(D${filaDias}:D${filaTotDias - 1})`, result: 1 };
  resumen.getCell(filaTotDias, 2).numFmt = FMT_NUM;
  resumen.getCell(filaTotDias, 3).numFmt = FMT_PESOS;
  resumen.getCell(filaTotDias, 4).numFmt = FMT_PCT;
  filaTotal(resumen, filaTotDias, 4);
  resumen.getCell(filaTotDias, 1).alignment = { indent: 1 };

  // Notas
  const notas = [
    'Notas',
    'Los importes son todos los pagos del mes, según la fecha en que se registró cada uno: cuotas, productos, ventas sin alumno y deudas anteriores.',
    'Si un cobro se paga en partes, cada pago cubre primero la cuota y después los productos. Con cuota y productos, figura en los dos conceptos.',
    'Un pago mixto (dos medios) es un solo cobro; en el cuadro por medio figura en cada medio, con la parte que se pagó con ese medio.',
    `${textoHorario()} Los cuadros se calculan con fórmulas sobre la hoja "Detalle".`,
  ];
  notas.forEach((t, i) => {
    const c = resumen.getCell(filaTotDias + 2 + i, 1);
    c.value = t;
    c.font = letra({ size: 9, bold: i === 0, italic: i > 0, color: { argb: GRIS } });
  });

  resumen.pageSetup = {
    orientation: 'portrait',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.6, right: 0.6, top: 0.7, bottom: 0.7, header: 0.3, footer: 0.3 },
    horizontalCentered: true,
  };
  resumen.headerFooter.oddFooter = `&L&8GymAccess · Informe de cobros · ${mesTxt}&R&8Página &P de &N`;
  return wb;
}
