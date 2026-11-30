// Lecturas y escrituras de Caja y Productos. Las tablas solo las lee el administrador (RLS); todo lo que escribe pasa por
// funciones de la base con sus controles (supabase/schema.sql, «Caja y Productos»).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CajaDia, Cobro, Deuda, Gasto, PagoCaja, Periodo, Producto, Retiro } from '../lib/caja';
import { addDays, startOfDayMs } from '../lib/dates';
import { errMsg, fetchAll, supabase } from '../lib/supabase';
import type { MethodId, PlanId } from './types';

const ms = (iso: string) => new Date(iso).getTime();
/** El cliente no tiene los tipos de la base: cada consulta declara la forma de sus filas. */
const filas = <T>(q: unknown) => q as PromiseLike<{ data: T[] | null; error: unknown }>;
/** [desde, hasta) en instantes: del primer minuto de `desde` al primero del día después de `hasta`. */
export const limites = (p: Periodo) => ({
  desde: new Date(startOfDayMs(p.desde)).toISOString(),
  hasta: new Date(startOfDayMs(addDays(p.hasta, 1))).toISOString(),
});

type ItemFila = {
  tipo: 'cuota' | 'producto';
  plan: PlanId | null;
  producto_id: string | null;
  descripcion: string;
  cantidad: number;
  precio_lista: number;
  precio: number;
  motivo: string | null;
};
type CobroFila = {
  id: string;
  dni: string | null;
  fecha: string;
  total: number;
  registrado_por: string | null;
  anulado_en: string | null;
  anulado_por: string | null;
  motivo_anulacion: string | null;
  comprobante?: string | null;
  cobro_items: ItemFila[] | null;
  pagos: { id: string; monto: number; medio: MethodId; fecha: string; anulado: boolean; grupo: string | null }[] | null;
};
const anulacion = (r: { anulado_en: string | null; anulado_por: string | null; motivo_anulacion: string | null }) =>
  r.anulado_en ? { at: ms(r.anulado_en), motivo: r.motivo_anulacion ?? '', por: r.anulado_por } : null;
const toCobro = (r: CobroFila): Cobro => ({
  id: r.id,
  dni: r.dni,
  at: ms(r.fecha),
  total: r.total,
  por: r.registrado_por,
  anulado: anulacion(r),
  ...(r.comprobante ? { comprobante: r.comprobante } : {}),
  items: (r.cobro_items ?? []).map((i) => ({
    tipo: i.tipo,
    plan: i.plan,
    productoId: i.producto_id,
    descripcion: i.descripcion,
    cantidad: i.cantidad,
    precioLista: i.precio_lista,
    precio: i.precio,
    motivo: i.motivo,
  })),
  pagos: (r.pagos ?? [])
    .map((p) => ({
      id: p.id,
      amount: p.monto,
      method: p.medio,
      at: ms(p.fecha),
      anulado: p.anulado,
      ...(p.grupo ? { group: p.grupo } : {}),
    }))
    .sort((a, b) => a.at - b.at),
});
// Con «*» la Caja sigue andando aunque la base todavía no tenga la columna `comprobante` (falta correr schema.sql).
const SEL_COBRO =
  '*,' + 'cobro_items(tipo,plan,producto_id,descripcion,cantidad,precio_lista,precio,motivo),pagos(id,monto,medio,fecha,anulado,grupo)';

type PagoFila = {
  id: string;
  cobro_id: string | null;
  dni: string | null;
  monto: number;
  medio: MethodId;
  plan: PlanId | null;
  fecha: string;
  grupo: string | null;
  anulado: boolean;
  registrado_por: string | null;
  cobros: { fecha: string } | null;
};
const toPago = (p: PagoFila): PagoCaja => ({
  id: p.id,
  cobroId: p.cobro_id,
  dni: p.dni,
  amount: p.monto,
  method: p.medio,
  plan: p.plan,
  at: ms(p.fecha),
  ...(p.grupo ? { group: p.grupo } : {}),
  anulado: p.anulado,
  cobroAt: p.cobros ? ms(p.cobros.fecha) : null,
  por: p.registrado_por,
});

