import { memberStatus } from '../data/store';
import type { Entry, Member, MethodId, Payment, PlanId } from '../data/types';
import { METHODS, PLANS } from '../data/types';
import { addDays, dayKey, diaSemana, diffDays, fmtTime, fmtWhen, horaDe } from './dates';
import { fmtDni, initials } from './format';
import { primerNombre } from './nombres';
import { HORAS_DE_ATENCION, fueraDeHorario, horaPico, ingresosPorHora, promedioPorHora } from './horas';
import { aCobrar, estadoIngreso, haceUnaSemana, nombreDia, paraCobrar, personasDelDia } from './inicio';
import { operaciones, sinDni } from './pagos';
import { altasRecientes, alumnosNuevos, haceCuanto, resumenAlumnos } from './alumnos';
import { filasDeCobros, type Cobro, type Gasto, type PagoCaja } from './caja';
import type { Periodo, TipoWidget } from './widgets';

/** Color de un estado: lo traduce cada pantalla a su clase. */
export type Tono = 'ok' | 'warn' | 'no';

export type Fila = {
  /** Texto chico a la izquierda (hora). */
  a?: string;
  b: string;
  /** Segunda línea. */
  c?: string;
  /** Número o dato a la derecha. */
  d?: string;
  tono?: Tono;
  /** Atenuada (algo que ya pasó). */
  tenue?: boolean;
  to?: string;
  /** DNI al que se le puede cobrar desde esta fila. */
  cobrar?: string;
  /** «Últimos ingresos»: iniciales del avatar (null: DNI sin registrar) y detalle bajo el nombre. */
  ini?: string | null;
  det?: string;
  /** «Últimos ingresos»: resultado de la puerta (el DNI sin registrar no es ni bueno ni malo). */
  resultado?: 'ok' | 'no' | 'unk';
};

export type Barra = { v: number; pct: number; estado: 'pasada' | 'actual' | 'futura'; lbl: string };

export type TipoMovimiento = 'cobro' | 'venta' | 'gasto';
export type FiltroMovimiento = 'todos' | TipoMovimiento;

/** Un renglón de «Últimos movimientos». */
export type Movimiento = {
  id: string;
  /** Instante del movimiento (de un cobro, el último pago; de un gasto, cuando se cargó). */
  at: number;
  /** Día contable: de un gasto, su fecha; del resto, el día del instante. */
  dia: string;
  /** 'HH:MM'. */
  hora: string;
  tipo: TipoMovimiento;
  /** Cobro: el alumno. Venta: los productos. Gasto: la descripción (la base no guarda proveedor). */
  nombre: string;
  /** Cobro: la cuota. Venta: el alumno ('Sin alumno' si no hay). Gasto: la categoría. */
  concepto: string;
  /** 'Efectivo', 'Transferencia', 'Mercado Pago' o 'Mixto'. */
  medio: string;
  /** Con signo: el gasto es negativo. En pesos, sin formato (se muestra con `plata`). */
  monto: number;
  /** Solo en un cobro parcial: lo que todavía falta pagar. */
  debe?: number;
  to: string;
};

/** Las 5 más recientes de cada filtro y el resumen del día (entradas y salidas, ambas positivas). */
export type DatosMovimientos = {
  filtros: Record<FiltroMovimiento, Movimiento[]>;
  entradas: number;
  salidas: number;
};

/** Lo de Caja que necesita el Inicio: los datos de hoy de `useDatosCaja`. */
export type CajaInicio = { cobros: Cobro[]; cobrosAnteriores: Cobro[]; pagos: PagoCaja[]; gastos: Gasto[] };

export type DatosWidget = {
  kind: 'kpi' | 'list' | 'chart' | 'btns' | 'movs' | 'acciones';
  /** Solo 'movs': sin datos de Caja todavía (cargando o sin permiso) no hay `movs`. */
  movs?: DatosMovimientos;
  num: string;
  sub?: string;
  subTono?: Tono;
  numTono?: Tono;
  barras?: Barra[];
  filas?: Fila[];
  /** A dónde lleva el widget en el Inicio. */
  to?: string;
  /** Texto cuando no hay filas. */
  vacio?: string;
  /** 'ingresos' de hoy: hora del primer ingreso. */
  desde?: number;
  /** 'activos': altas de los últimos 30 días. */
  altas?: number;
  /** 'vencidas': lo que falta cobrar, ya con formato. */
  monto?: string;
  /** 'adentro', 'ingresos' y 'asistencia' de hoy: el gimnasio está fuera de horario. */
  fuera?: boolean;
  /** 'asistencia' de hoy: la hora de cada barra. */
  horas?: number[];
  /** Total de personas que entraron hoy (para «Ver los N ingresos de hoy»). */
  total?: number;
};