type GastoFila = {
  id: string;
  fecha: string;
  descripcion: string;
  categoria: string;
  medio: MethodId;
  monto: number;
  registrado_por: string | null;
  creado: string;
  anulado_en: string | null;
  anulado_por: string | null;
  motivo_anulacion: string | null;
  comprobante?: string | null;
};
const toGasto = (g: GastoFila): Gasto => ({
  ...(g.comprobante ? { comprobante: g.comprobante } : {}),
  id: g.id,
  fecha: g.fecha,
  descripcion: g.descripcion,
  categoria: g.categoria,
  method: g.medio,
  monto: g.monto,
  por: g.registrado_por,
  creado: ms(g.creado),
  anulado: anulacion(g),
});

type RetiroFila = {
  id: string;
  fecha: string;
  monto: number;
  motivo: string;
  quien: string;
  registrado_por: string | null;
  anulado_en: string | null;
  anulado_por: string | null;
  motivo_anulacion: string | null;
};
const toRetiro = (r: RetiroFila): Retiro => ({
  id: r.id,
  at: ms(r.fecha),
  monto: r.monto,
  motivo: r.motivo,
  quien: r.quien,
  por: r.registrado_por,
  anulado: anulacion(r),
});

type CajaFila = {
  dia: string;
  fondo: number;
  abierta_en: string | null;
  abierta_por: string | null;
  cerrada_en: string | null;
  cerrada_por: string | null;
  contado: number | null;
  observacion: string | null;
  esperado_al_cerrar: number | null;
  ef_cobros: number;
  n_ef_cobros: number;
  ef_gastos: number;
  n_ef_gastos: number;
  retiros: number;
  n_retiros: number;
  transferencias: number;
  n_transferencias: number;
  mercadopago: number;
  n_mercadopago: number;
  esperado: number;
};
const toCaja = (c: CajaFila): CajaDia => ({
  dia: c.dia,
  fondo: c.fondo,
  abiertaEn: c.abierta_en ? ms(c.abierta_en) : null,
  abiertaPor: c.abierta_por,
  cerradaEn: c.cerrada_en ? ms(c.cerrada_en) : null,
  cerradaPor: c.cerrada_por,
  contado: c.contado,
  observacion: c.observacion,
  esperadoAlCerrar: c.esperado_al_cerrar,
  efCobros: c.ef_cobros,
  nEfCobros: c.n_ef_cobros,
  efGastos: c.ef_gastos,
  nEfGastos: c.n_ef_gastos,
  retiros: c.retiros,
  nRetiros: c.n_retiros,
  transferencias: c.transferencias,
  nTransferencias: c.n_transferencias,
  mercadopago: c.mercadopago,
  nMercadopago: c.n_mercadopago,
  esperado: c.esperado,
});

type CierreFila = {
  dia: string;
  fondo: number;
  abierta_en: string | null;
  cerrada_en: string | null;
  cerrada_por: string | null;
  esperado: number | null;
  contado: number | null;
  observacion: string | null;
  cajas_reaperturas:
    | {
        motivo: string;
        reabierta_en: string;
        reabierta_por: string | null;
        esperado_anterior: number | null;
        contado_anterior: number | null;
      }[]
    | null;
};
export type Reapertura = { at: number; motivo: string; por: string | null; esperado: number | null; contado: number | null };
export type Cierre = {
  dia: string;
  fondo: number;
  abierta: boolean;
  cerradaEn: number | null;
  cerradaPor: string | null;
  esperado: number | null;
  contado: number | null;
  observacion: string | null;
  /** De la más nueva a la más vieja. */
  reaperturas: Reapertura[];
};
const toCierre = (c: CierreFila): Cierre => ({
  dia: c.dia,
  fondo: c.fondo,
  abierta: Boolean(c.abierta_en),
  cerradaEn: c.cerrada_en ? ms(c.cerrada_en) : null,
  cerradaPor: c.cerrada_por,
  esperado: c.esperado,
  contado: c.contado,
  observacion: c.observacion,
  reaperturas: (c.cajas_reaperturas ?? [])
    .map((r) => ({
      at: ms(r.reabierta_en),
      motivo: r.motivo,
      por: r.reabierta_por,
      esperado: r.esperado_anterior,
      contado: r.contado_anterior,
    }))
    .sort((a, b) => b.at - a.at),
});

export type DatosCaja = {
  /** Los creados en el período: de acá sale «Generado». */
  cobros: Cobro[];
  /** Cobros de antes del período con algún pago en el período. */
  cobrosAnteriores: Cobro[];
  pagos: PagoCaja[];
  gastos: Gasto[];
  retiros: Retiro[];
  deudas: Deuda[];
  hoy: CajaDia;
  /** Caja del día sin cerrar más reciente, si hay (no depende del período). */
  sinCerrar: CajaDia | null;
  /** Días anteriores a hoy sin cierre, del más reciente al más viejo, con el efectivo esperado de cada uno. */
  diasSinCerrar: { dia: string; abierta: boolean; esperado: number }[];
  cierres: Cierre[];
  /** usuario → nombre (para «cargado por»). */
  personal: Map<string, string>;
};

export async function rpcDeudas(dni?: string): Promise<Deuda[]> {
  const { data, error } = await supabase.rpc('deudas', dni ? { p_dni: dni } : {});
  if (error) throw new Error(errMsg(error));
  return (
    (data ?? []) as { cobro_id: string; dni: string; fecha: string; concepto: string; total: number; pagado: number; saldo: number }[]
  ).map((d) => ({
    cobroId: d.cobro_id,
    dni: d.dni,
    at: ms(d.fecha),
    concepto: d.concepto ?? '',
    total: d.total,
    pagado: d.pagado,
    saldo: d.saldo,
  }));
}

export async function rpcCaja(dia?: string): Promise<CajaDia> {
  const { data, error } = await supabase.rpc('caja_resumen', dia ? { p_dia: dia } : {});
  if (error) throw new Error(errMsg(error));
  return toCaja(data as CajaFila);
}

async function rpcDiasSinCerrar(): Promise<DatosCaja['diasSinCerrar']> {
  const { data, error } = await supabase.rpc('dias_sin_cerrar');
  if (error) throw new Error(errMsg(error));
  return (data ?? []) as DatosCaja['diasSinCerrar'];
}

/** Cobros por id, en tandas para no pasarse del largo de la URL. */
async function cobrosPorId(ids: string[]): Promise<CobroFila[]> {
  const TANDA = 100;
  const tandas = Array.from({ length: Math.ceil(ids.length / TANDA) }, (_, i) => ids.slice(i * TANDA, (i + 1) * TANDA));
  const res = await Promise.all(
    tandas.map(async (t) => {
      const { data, error } = await filas<CobroFila>(supabase.from('cobros').select(SEL_COBRO).in('id', t));
      if (error) throw error;
      return data ?? [];
    }),
  );
  return res.flat();
}