export type ContextoDatos = {
  members: Member[];
  /** Dados de baja: no cuentan en ningún número, pero sus movimientos se siguen mostrando con nombre. */
  bajas?: Member[];
  entries: Entry[];
  payments: Payment[];
  today: string;
  nowMs: number;
  precios: Record<PlanId, number> | null;
  /** Personas entrenando ahora (null si todavía no se sabe) y quiénes son. */
  entrenando: number | null;
  gente: { dni: string; name: string; since: number }[];
  /** Entrenamientos terminados (quién y cuándo): el que terminó de entrenar sale de «Últimos ingresos en vivo». */
  workouts?: { dni: string; at: number }[];
  /** Cobros, pagos y gastos de hoy (null o ausente: todavía no cargaron). */
  caja?: CajaInicio | null;
  /** Cómo se muestra una plata (oculta si el administrador tapó los montos). */
  plata: (n: number) => string;
};

const INICIAL_DIA = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const NOMBRE_DIA_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/** Cuánto queda en «Últimos ingresos en vivo» cada ingreso (si no terminó antes de entrenar). */
export const VIVO_MS = 2 * 60 * 60 * 1000;

/**
 * Ingresos «en vivo»: los de las últimas 2 horas, el más reciente primero. Quien terminó de entrenar después de entrar
 * ya no aparece (se fue). Los rechazados y los DNI sin registrar quedan las 2 horas (no entrenan). Cada persona, una vez.
 */
export function ingresosEnVivo(entries: Entry[], workouts: { dni: string; at: number }[], nowMs: number): Entry[] {
  return (
    entries
      .filter((e) => e.at > nowMs - VIVO_MS && e.at <= nowMs + 60_000)
      .filter((e) => e.result !== 'ok' || !workouts.some((w) => w.dni === e.dni && w.at >= e.at))
      .sort((a, b) => b.at - a.at)
      // Si alguien pasó dos veces por la puerta, queda solo su último ingreso.
      .filter((e, i, arr) => arr.findIndex((x) => x.dni === e.dni) === i)
  );
}

/** Los días de un período, del más viejo al de hoy. Hoy: [hoy]. Semana: los últimos 7. Mes: desde el 1.° hasta hoy. */
export function diasDelPeriodo(p: Periodo, today: string): string[] {
  if (p === 'hoy') return [today];
  if (p === 'semana') return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const dia = Number(today.slice(8, 10));
  return Array.from({ length: dia }, (_, i) => addDays(today, i + 1 - dia));
}

/** Personas distintas que entraron cada día. */
export function visitasPorDia(entries: Entry[]): Map<string, number> {
  const porDia = new Map<string, Set<string>>();
  for (const e of entries) {
    if (e.result !== 'ok') continue;
    const k = dayKey(e.at);
    let s = porDia.get(k);
    if (!s) porDia.set(k, (s = new Set()));
    s.add(e.dni);
  }
  return new Map([...porDia].map(([k, s]) => [k, s.size]));
}

/** Plata cobrada cada día. */
export function montoPorDia(payments: Payment[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of payments) m.set(dayKey(p.at), (m.get(dayKey(p.at)) ?? 0) + p.amount);
  return m;
}

export const sumaDias = (m: Map<string, number>, dias: string[]) => dias.reduce((s, d) => s + (m.get(d) ?? 0), 0);

/** Barras de una serie: la última (o la `actual`) resaltada, las siguientes como "futuras". */
export function barrasDe(valores: number[], etiquetas: string[], actual: number): Barra[] {
  const max = Math.max(1, ...valores);
  return valores.map((v, i) => ({
    v,
    pct: Math.max(5, Math.round((v / max) * 100)),
    estado: i === actual ? 'actual' : i > actual ? 'futura' : 'pasada',
    lbl: etiquetas[i] ?? '',
  }));
}

/** Junta una serie de días en grupos de 7 (semanas del mes). */
export function porSemanas(dias: string[], m: Map<string, number>): { valores: number[]; etiquetas: string[] } {
  const valores: number[] = [];
  for (let i = 0; i < dias.length; i += 7) valores.push(sumaDias(m, dias.slice(i, i + 7)));
  return { valores, etiquetas: valores.map((_, i) => `Sem ${i + 1}`) };
}

/**
 * Alumnos con la cuota vigente que hace más de `dias` días que no entran (o no entraron en todo lo que se conoce).
 * `dias` es null cuando no hay ningún ingreso en los datos cargados. Primero los que más tiempo llevan sin venir.
 */
export function inactivos(members: Member[], entries: Entry[], today: string, dias = 14): { m: Member; dias: number | null }[] {
  const ultimo = new Map<string, string>();
  for (const e of entries) {
    if (e.result !== 'ok') continue;
    const k = dayKey(e.at);
    const prev = ultimo.get(e.dni);
    if (!prev || k > prev) ultimo.set(e.dni, k);
  }
  return members
    .filter((m) => memberStatus(m, today).kind !== 'over')
    .map((m) => ({ m, dias: ultimo.has(m.dni) ? diffDays(today, ultimo.get(m.dni)!) : null }))
    .filter((x) => x.dias === null || x.dias > dias)
    .sort((a, b) => (b.dias ?? 1e9) - (a.dias ?? 1e9) || a.m.name.localeCompare(b.m.name, 'es'));
}

export const MOVIMIENTOS_POR_FILTRO = 5;

/**
 * Cobros, ventas y gastos de Caja en una sola lista, del más reciente al más viejo.
 * Un cobro es un movimiento por lo que entró en el período (no por el total): sin pagos o anulado no aparece.
 * Si incluye una cuota es 'cobro'; si es solo de productos, 'venta'. El gasto anulado no aparece.
 */
export function movimientosDeCaja(
  caja: CajaInicio,
  nombreDe: (dni: string) => string | undefined,
  hoy: string,
  limite = MOVIMIENTOS_POR_FILTRO,
): DatosMovimientos {
  const medioDe = (m: MethodId[]) => (m.length > 1 ? 'Mixto' : m[0] ? (METHODS[m[0]]?.label ?? m[0]) : '—');
  const todos: Movimiento[] = [];
  const filas = filasDeCobros(caja.cobros, caja.pagos, (p) => PLANS[p]?.short ?? p, caja.cobrosAnteriores);
  for (const f of filas) {
    if (f.estado === 'anulado' || f.pagadoPeriodo <= 0) continue;
    const alumno = f.dni ? (nombreDe(f.dni) ?? f.dni) : 'Sin alumno';
    const venta = f.esProducto && !f.esMembresia;
    todos.push({
      id: `c${f.id}`,
      at: f.ultimoAt,
      dia: dayKey(f.ultimoAt),
      hora: fmtTime(f.ultimoAt),
      tipo: venta ? 'venta' : 'cobro',
      nombre: venta ? f.concepto : alumno,
      concepto: venta ? alumno : f.concepto,
      medio: medioDe(f.medios),
      monto: f.pagadoPeriodo,
      ...(f.estado === 'parcial' || f.estado === 'sin_pago' ? { debe: f.debe } : {}),
      to: f.dni ? `/admin/alumnos/${f.dni}` : '/admin/caja/cobros',
    });
  }
  for (const g of caja.gastos) {
    if (g.anulado) continue;
    todos.push({
      id: `g${g.id}`,
      at: g.creado,
      dia: g.fecha,
      hora: fmtTime(g.creado),
      tipo: 'gasto',
      nombre: g.descripcion,
      concepto: g.categoria,
      medio: medioDe([g.method]),
      monto: -g.monto,
      to: '/admin/caja/gastos',
    });
  }
  todos.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
  const primeras = (tipo?: TipoMovimiento) => todos.filter((m) => !tipo || m.tipo === tipo).slice(0, limite);
  const deHoy = todos.filter((m) => m.dia === hoy);
  return {
    filtros: { todos: primeras(), cobro: primeras('cobro'), venta: primeras('venta'), gasto: primeras('gasto') },
    entradas: deHoy.filter((m) => m.monto > 0).reduce((s, m) => s + m.monto, 0),
    salidas: deHoy.filter((m) => m.monto < 0).reduce((s, m) => s - m.monto, 0),
  };
}