async function cargar(p: Periodo, hoy: string): Promise<DatosCaja> {
  const { desde, hasta } = limites(p);
  const [cobros, pagos, gastos, retiros, deudas, caja, cajas, diasSinCerrar, personal] = await Promise.all([
    fetchAll<CobroFila>((a, b) =>
      filas<CobroFila>(
        supabase
          .from('cobros')
          .select(SEL_COBRO)
          .gte('fecha', desde)
          .lt('fecha', hasta)
          .order('fecha', { ascending: false })
          .order('id')
          .range(a, b),
      ),
    ),
    fetchAll<PagoFila>((a, b) =>
      filas<PagoFila>(
        supabase
          .from('pagos')
          .select('id,cobro_id,dni,monto,medio,plan,fecha,grupo,anulado,registrado_por,cobros(fecha)')
          .gte('fecha', desde)
          .lt('fecha', hasta)
          .order('fecha')
          .order('id')
          .range(a, b),
      ),
    ),
    fetchAll<GastoFila>((a, b) =>
      supabase
        .from('gastos')
        .select('*')
        .gte('fecha', p.desde)
        .lte('fecha', p.hasta)
        .order('fecha', { ascending: false })
        .order('creado', { ascending: false })
        .order('id')
        .range(a, b),
    ),
    fetchAll<RetiroFila>((a, b) =>
      supabase
        .from('retiros')
        .select('id,fecha,monto,motivo,quien,registrado_por,anulado_en,anulado_por,motivo_anulacion')
        .gte('fecha', desde)
        .lt('fecha', hasta)
        .order('fecha', { ascending: false })
        .order('id')
        .range(a, b),
    ),
    rpcDeudas(),
    rpcCaja(hoy),
    fetchAll<CierreFila>((a, b) =>
      filas<CierreFila>(
        supabase
          .from('cajas')
          .select(
            'dia,fondo,abierta_en,cerrada_en,cerrada_por,esperado,contado,observacion,' +
              'cajas_reaperturas(motivo,reabierta_en,reabierta_por,esperado_anterior,contado_anterior)',
          )
          .gte('dia', p.desde)
          .lte('dia', p.hasta)
          .order('dia', { ascending: false })
          .range(a, b),
      ),
    ),
    rpcDiasSinCerrar(),
    supabase.from('personal').select('usuario_id,nombre'),
  ]);
  const inicio = ms(desde);
  const idsAnteriores = [...new Set(pagos.flatMap((x) => (x.cobro_id && x.cobros && ms(x.cobros.fecha) < inicio ? [x.cobro_id] : [])))];
  const [cobrosAnteriores, sinCerrar] = await Promise.all([
    cobrosPorId(idsAnteriores),
    diasSinCerrar.length ? rpcCaja(diasSinCerrar[0].dia) : null,
  ]);
  return {
    cobros: cobros.map(toCobro),
    cobrosAnteriores: cobrosAnteriores.map(toCobro),
    pagos: pagos.map(toPago),
    gastos: gastos.map(toGasto),
    retiros: retiros.map(toRetiro),
    deudas,
    hoy: caja,
    sinCerrar,
    diasSinCerrar,
    cierres: cajas.map(toCierre),
    personal: new Map(((personal.data ?? []) as { usuario_id: string; nombre: string }[]).map((x) => [x.usuario_id, x.nombre])),
  };
}

/**
 * Datos de la Caja para el período. `version` cambia cuando alguien cobra, gasta o cierra: se vuelve a cargar.
 * Mientras carga se siguen mostrando los datos anteriores (no parpadea).
 */
export function useDatosCaja(p: Periodo, hoy: string, version: number, activo = true) {
  const [datos, setDatos] = useState<DatosCaja | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const pedido = useRef(0);
  const traer = useCallback(
    async (silencioso: boolean) => {
      if (!activo) return;
      const n = ++pedido.current;
      if (!silencioso) setCargando(true);
      try {
        const d = await cargar(p, hoy);
        if (n === pedido.current) {
          setDatos(d);
          setError(null);
        }
      } catch (e) {
        // El error se expone siempre, aunque haya datos anteriores (que se siguen mostrando).
        if (n === pedido.current) setError(errMsg(e));
      } finally {
        if (n === pedido.current) setCargando(false);
      }
    },
    [p, hoy, activo],
  );
  const recargar = useCallback(() => traer(false), [traer]);
  /** Recarga sin pasar a «cargando» (para el polling: no parpadea). */
  const recargarSilencioso = useCallback(() => traer(true), [traer]);
  useEffect(() => {
    void recargar();
  }, [recargar, version]);
  return { datos, error, cargando: activo && cargando, recargar, recargarSilencioso };
}

// ─── Escrituras ─────────────────────────────────────────────────────────────
async function llamar<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(errMsg(error));
  return data as T;
}

export type PedidoCobro = {
  dni?: string;
  cuota?: { plan: PlanId; precio: number; motivo?: string };
  productos?: { id: string; cantidad: number }[];
  deudas?: string[];
  pagos: { medio: MethodId; monto: number }[];
};
export const cobrar = (p: PedidoCobro) =>
  llamar<{ cobro_id: string | null; total: number; pagado: number; debe: number }>('cobrar', { p_datos: p });
export const anularCobro = (id: string, motivo: string) => llamar('anular_cobro', { p_cobro: id, p_motivo: motivo });
export const registrarGasto = (g: { monto: number; descripcion: string; categoria: string | null; medio: MethodId; fecha: string }) =>
  llamar<string>('registrar_gasto', {
    p_monto: g.monto,
    p_descripcion: g.descripcion,
    p_categoria: g.categoria,
    p_medio: g.medio,
    p_fecha: g.fecha,
  });