const filaMuestra = (
  id: string,
  hora: string,
  tipo: TipoMovimiento,
  nombre: string,
  concepto: string,
  medio: string,
  monto: number,
): Movimiento => ({
  id,
  at: 0,
  dia: '',
  hora,
  tipo,
  nombre,
  concepto,
  medio,
  monto,
  to: '/admin/caja',
});
const MUESTRA = [
  filaMuestra('m1', '18:42', 'cobro', 'Lucía Fernández', 'Mensual', 'Efectivo', 28000),
  filaMuestra('m2', '18:10', 'venta', 'Agua mineral x2', 'Sin alumno', 'Mercado Pago', 3000),
  filaMuestra('m3', '17:35', 'gasto', 'Artículos de limpieza', 'Insumos', 'Efectivo', -12000),
  filaMuestra('m4', '16:50', 'cobro', 'Martín Gómez', 'Semanal', 'Transferencia', 9000),
  filaMuestra('m5', '16:05', 'cobro', 'Sofía Ruiz', 'Mensual', 'Mixto', 28000),
];
/** Datos de muestra fijos de «Últimos movimientos» para el editor: no dependen de la Caja real. */
export const MOVIMIENTOS_MUESTRA: DatosMovimientos = {
  filtros: {
    todos: MUESTRA,
    cobro: MUESTRA.filter((m) => m.tipo === 'cobro'),
    venta: MUESTRA.filter((m) => m.tipo === 'venta'),
    gasto: MUESTRA.filter((m) => m.tipo === 'gasto'),
  },
  entradas: MUESTRA.filter((m) => m.monto > 0).reduce((s, m) => s + m.monto, 0),
  salidas: MUESTRA.filter((m) => m.monto < 0).reduce((s, m) => s - m.monto, 0),
};

const nombresAdentro = (nombres: string[]): string => {
  if (!nombres.length) return 'nadie entrenando ahora';
  if (nombres.length === 1) return nombres[0];
  if (nombres.length <= 3) return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`;
  return `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} más`;
};

const ficha = (dni: string, existe: boolean) => (existe ? `/admin/alumnos/${dni}` : `/admin/alumnos?q=${dni}`);
const dias = (n: number) => (n === 0 ? 'hoy' : `${n} d`);

/** Arma la función que da los datos de cada widget (los cálculos pesados se hacen una sola vez). */
export function crearDatos(c: ContextoDatos): (tipo: TipoWidget, periodo: Periodo) => DatosWidget {
  const memo = new Map<string, unknown>();
  const una = <T>(k: string, f: () => T): T => {
    if (!memo.has(k)) memo.set(k, f());
    return memo.get(k) as T;
  };
  const byDni = una('byDni', () => new Map([...(c.bajas ?? []), ...c.members].map((m) => [m.dni, m])));
  const visitas = () => una('visitas', () => visitasPorDia(c.entries));
  const montos = () => una('montos', () => montoPorDia(c.payments));
  const resumen = () => una('resumen', () => resumenAlumnos(c.members, c.today));
  const horaActual = horaDe(c.nowMs);

  const pagosDe = (dias: string[]) => c.payments.filter((p) => dias.includes(dayKey(p.at)));
  const ingresosHoy = () => una('hoy', () => c.entries.filter((e) => dayKey(e.at) === c.today).sort((a, b) => b.at - a.at));
  const okHoy = () => ingresosHoy().filter((e) => e.result === 'ok');

  /** Barras por hora de hoy a partir de una lista de instantes. */
  const porHora = (ats: number[], pesos?: number[]) => {
    const horas = HORAS_DE_ATENCION;
    const v = pesos ? horas.map((h) => ats.reduce((s, at, i) => s + (horaDe(at) === h ? pesos[i] : 0), 0)) : ingresosPorHora(ats, horas);
    const actual = horas.indexOf(horaActual);
    return {
      horas,
      valores: v,
      barras: barrasDe(
        v,
        horas.map((h) => (h % 2 === 1 ? String(h) : '')),
        actual < 0 ? horas.length : actual,
      ),
    };
  };

  const vencidas = () =>
    una('vencidas', () =>
      c.members
        .map((m) => ({ m, s: memberStatus(m, c.today) }))
        .filter((x) => x.s.kind === 'over')
        .sort((a, b) => a.s.days - b.s.days || a.m.name.localeCompare(b.m.name, 'es')),
    );
  const porVencer = () =>
    una('porVencer', () =>
      c.members
        .map((m) => ({ m, s: memberStatus(m, c.today) }))
        .filter((x) => x.s.kind === 'soon')
        .sort((a, b) => a.s.days - b.s.days || a.m.name.localeCompare(b.m.name, 'es')),
    );
  const inact = () => una('inactivos', () => inactivos(c.members, c.entries, c.today));

  return (tipo, periodo) => {
    switch (tipo) {
      case 'ingresos': {
        const to = '/admin/ingresos';
        if (periodo === 'hoy') {
          const n = personasDelDia(c.entries, c.today);
          const antes = personasDelDia(c.entries, haceUnaSemana(c.today));
          return {
            kind: 'kpi',
            num: String(n),
            sub: `${antes} el ${nombreDia(haceUnaSemana(c.today))} pasado`,
            barras: porHora(okHoy().map((e) => e.at)).barras,
            desde: okHoy().length ? Math.min(...okHoy().map((e) => horaDe(e.at))) : undefined,
            fuera: fueraDeHorario(horaActual),
            to,
          };
        }
        const dd = diasDelPeriodo(periodo, c.today);
        const n = sumaDias(visitas(), dd);
        if (periodo === 'semana') {
          const antes = sumaDias(visitas(), diasDelPeriodo('semana', addDays(c.today, -7)));
          const valores = dd.map((d) => visitas().get(d) ?? 0);
          return {
            kind: 'kpi',
            num: String(n),
            sub: `${antes} la semana pasada`,
            barras: barrasDe(
              valores,
              dd.map((d) => INICIAL_DIA[diaSemana(d)]),
              valores.length - 1,
            ),
            to,
          };
        }
        const s = porSemanas(dd, visitas());
        return {
          kind: 'kpi',
          num: String(n),
          sub: `${Math.round(n / dd.length)} por día en promedio`,
          barras: barrasDe(s.valores, s.etiquetas, s.valores.length - 1),
          to,
        };
      }

      case 'adentro': {
        const nombres = c.gente.map((p) => primerNombre(p));
        return {
          kind: 'kpi',
          num: c.entrenando === null ? '–' : String(c.entrenando),
          sub: nombresAdentro(nombres),
          filas: c.gente.map((p) => ({
            b: p.name,
            c: `entró ${fmtTime(p.since)}`,
            tono: 'ok' as const,
            to: ficha(p.dni, byDni.has(p.dni)),
          })),
          vacio: 'Nadie entrenando en este momento',
          fuera: fueraDeHorario(horaActual),
          to: '/admin/ingresos',
        };
      }

      case 'activos':
        return {
          kind: 'kpi',
          num: String(resumen().activos),
          sub: `${resumen().porVencer} por vencer`,
          subTono: resumen().porVencer ? 'warn' : undefined,
          altas: altasRecientes(c.members, c.today, 30),
          total: c.members.length,
          filas: porVencer().map(({ m, s }) => ({ b: m.name, d: dias(s.days), tono: 'warn' as const, to: ficha(m.dni, true) })),
          vacio: 'Nadie por vencer',
          to: '/admin/alumnos',
        };

      case 'recaudacion': {
        const to = '/admin/caja';
        if (periodo === 'hoy') {
          const ps = pagosDe([c.today]);
          const ops = operaciones(ps).length;
          const h = porHora(
            ps.map((p) => p.at),
            ps.map((p) => p.amount),
          );
          return {
            kind: 'kpi',
            num: c.plata(sumaDias(montos(), [c.today])),
            sub: `${ops} ${ops === 1 ? 'pago' : 'pagos'}`,
            barras: h.barras,
            to,
          };
        }
        const dd = diasDelPeriodo(periodo, c.today);
        const n = sumaDias(montos(), dd);
        const ops = operaciones(pagosDe(dd)).length;
        if (periodo === 'semana') {
          const antes = sumaDias(montos(), diasDelPeriodo('semana', addDays(c.today, -7)));
          const valores = dd.map((d) => montos().get(d) ?? 0);
          return {
            kind: 'kpi',
            num: c.plata(n),
            sub: `${c.plata(antes)} la semana pasada`,
            barras: barrasDe(
              valores,
              dd.map((d) => INICIAL_DIA[diaSemana(d)]),
              valores.length - 1,
            ),
            to,
          };
        }
        const s = porSemanas(dd, montos());
        return {
          kind: 'kpi',
          num: c.plata(n),
          sub: `${ops} ${ops === 1 ? 'pago' : 'pagos'} este mes`,
          barras: barrasDe(s.valores, s.etiquetas, s.valores.length - 1),
          to,
        };
      }

      case 'pagosHoy': {
        // «Últimos pagos»: los cobros más recientes, de hoy o de días anteriores (el id queda por los diseños ya guardados).
        const ops = operaciones(c.payments).sort((a, b) => b.at - a.at);
        const ultimo = ops[0];
        const dia = (at: number) => (dayKey(at) === c.today ? fmtTime(at) : fmtWhen(at, c.today));
        return {
          kind: 'list',
          num: ultimo ? c.plata(ultimo.total) : '—',
          sub: ultimo ? (ultimo.dni ? (byDni.get(ultimo.dni)?.name ?? ultimo.dni) : sinDni(Boolean(ultimo.plan))) : 'Todavía no hay cobros',
          filas: ops.slice(0, 20).map((o) => ({
            a: dia(o.at),
            b: o.dni ? (byDni.get(o.dni)?.name ?? o.dni) : sinDni(Boolean(o.plan)),
            c: `${o.plan ? (PLANS[o.plan]?.short ?? o.plan) : 'Productos'} · ${o.parts.length > 1 ? 'Mixto' : (METHODS[o.parts[0].method as MethodId]?.label ?? o.parts[0].method)}`,
            d: c.plata(o.total),
            to: o.dni ? ficha(o.dni, byDni.has(o.dni)) : '/admin/caja/cobros',
          })),
          vacio: 'Todavía no hay cobros',
          to: '/admin/caja/cobros',
        };
      }

      case 'vencidas':
        return {
          kind: 'kpi',
          num: String(vencidas().length),
          numTono: vencidas().length ? 'no' : undefined,
          sub: `${c.plata(aCobrar(c.members, c.today, c.precios))} a cobrar`,
          monto: c.plata(aCobrar(c.members, c.today, c.precios)),
          filas: vencidas().map(({ m, s }) => ({ b: m.name, d: `${s.days} d`, tono: 'no' as const, to: ficha(m.dni, true) })),
          vacio: 'No hay cuotas vencidas',
          to: '/admin/alumnos?f=vencidas',
        };

      case 'porVencer':
        return {
          kind: 'kpi',
          num: String(porVencer().length),
          numTono: porVencer().length ? 'warn' : undefined,
          sub: 'en los próximos 7 días',
          filas: porVencer().map(({ m, s }) => ({ b: m.name, d: dias(s.days), tono: 'warn' as const, to: ficha(m.dni, true) })),
          vacio: 'Nadie vence en los próximos días',
          to: '/admin/alumnos?f=por-vencer',
        };

      case 'paraCobrar': {
        const lista = una('paraCobrar', () => paraCobrar(c.members, c.today));
        return {
          kind: 'kpi',
          num: String(lista.length),
          numTono: lista.length ? 'warn' : undefined,
          sub: 'vencen hoy o vencieron ayer',
          filas: lista.map(({ m, vencida }) => ({
            b: m.name,
            c: vencida ? 'venció ayer' : 'vence hoy',
            tono: vencida ? ('no' as const) : ('warn' as const),
            cobrar: m.dni,
            to: ficha(m.dni, true),
          })),
          vacio: 'Nadie vence hoy',
          to: '/admin/alumnos?f=vencidas',
        };
      }

      case 'ultimos': {
        const vivos = ingresosEnVivo(c.entries, c.workouts ?? [], c.nowMs);
        return {
          kind: 'list',
          num: String(vivos.length),
          sub: 'en las últimas 2 h',
          total: personasDelDia(c.entries, c.today),
          fuera: fueraDeHorario(horaActual),
          filas: vivos.map((e) => {
            const m = byDni.get(e.dni);
            const { estado, label } = estadoIngreso(e, m, c.today);
            return {
              a: fmtTime(e.at),
              b: m?.name ?? `DNI ${fmtDni(e.dni)}`,
              c: label,
              tono: estado,
              ini: m ? initials(m.name) : null,
              det: m ? `${PLANS[m.plan]?.short ?? m.plan} · DNI ${fmtDni(m.dni)}` : 'Probó en la puerta',
              resultado: e.result,
              to: ficha(e.dni, !!m),
            };
          }),
          vacio: 'Nadie entró en las últimas 2 horas',
          to: '/admin/ingresos',
        };
      }

      case 'alertas': {
        const v = vencidas().length;
        const p = porVencer().length;
        const i = inact().length;
        return {
          kind: 'list',
          num: String(v + p + i),
          numTono: v + p + i ? 'no' : undefined,
          sub: 'alertas activas',
          filas: [
            { b: 'Cuotas vencidas', d: String(v), tono: 'no', to: '/admin/alumnos?f=vencidas' },
            { b: 'Vencen en 7 días', d: String(p), tono: 'warn', to: '/admin/alumnos?f=por-vencer' },
            { b: 'Inactivos +14 días', d: String(i), tono: 'warn', to: '/admin/alumnos' },
          ],
          to: '/admin/alumnos',
        };
      }

      case 'asistencia': {
        const to = '/admin/estadisticas';
        if (periodo === 'hoy') {
          const hoy = porHora(okHoy().map((e) => e.at));
          const est = promedioPorHora(
            c.entries.filter((e) => e.result === 'ok').map((e) => e.at),
            c.today,
            hoy.horas,
          );
          const valores = hoy.horas.map((h, i) => (h > horaActual ? (est?.[i] ?? 0) : hoy.valores[i]));
          const actual = hoy.horas.indexOf(horaActual);
          const pico = horaPico(valores, hoy.horas);
          return {
            kind: 'chart',
            num: pico === null ? '–' : `${pico} h`,
            sub: est && pico !== null && pico > horaActual ? 'pico esperado' : 'hora pico',
            horas: hoy.horas,
            fuera: fueraDeHorario(horaActual),
            barras: barrasDe(
              valores,
              hoy.horas.map((h) => (h % 2 === 1 ? String(h) : '')),
              actual < 0 ? hoy.horas.length : actual,
            ),
            to,
          };
        }
        const dd = diasDelPeriodo(periodo, c.today);
        if (periodo === 'semana') {
          const valores = dd.map((d) => visitas().get(d) ?? 0);
          const max = Math.max(...valores);
          const i = max > 0 ? valores.indexOf(max) : -1;
          return {
            kind: 'chart',
            num: i < 0 ? '–' : NOMBRE_DIA_CORTO[diaSemana(dd[i])],
            sub: 'día con más gente',
            barras: barrasDe(
              valores,
              dd.map((d) => INICIAL_DIA[diaSemana(d)]),
              valores.length - 1,
            ),
            to,
          };
        }
        const s = porSemanas(dd, visitas());
        const max = Math.max(...s.valores);
        const i = max > 0 ? s.valores.indexOf(max) : -1;
        return {
          kind: 'chart',
          num: i < 0 ? '–' : `Sem ${i + 1}`,
          sub: 'semana con más gente',
          barras: barrasDe(s.valores, s.etiquetas, s.valores.length - 1),
          to,
        };
      }

      case 'inactivos':
        return {
          kind: 'kpi',
          num: String(inact().length),
          numTono: inact().length ? 'warn' : undefined,
          sub: '+14 días sin venir',
          filas: inact().map(({ m, dias: d }) => ({ b: m.name, d: d === null ? '+31 d' : `${d} d`, to: ficha(m.dni, true) })),
          vacio: 'Todos vinieron en las últimas 2 semanas',
          to: '/admin/alumnos',
        };

      case 'nuevos':
        return {
          kind: 'kpi',
          num: String(altasRecientes(c.members, c.today, 30)),
          sub: 'en los últimos 30 días',
          filas: alumnosNuevos(c.members, 12).map((m) => ({
            b: m.name,
            c: `${PLANS[m.plan]?.short ?? m.plan} · ${m.joined ? haceCuanto(m.joined, c.today) : ''}`,
            to: ficha(m.dni, true),
          })),
          vacio: 'Todavía no hay alumnos',
          to: '/admin/alumnos?o=nuevos',
        };

      case 'atajos':
        return { kind: 'btns', num: '' };

      case 'acciones':
        return { kind: 'acciones', num: '' };

      case 'movimientos':
        return {
          kind: 'movs',
          num: '',
          movs: c.caja ? una('movs', () => movimientosDeCaja(c.caja!, (dni) => byDni.get(dni)?.name, c.today)) : undefined,
          vacio: 'Todavía no hay movimientos hoy',
          to: '/admin/caja',
        };
    }
  };
}