export const registrarRetiro = (r: { monto: number; motivo: string; quien: string }) =>
  llamar('registrar_retiro', { p_monto: r.monto, p_motivo: r.motivo, p_quien: r.quien });
export const abrirCaja = (fondo: number) => llamar('abrir_caja', { p_fondo: fondo });
export const cerrarCaja = (dia: string, contado: number, observacion: string) =>
  llamar<{ esperado: number; contado: number; diferencia: number }>('cerrar_caja', {
    p_dia: dia,
    p_contado: contado,
    p_observacion: observacion || null,
  });
export const reabrirCaja = (dia: string, motivo: string) => llamar('reabrir_caja', { p_dia: dia, p_motivo: motivo });
export const anularGasto = (id: string, motivo: string) => llamar('anular_gasto', { p_id: id, p_motivo: motivo });
export const anularRetiro = (id: string, motivo: string) => llamar('anular_retiro', { p_id: id, p_motivo: motivo });

// ─── Productos ──────────────────────────────────────────────────────────────
type ProductoFila = { id: string; nombre: string; precio: number; stock: number; stock_minimo: number; activo?: boolean };
const toProducto = (p: ProductoFila): Producto => ({
  id: p.id,
  nombre: p.nombre,
  precio: p.precio,
  stock: p.stock,
  stockMinimo: p.stock_minimo,
  activo: p.activo ?? true,
});

/** Para el modal de cobro: productos activos con precio y stock (administrador y entrenadores con permiso). */
export async function productosParaVender(): Promise<Producto[]> {
  return (await llamar<ProductoFila[]>('listar_productos', {})).map(toProducto);
}

/** Todos los productos, activos e inactivos (solo el administrador). */
export async function todosLosProductos(): Promise<Producto[]> {
  const filas = await fetchAll<ProductoFila>((a, b) =>
    supabase.from('productos').select('id,nombre,precio,stock,stock_minimo,activo').order('nombre').range(a, b),
  );
  return filas.map(toProducto);
}

export type MovimientoStock = {
  id: string;
  at: number;
  tipo: 'alta' | 'venta' | 'reposicion' | 'ajuste' | 'anulacion';
  cantidad: number;
  costo: number | null;
  motivo: string | null;
  cobroId: string | null;
  por: string | null;
};
export async function movimientosDe(productoId: string): Promise<MovimientoStock[]> {
  const { data, error } = await supabase
    .from('movimientos_stock')
    .select('id,fecha,tipo,cantidad,costo,motivo,cobro_id,registrado_por')
    .eq('producto_id', productoId)
    .order('fecha', { ascending: false })
    .limit(40);
  if (error) throw new Error(errMsg(error));
  return (
    (data ?? []) as {
      id: string;
      fecha: string;
      tipo: MovimientoStock['tipo'];
      cantidad: number;
      costo: number | null;
      motivo: string | null;
      cobro_id: string | null;
      registrado_por: string | null;
    }[]
  ).map((m) => ({
    id: m.id,
    at: ms(m.fecha),
    tipo: m.tipo,
    cantidad: m.cantidad,
    costo: m.costo,
    motivo: m.motivo,
    cobroId: m.cobro_id,
    por: m.registrado_por,
  }));
}

export const guardarProducto = (p: {
  id?: string;
  nombre: string;
  precio: number;
  stockMinimo: number;
  activo: boolean;
  stockInicial?: number;
}) =>
  llamar<string>('producto_guardar', {
    p_id: p.id ?? null,
    p_nombre: p.nombre,
    p_precio: p.precio,
    p_stock_minimo: p.stockMinimo,
    p_activo: p.activo,
    p_stock_inicial: p.stockInicial ?? 0,
  });
export const reponerProducto = (id: string, cantidad: number, costo: number | null, comoGasto: boolean, medio: MethodId) =>
  llamar('producto_reponer', { p_id: id, p_cantidad: cantidad, p_costo: costo, p_como_gasto: comoGasto, p_medio: medio });
export const ajustarProducto = (id: string, cantidad: number, motivo: 'rotura' | 'vencimiento' | 'conteo', nota: string) =>
  llamar('producto_ajustar', { p_id: id, p_cantidad: cantidad, p_motivo: motivo, p_nota: nota || null });
