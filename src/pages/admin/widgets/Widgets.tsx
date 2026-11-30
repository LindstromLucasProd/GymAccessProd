import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import {
  IconAlert,
  IconBell,
  IconCash,
  IconChart,
  IconChevronRight,
  IconClock,
  IconLogIn,
  IconPackage,
  IconReceipt,
  IconRefresh,
  IconSearch,
  IconUnlock,
  IconUser,
  IconUserPlus,
  IconUserX,
  IconUsers,
  IconZap,
  IconActivity,
} from '../../../components/Icons';
import { DoorIcon } from '../AdminLayout';
import { fmtMoney } from '../../../lib/format';
import './inicioWidgets.css';
import {
  VACIO_FILTRO,
  etiquetaIngreso,
  etiquetasEje,
  indicesVisibles,
  textoActivos,
  textoAdentro,
  textoIngresos,
  textoPagos,
  textoPico,
  textoVencidas,
} from '../../../lib/inicioVista';
import type { DatosWidget, Fila, FiltroMovimiento, Movimiento, Tono } from '../../../lib/widgetDatos';
import { CATALOGO, PERIODOS, tamanoVisual, type Atajo, type Tam, type TipoWidget, type Widget } from '../../../lib/widgets';

type IconoProps = { size?: number; sw?: number };
type Icono = (p: IconoProps) => ReactNode;

/** Ícono de cada widget. */
export const ICONO: Record<TipoWidget, Icono> = {
  ingresos: IconLogIn,
  adentro: IconUsers,
  ultimos: IconActivity,
  asistencia: IconChart,
  recaudacion: IconCash,
  pagosHoy: IconCash,
  vencidas: IconAlert,
  porVencer: IconClock,
  paraCobrar: IconCash,
  activos: IconUser,
  nuevos: IconUserPlus,
  inactivos: IconUserX,
  alertas: IconBell,
  atajos: IconZap,
  acciones: IconZap,
  movimientos: IconCash,
};

export type AccionAtajo = { label: string; icono: Icono; run: () => void; primario?: boolean };
export type Acciones = Record<Atajo, AccionAtajo>;

/** Cómo se llama y se ve cada atajo (lo que hace lo define el Inicio). */
export const ATAJO_INFO: Record<Atajo, { label: string; icono: Icono; primario?: boolean }> = {
  pago: { label: 'Registrar cobro', icono: IconCash, primario: true },
  nuevo: { label: 'Nuevo alumno', icono: IconUserPlus, primario: true },
  manual: { label: 'Ingreso manual', icono: DoorIcon },
  puerta: { label: 'Abrir puerta', icono: DoorIcon },
  buscar: { label: 'Buscar alumno', icono: IconSearch },
  cobros: { label: 'Ver cobros', icono: IconCash },
};

const tono = (t?: Tono) => (t ? ` is-${t}` : '');

/** Cuántos botones entran en cada tamaño de widget de atajos. */
const BOTONES_POR_TAMANO = { S: 1, M: 2, L: 4, W: 4 } as const;

/** Tamaño del número grande según el tamaño del widget y cuántos caracteres tiene. */
export function tamanoNumero(size: Tam, texto: string): number {
  const n = texto.length;
  if (size === 'S') return n > 5 ? 40 : 54;
  if (size === 'M') return n > 7 ? 44 : 50;
  if (size === 'L') return n > 7 ? 60 : 76;
  return 58;
}

function FilaItem({
  f,
  tipo,
  interactivo,
  onCobrar,
}: {
  f: Fila;
  tipo: 'lista' | 'detalle';
  interactivo: boolean;
  onCobrar?: (dni: string) => void;
}) {
  const contenido = (
    <>
      {f.tono && <i className={`wg-dot${tono(f.tono)}`} aria-hidden="true" />}
      {f.a && <span className="wg-fila-a">{f.a}</span>}
      <span className="wg-fila-txt">
        <span className="ellipsis">{f.b}</span>
        {f.c && <small className={`ellipsis${tono(f.tono)}`}>{f.c}</small>}
      </span>
      {f.d && <span className={`wg-fila-d${tono(f.tono)}`}>{f.d}</span>}
    </>
  );
  const clase = `wg-fila${tipo === 'detalle' ? ' is-detalle' : ''}${f.tenue ? ' is-tenue' : ''}`;
  if (interactivo && f.cobrar && onCobrar) {
    return (
      <div className={clase}>
        <Link to={f.to ?? '/admin/alumnos'} className="wg-fila-link">
          {contenido}
        </Link>
        <button
          type="button"
          className="btn btn-ghost wg-cobrar"
          onClick={() => onCobrar(f.cobrar!)}
          aria-label={`Cobrar a ${f.b}`}
          title="Cobrar"
        >
          <IconCash size={18} sw={2.4} />
        </button>
      </div>
    );
  }
  if (interactivo && f.to) {
    return (
      <Link to={f.to} className={`${clase} wg-fila-link`}>
        {contenido}
      </Link>
    );
  }
  return <div className={clase}>{contenido}</div>;
}

function BarrasDe({ datos, etiquetas, titulo }: { datos: DatosWidget; etiquetas: boolean; titulo: string }) {
  return (
    <div className="wg-barras-wrap">
      <div className="wg-barras" role="img" aria-label={`${titulo}: gráfico de barras`}>
        {datos.barras?.map((b, i) => (
          <div key={i} className="wg-barra-col">
            {etiquetas && <span className={`wg-barra-n${b.estado === 'actual' ? ' is-actual' : ''}`}>{b.v}</span>}
            <div className={`wg-barra is-${b.estado}`} style={{ height: `${b.pct}%` }} />
          </div>
        ))}
      </div>
      {etiquetas && (
        <div className="wg-barras-x" aria-hidden="true">
          {datos.barras?.map((b, i) => <span key={i}>{b.lbl}</span>)}
        </div>
      )}
    </div>
  );
}

/**
 * El contenido de un widget: encabezado y cuerpo según su tipo y su tamaño.
 * Lo usan el Inicio (con enlaces y botones que andan) y el editor (`interactivo = false`: solo se ve).
 */
function CuerpoGenerico({
  widget,
  datos,
  acciones,
  onCobrar,
  ojo,
  interactivo = true,
  cargando = false,
}: {
  widget: Widget;
  datos: DatosWidget;
  acciones?: Acciones;
  onCobrar?: (dni: string) => void;
  /** Botón de ocultar montos (solo en widgets con plata). */
  ojo?: ReactNode;
  interactivo?: boolean;
  /** Todavía no llegaron los datos: se muestra un esqueleto en vez de ceros o de «no hay nada». Los atajos no dependen de datos. */
  cargando?: boolean;
}) {
  const info = CATALOGO[widget.type];
  const Ico = ICONO[widget.type];
  const sz = tamanoVisual(widget.w, widget.h);
  // Alto disponible de la tarjeta (filas de 160 px con 16 de separación) → cuántas filas de lista entran.
  const alto = widget.h * 176 - 16;
  const S = sz === 'S';
  const W = sz === 'W';
  let kind = datos.kind;
  if (S && (kind === 'list' || kind === 'chart')) kind = 'kpi';
  const periodo = widget.period ? PERIODOS.find((p) => p.id === widget.period)?.label : undefined;
  const filasN = Math.max(1, Math.floor((alto - 56) / 48));
  const filasDetalle = Math.max(1, Math.min(8, Math.floor((alto - 160) / 50)));
  const detalle = (sz === 'L' || W) && kind === 'kpi' ? (datos.barras ? 'barras' : datos.filas ? 'filas' : null) : null;
  const botones = (widget.btns ?? []).slice(0, BOTONES_POR_TAMANO[sz]);
  const fs = tamanoNumero(sz, datos.num);

  if (cargando && kind !== 'btns') {
    return (
      <>
        <header className="wg-head">
          <Ico size={18} sw={2.2} />
          <span className="wg-label">{info.nombre}</span>
          {periodo && <span className="wg-periodo">{periodo}</span>}
        </header>
        <div className="wg-esq" role="status" aria-busy="true" aria-label={`Cargando ${info.nombre}`}>
          {kind === 'kpi' && (
            <>
              <span className="esq esq-num" />
              <span className="esq esq-sub" />
            </>
          )}
          {kind === 'chart' && <span className="esq esq-grafico" />}
          {kind === 'list' && Array.from({ length: Math.min(5, filasN) }, (_, i) => <span key={i} className="esq esq-fila" />)}
        </div>
      </>
    );
  }

  return (
    <>
      <header className="wg-head">
        <Ico size={18} sw={2.2} />
        <span className="wg-label">{info.nombre}</span>
        {kind === 'chart' && !S && datos.num && (
          <span className="wg-pico">
            <b>{datos.num}</b>
            <small>{datos.sub}</small>
          </span>
        )}
        {periodo && <span className="wg-periodo">{periodo}</span>}
        {ojo}
      </header>

      {kind === 'kpi' && (
        <div className={`wg-kpi${W ? ' is-ancho' : ''}`}>
          <div className="wg-kpi-num">
            <span className={`wg-num${tono(datos.numTono)}`} style={{ ['--fs' as string]: `${fs}px` }}>
              {datos.num}
            </span>
            {!S && datos.sub && <span className={`wg-sub${tono(datos.subTono)}`}>{datos.sub}</span>}
          </div>
          {detalle === 'barras' && <BarrasDe datos={datos} etiquetas={false} titulo={info.nombre} />}
          {detalle === 'filas' && (
            <div className={`wg-filas${W ? ' is-ancho' : ''}`}>
              {(datos.filas ?? []).slice(0, W ? 3 : filasDetalle).map((f, i) => (
                <FilaItem key={i} f={f} tipo="detalle" interactivo={interactivo} onCobrar={onCobrar} />
              ))}
              {!datos.filas?.length && datos.vacio && <span className="wg-vacio">{datos.vacio}</span>}
            </div>
          )}
        </div>
      )}

      {kind === 'list' && (
        <div className={`wg-lista${W ? ' is-ancho' : ''}`}>
          {(datos.filas ?? []).slice(0, W ? 3 : filasN).map((f, i) => (
            <FilaItem key={i} f={f} tipo="lista" interactivo={interactivo} onCobrar={onCobrar} />
          ))}
          {!datos.filas?.length && datos.vacio && <span className="wg-vacio">{datos.vacio}</span>}
        </div>
      )}

      {kind === 'chart' && <BarrasDe datos={datos} etiquetas titulo={info.nombre} />}

      {kind === 'btns' && (
        <div className={`wg-btns is-${sz}`}>
          {acciones &&
            botones.map((k) => {
              const a = acciones[k];
              const Ic = a.icono;
              return (
                <button
                  key={k}
                  type="button"
                  className={`wg-btn${a.primario ? ' is-y' : ''}`}
                  onClick={interactivo ? a.run : undefined}
                  tabIndex={interactivo ? 0 : -1}
                >
                  <span className="wg-btn-ico">
                    <Ic size={20} sw={2.2} />
                  </span>
                  <span className="ellipsis">{a.label}</span>
                </button>
              );
            })}
          {!botones.length && <span className="wg-vacio">Elegí botones desde ⋯</span>}
        </div>
      )}
    </>
  );
}

/* ═══════════ Diseño del Inicio (Claude Design): tarjetas de 160 px, cifras Barlow Condensed, chips y filas de 64 ═══════════ */

/** Lo que el Inicio le pasa a los widgets además de sus datos. En el editor (vista previa) no hay nada de esto. */
export type CtxInicio = {
  /** Cómo se muestra una plata (respeta el ojo de ocultar montos). */
  plata: (n: number) => string;
  /** Mes en curso en minúscula («noviembre»). */
  mes: string;
  /** La carga inicial falló: cada tarjeta avisa y deja reintentar. */
  errorDatos: boolean;
  reintentar: () => void;
  /** `error`: falló la última carga (puede haber datos viejos); `cargada`: ya llegaron datos de Caja alguna vez. */
  caja: { permiso: boolean; cargando: boolean; error: string | null; cargada: boolean; recargar: () => void };
  abrirGasto: () => void;
  /** Hora del último dato si se perdió la conexión; null con conexión. */
  sinConexion: string | null;
};

const CTX_VISTA: CtxInicio = {
  plata: fmtMoney,
  mes: '',
  errorDatos: false,
  reintentar: () => {},
  caja: { permiso: true, cargando: false, error: null, cargada: true, recargar: () => {} },
  abrirGasto: () => {},
  sinConexion: null,
};

type Props = {
  widget: Widget;
  datos: DatosWidget;
  acciones?: Acciones;
  ctx: CtxInicio;
  ojo?: ReactNode;
  interactivo: boolean;
  cargando: boolean;
};

/** Ancho actual de un elemento (para el eje de Asistencia: depende de lo que mide la tarjeta, no de la pantalla). */
function useAncho(ref: RefObject<HTMLElement | null>): number {
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setAncho(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    o.observe(el);
    return () => o.disconnect();
  }, [ref]);
  return ancho;
}

/** Celular (≤ 760 px): una sola columna y listas con sus 5 filas enteras. */
function useCelular(): boolean {
  const [c, setC] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const m = matchMedia('(max-width: 760px)');
    const on = () => setC(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return c;
}

function IconoSinRed({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20h.01" />
      <path d="M8.5 16.43a5 5 0 0 1 7 0" />
      <path d="M5 12.86a10 10 0 0 1 5.17-2.69" />
      <path d="M19 12.86a10 10 0 0 0-2-1.43" />
      <path d="M2 8.82a15 15 0 0 1 4.18-2.65" />
      <path d="M22 8.82a15 15 0 0 0-11.29-3.76" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

/** Encabezado de tarjeta: ícono, título (Barlow 600 15, Texto 2), etiqueta del período y lo que va a la derecha. */
function Cab({
  Ico,
  titulo,
  periodo,
  medio,
  fin,
  alto,
}: {
  Ico: Icono;
  titulo: string;
  periodo?: string;
  medio?: ReactNode;
  fin?: ReactNode;
  alto?: boolean;
}) {
  return (
    <header className={`wi-cab${alto ? ' is-alto' : ''}`}>
      <Ico size={20} sw={1.8} />
      <span className="wi-tit">{titulo}</span>
      {periodo && <span className="wi-tag">{periodo}</span>}
      {medio}
      <span className="wi-fin">{fin}</span>
    </header>
  );
}

const Flecha = () => <IconChevronRight className="wi-flecha" size={20} sw={2} />;

function BotonReintentar({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="wi-btn wi-reintentar" onClick={onClick}>
      <IconRefresh size={20} sw={1.8} />
      Reintentar
    </button>
  );
}

/** Cifra grande (Condensed 700) con su detalle debajo: En el gimnasio, Ingresos, Alumnos activos y Cuotas vencidas. */
function Kpi({ widget, datos, ctx, ojo, cargando, interactivo, acciones }: Props) {
  const t = widget.type;
  const periodo = widget.period ? PERIODOS.find((p) => p.id === widget.period)?.label : undefined;
  const info = CATALOGO[t];
  const Ico = ICONO[t];
  const n = Number(datos.num);
  const fuera = datos.fuera ?? false;
  let detalle: ReactNode = datos.sub;
  let punto = false;
  if (t === 'adentro') detalle = textoAdentro(Number.isFinite(n) ? n : 0, fuera);
  if (t === 'ingresos' && widget.period === 'hoy') detalle = textoIngresos(n, datos.desde, fuera);
  if (t === 'vencidas') {
    detalle = textoVencidas(n, datos.monto);
    punto = n > 0;
  }
  if (t === 'activos') {
    const txt = textoActivos(datos.total ?? 0, datos.altas ?? 0);
    detalle =
      txt ??
      (acciones ? (
        <button
          type="button"
          className="wi-enlace-texto"
          onClick={interactivo ? acciones.nuevo.run : undefined}
          tabIndex={interactivo ? 0 : -1}
        >
          Cargá tu primer alumno
          <IconChevronRight size={18} sw={2} />
        </button>
      ) : (
        'Cargá tu primer alumno'
      ));
  }
  const ojoTarjeta = t === 'vencidas' ? ojo : undefined;

  if (ctx.errorDatos && !cargando) {
    return (
      <>
        <Cab Ico={Ico} titulo={t === 'adentro' ? 'En el gimnasio' : info.nombre} periodo={periodo} />
        <div className="wi-error-fila" role="alert">
          <b>No se pudo cargar</b>
          <BotonReintentar onClick={ctx.reintentar} />
        </div>
      </>
    );
  }
  return (
    <>
      <Cab
        Ico={Ico}
        titulo={t === 'adentro' ? 'En el gimnasio' : info.nombre}
        periodo={periodo}
        fin={
          <>
            {!cargando && ojoTarjeta}
            <Flecha />
          </>
        }
      />
      {cargando ? (
        <div className="wi-kpi" role="status" aria-label={`Cargando ${info.nombre}`}>
          <span className="wi-num is-guion" aria-hidden="true">
            —
          </span>
          <span className="esq wi-esq-det" />
        </div>
      ) : (
        <div className="wi-kpi">
          <div className="wi-cifra">
            <span className="wi-num">{datos.num}</span>
            {punto && <i className="wi-punto" aria-hidden="true" />}
          </div>
          <span className="wi-det">{detalle}</span>
        </div>
      )}
    </>
  );
}

/** Recaudación: la cifra grande, los pagos del mes, el ojo y «Ver caja». */
function Recaudacion({ widget, datos, ctx, ojo, cargando, interactivo }: Props) {
  const periodo = widget.period ? PERIODOS.find((p) => p.id === widget.period)?.label : undefined;
  const sinCobros = !cargando && !datos.num.includes('•') && Number(datos.num.replace(/\D/g, '')) === 0;
  const cuando = widget.period === 'hoy' ? 'hoy' : widget.period === 'semana' ? 'esta semana' : 'este mes';
  const sub = sinCobros ? `Todavía no hay cobros ${cuando}` : textoPagos(datos.sub, ctx.mes);
  const fin = (
    <>
      {!cargando && ojo}
      {datos.to && (
        <Link to={datos.to} className="wi-ver" tabIndex={interactivo ? 0 : -1}>
          Ver caja
          <IconChevronRight size={20} sw={2} />
        </Link>
      )}
    </>
  );
  return (
    <>
      <Cab Ico={ICONO.recaudacion} titulo="Recaudación" periodo={periodo} fin={fin} />
      {ctx.errorDatos && !cargando ? (
        <div className="wi-error-fila" role="alert">
          <b>No se pudo cargar</b>
          <BotonReintentar onClick={ctx.reintentar} />
        </div>
      ) : cargando ? (
        <div className="wi-recau" role="status" aria-label="Cargando Recaudación">
          <span className="wi-num is-guion" aria-hidden="true">
            —
          </span>
          <span className="esq wi-esq-det" />
        </div>
      ) : (
        <div className="wi-recau">
          <span className="wi-num wi-num-recau">{datos.num}</span>
          <span className="wi-det">{sub}</span>
        </div>
      )}
    </>
  );
}

/** Asistencia por hora: barras con su cifra arriba, «Ahora» en amarillo y las horas que faltan rayadas (estimadas). */
function Asistencia({ widget, datos, ctx, cargando }: Props) {
  const periodo = widget.period ? PERIODOS.find((p) => p.id === widget.period)?.label : undefined;
  const graf = useRef<HTMLDivElement>(null);
  const ancho = useAncho(graf);
  const celular = useCelular();
  const barras = datos.barras ?? [];
  const horas = datos.horas;
  const ahora = barras.findIndex((b) => b.estado === 'actual');
  const vis = horas ? indicesVisibles(horas, ahora, celular) : barras.map((_, i) => i);
  const visibles = vis.map((i) => ({ b: barras[i], i }));
  const eje = horas
    ? etiquetasEje(
        vis.map((i) => horas[i]),
        ahora < 0 ? -1 : vis.indexOf(ahora),
        ancho,
        celular,
      )
    : visibles.map(({ b }) => b.lbl || null);
  const hayEstimadas = visibles.some(({ b }) => b.estado === 'futura');
  const sinDatos = !barras.length || barras.every((b) => b.v === 0);
  const pico = datos.num && datos.num !== '–' ? `${textoPico(datos.sub)}: ${datos.num}` : null;
  const leyenda = !!horas && !sinDatos && (
    <span className="wi-leyenda">
      {ahora >= 0 && (
        <span>
          <i className="wi-sw is-ahora" />
          Ahora
        </span>
      )}
      {hayEstimadas && (
        <span>
          <i className="wi-sw is-est" />
          Estimado
        </span>
      )}
    </span>
  );
  const cabSimple = <Cab Ico={ICONO.asistencia} titulo="Asistencia por hora" periodo={periodo} fin={<Flecha />} />;

  if (ctx.errorDatos && !cargando) {
    return (
      <>
        {cabSimple}
        <div className="wi-aviso is-error" role="alert">
          <IconoSinRed size={28} />
          <span className="wi-aviso-txt">
            <b>No pudimos cargar la asistencia</b>
            <span>El resto del inicio sigue andando.</span>
          </span>
          <BotonReintentar onClick={ctx.reintentar} />
        </div>
      </>
    );
  }
  if (cargando) {
    return (
      <>
        {cabSimple}
        <div className="wi-grafico" role="status" aria-label="Cargando Asistencia por hora">
          <div className="wi-barras">
            {PERFIL_ESQUELETO.map((p, i) => (
              <div key={i} className="wi-col">
                <span className="esq wi-barra" style={{ ['--p' as string]: p }} />
              </div>
            ))}
          </div>
          <span className="esq wi-esq-eje" />
        </div>
      </>
    );
  }
  if (sinDatos) {
    return (
      <>
        {cabSimple}
        <div className="wi-aviso">
          <span className="wi-aviso-ico">
            <ICONO.asistencia size={24} sw={1.8} />
          </span>
          <span className="wi-aviso-txt">
            <b>Todavía no hay ingresos para graficar</b>
            <span>Cuando entre la primera persona vas a ver los horarios pico.</span>
          </span>
          <Link to="/admin/puerta" className="wi-btn wi-aviso-btn">
            Ir a Puerta
          </Link>
        </div>
      </>
    );
  }
  return (
    <>
      <header className="wi-cab wi-cab-asis">
        <ICONO.asistencia size={20} sw={1.8} />
        <span className="wi-tit">Asistencia por hora</span>
        {periodo && <span className="wi-tag">{periodo}</span>}
        {pico && <b className="wi-pico">{pico}</b>}
        <span className="wi-fin">
          {leyenda}
          <Flecha />
        </span>
      </header>
      <div className="wi-grafico" ref={graf} role="img" aria-label={`Asistencia por hora${pico ? `. ${pico}` : ''}`}>
        <div className="wi-barras">
          {visibles.map(({ b, i }) => (
            <div key={i} className="wi-col">
              <span className={`wi-bn${b.estado === 'actual' ? ' is-ahora' : ''}`}>
                {b.estado === 'futura' ? (b.v ? `~${b.v}` : '') : b.v}
              </span>
              <span className={`wi-barra is-${b.estado}`} style={{ ['--p' as string]: b.pct / 100 }} />
            </div>
          ))}
        </div>
        <div className="wi-eje" aria-hidden="true">
          {eje.map((l, i) => (
            <span key={i} className={l === 'Ahora' ? 'is-ahora' : ''}>
              {l}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

const PERFIL_ESQUELETO = [0.3, 0.6, 0.8, 0.45, 0.35, 0.3, 0.4, 0.55, 0.35, 0.45, 0.7, 0.8, 0.9, 0.55, 0.4, 0.25];

/** Acciones: «Registrar cobro» (el único amarillo) y debajo «Registrar gasto» y «Nuevo alumno». */
function AccionesCard({ acciones, ctx, interactivo }: Props) {
  if (!acciones) return null;
  const run = (f: () => void) => (interactivo ? f : undefined);
  const tab = interactivo ? 0 : -1;
  if (!ctx.caja.permiso) {
    return (
      <div className="wi-acciones">
        <button type="button" className="wi-btn wi-btn-y" onClick={run(acciones.nuevo.run)} tabIndex={tab}>
          <IconUserPlus size={20} sw={1.8} />
          <span className="ellipsis">Nuevo alumno</span>
        </button>
        <p className="wi-nota">Cobros, gastos y recaudación se ven con permiso de Caja</p>
      </div>
    );
  }
  return (
    <div className="wi-acciones">
      <button type="button" className="wi-btn wi-btn-y" onClick={run(acciones.pago.run)} tabIndex={tab}>
        <IconCash size={20} sw={1.8} />
        <span className="ellipsis">Registrar cobro</span>
      </button>
      <div className="wi-acc-fila">
        <button
          type="button"
          className="wi-btn"
          onClick={ctx.caja.cargada ? run(ctx.abrirGasto) : ctx.caja.error ? ctx.caja.recargar : undefined}
          aria-disabled={(!ctx.caja.cargada && !ctx.caja.error) || undefined}
          title={ctx.caja.cargada ? undefined : ctx.caja.error ? 'No se pudo cargar Caja · tocá para reintentar' : 'Cargando Caja…'}
          tabIndex={tab}
        >
          <IconReceipt className="wi-acc-ico" size={20} sw={1.8} />
          <span>
            <span className="wi-largo">Registrar gasto</span>
            <span className="wi-corto">Gasto</span>
          </span>
        </button>
        <button type="button" className="wi-btn" onClick={run(acciones.nuevo.run)} tabIndex={tab}>
          <IconUserPlus className="wi-acc-ico" size={20} sw={1.8} />
          <span>
            <span className="wi-largo">Nuevo alumno</span>
            <span className="wi-corto">Alumno</span>
          </span>
        </button>
      </div>
    </div>
  );
}

const FILTROS: { id: FiltroMovimiento; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'cobro', label: 'Cobros' },
  { id: 'venta', label: 'Ventas' },
  { id: 'gasto', label: 'Gastos' },
];

const ICONO_MOV = { cobro: IconCash, venta: IconPackage, gasto: IconReceipt } as const;

function FilaMovimiento({ m, plata, interactivo }: { m: Movimiento; plata: (n: number) => string; interactivo: boolean }) {
  const Ic = ICONO_MOV[m.tipo];
  const salida = m.monto < 0;
  const monto = `${salida ? '−' : '+'}${plata(Math.abs(m.monto))}`;
  const parcial = m.debe && m.debe > 0 ? `Parcial · debe ${plata(m.debe)}` : null;
  return (
    <Link to={m.to} className="wi-fila" tabIndex={interactivo ? 0 : -1}>
      <span className="wi-hora">{m.hora}</span>
      <span className="wi-av is-redondo">
        <Ic size={20} sw={1.8} />
      </span>
      <span className="wi-fila-txt">
        <b className="ellipsis">{m.nombre}</b>
        <span className="wi-fila-det">
          <span className="ellipsis">
            {m.concepto} · {m.medio}
          </span>
          {parcial && <span className="wi-parcial">{parcial}</span>}
        </span>
      </span>
      <span className={`wi-monto${salida ? ' is-salida' : ''}`}>{monto}</span>
    </Link>
  );
}

function FilasEsqueleto({ n }: { n: number }) {
  return (
    <div className="wi-lista" role="status" aria-label="Cargando">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="wi-fila is-esq" aria-hidden="true">
          <span className="esq wi-esq-hora" />
          <span className="esq wi-esq-av" />
          <span className="wi-fila-txt">
            <span className="esq wi-esq-l1" style={{ width: 120 + ((i * 53) % 110) }} />
            <span className="esq wi-esq-l2" style={{ width: 80 + ((i * 37) % 80) }} />
          </span>
          <span className="esq wi-esq-monto" />
        </div>
      ))}
    </div>
  );
}

/** Filas que entran en la tarjeta según su alto (filas de 64 con 6 entre sí); en el celular siempre 5. */
function filasQueEntran(h: number, celular: boolean): number {
  if (celular) return 5;
  const alto = h * 180 - 20;
  return Math.max(1, Math.min(5, Math.floor((alto - 36 - 40 - 12 - 56 + 6) / 70)));
}

/** Últimos movimientos: cobros, ventas y gastos de Caja, con chips para filtrar. */
function Movimientos({ widget, datos, ctx, ojo, cargando, interactivo }: Props) {
  const [filtro, setFiltro] = useState<FiltroMovimiento>('todos');
  const chipTodos = useRef<HTMLButtonElement>(null);
  const celular = useCelular();
  const n = filasQueEntran(widget.h, celular);
  const movs = datos.movs;
  const filas = movs?.filtros[filtro].slice(0, n) ?? [];
  const esperando = cargando || (!movs && !ctx.caja.error);
  const hayAlgo = !!movs && movs.filtros.todos.length > 0;
  const IcoVacio = filtro === 'venta' ? IconPackage : filtro === 'cobro' ? IconCash : IconReceipt;
  return (
    <>
      <Cab
        Ico={ICONO.movimientos}
        titulo="Últimos movimientos"
        alto
        medio={
          <div className="wi-chips" role="group" aria-label="Filtrar movimientos">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                ref={f.id === 'todos' ? chipTodos : undefined}
                type="button"
                className={`wi-chip${filtro === f.id ? ' is-on' : ''}`}
                aria-pressed={filtro === f.id}
                onClick={interactivo ? () => setFiltro(f.id) : undefined}
                tabIndex={interactivo ? 0 : -1}
              >
                {f.label}
              </button>
            ))}
          </div>
        }
        fin={!esperando && !ctx.caja.error && ojo}
      />
      {ctx.caja.error && !movs ? (
        <div className="wi-centro">
          <div className="wi-aviso is-error is-columna" role="alert">
            <IconoSinRed size={24} />
            <span className="wi-aviso-txt">
              <b>No pudimos cargar los movimientos</b>
              <span>Puede ser la conexión. Los cobros y gastos están a salvo: probá de nuevo.</span>
            </span>
          </div>
          <BotonReintentar onClick={ctx.caja.recargar} />
        </div>
      ) : esperando ? (
        <FilasEsqueleto n={n} />
      ) : !hayAlgo ? (
        <div className="wi-centro">
          <span className="wi-vacio-ico">
            <IconUnlock size={34} sw={1.6} />
          </span>
          <b className="wi-vacio-tit">Todavía no hay movimientos</b>
          <span className="wi-vacio-txt">Abrí la caja para empezar a registrar cobros y gastos del día.</span>
          <Link to="/admin/caja" className="wi-btn" tabIndex={interactivo ? 0 : -1}>
            Abrir caja
          </Link>
        </div>
      ) : filas.length === 0 ? (
        <div className="wi-centro">
          <span className="wi-vacio-ico">
            <IcoVacio size={34} sw={1.6} />
          </span>
          <b className="wi-vacio-tit is-chico">No hubo {VACIO_FILTRO[filtro]} hoy</b>
          <span className="wi-vacio-txt">Cuando se registre uno, aparece acá con su hora y su monto.</span>
          <button
            type="button"
            className="wi-btn"
            onClick={
              interactivo
                ? () => {
                    setFiltro('todos');
                    // El botón desaparece al cambiar el filtro: el foco vuelve al chip «Todos».
                    chipTodos.current?.focus();
                  }
                : undefined
            }
            tabIndex={interactivo ? 0 : -1}
          >
            Ver todos los movimientos
          </button>
        </div>
      ) : (
        <div className="wi-lista">
          {filas.map((m) => (
            <FilaMovimiento key={m.id} m={m} plata={ctx.plata} interactivo={interactivo} />
          ))}
        </div>
      )}
      <footer className="wi-pie">
        <Link to="/admin/caja" className="wi-ver" tabIndex={interactivo ? 0 : -1}>
          Ver caja
          <IconChevronRight size={20} sw={2} />
        </Link>
        {movs && !esperando && ctx.caja.error ? (
          <span className="wi-pie-resumen" role="alert">
            No se pudo actualizar ·{' '}
            <button type="button" className="wi-ver" onClick={interactivo ? ctx.caja.recargar : undefined} tabIndex={interactivo ? 0 : -1}>
              Reintentar
            </button>
          </span>
        ) : (
          movs &&
          !esperando && (
            <span className="wi-pie-resumen">
              Hoy: +{ctx.plata(movs.entradas)} · −{ctx.plata(movs.salidas)}
            </span>
          )
        )}
      </footer>
    </>
  );
}

/** Últimos ingresos: quién entró en las últimas 2 horas, con su estado, y «En vivo» o el estado de la conexión. */
function Ultimos({ widget, datos, ctx, cargando, interactivo }: Props) {
  const celular = useCelular();
  const n = filasQueEntran(widget.h, celular);
  const filas = (datos.filas ?? []).slice(0, n);
  const total = datos.total ?? 0;
  const fuera = datos.fuera ?? false;
  const estado = cargando ? (
    <span className="wi-vivo">
      <i className="wi-vivo-dot" />
      Conectando…
    </span>
  ) : ctx.sinConexion ? (
    <span className="wi-vivo is-sin">
      <i className="wi-vivo-dot" />
      Sin conexión · último dato {ctx.sinConexion}
    </span>
  ) : fuera ? (
    <span className="wi-vivo">
      <i className="wi-vivo-dot" />
      Fuera de horario
    </span>
  ) : (
    <span className="wi-vivo is-vivo">
      <i className="wi-vivo-dot" />
      En vivo
    </span>
  );
  return (
    <>
      <Cab Ico={IconLogIn} titulo="Últimos ingresos" alto fin={estado} />
      {cargando ? (
        <FilasEsqueleto n={n} />
      ) : ctx.errorDatos ? (
        <div className="wi-centro">
          <div className="wi-aviso is-error is-columna" role="alert">
            <IconoSinRed size={24} />
            <span className="wi-aviso-txt">
              <b>No pudimos cargar los ingresos</b>
              <span>Puede ser la conexión: probá de nuevo.</span>
            </span>
          </div>
          <BotonReintentar onClick={ctx.reintentar} />
        </div>
      ) : filas.length === 0 ? (
        <div className="wi-centro">
          <span className="wi-vacio-ico">
            <DoorIcon size={34} />
          </span>
          <b className="wi-vacio-tit">{total === 0 ? 'Todavía no entró nadie hoy' : 'Nadie entró en las últimas 2 horas'}</b>
          <span className="wi-vacio-txt">Cada DNI que se valide en la puerta aparece acá al instante.</span>
          <Link to="/admin/puerta" className="wi-btn" tabIndex={interactivo ? 0 : -1}>
            Ir a Puerta
          </Link>
        </div>
      ) : (
        <div className="wi-lista">
          {filas.map((f, i) => {
            const e = etiquetaIngreso(f.resultado, f.c);
            return (
              <Link key={i} to={f.to ?? '/admin/ingresos'} className="wi-fila" tabIndex={interactivo ? 0 : -1}>
                <span className="wi-hora">{f.a}</span>
                <span className="wi-av">{f.ini ?? '?'}</span>
                <span className="wi-fila-txt">
                  <b className="ellipsis">{f.b}</b>
                  <span className="wi-fila-det ellipsis">{f.det}</span>
                </span>
                <span className={`wi-etq is-${e.tono}`}>{e.texto}</span>
              </Link>
            );
          })}
        </div>
      )}
      <footer className="wi-pie">
        <Link to="/admin/ingresos" className="wi-ver" tabIndex={interactivo ? 0 : -1}>
          {total > 0 && !cargando ? `Ver los ${total} ingresos de hoy` : 'Ver ingresos'}
          <IconChevronRight size={20} sw={2} />
        </Link>
      </footer>
    </>
  );
}

const NUEVOS: Partial<Record<TipoWidget, (p: Props) => ReactNode>> = {
  acciones: AccionesCard,
  recaudacion: Recaudacion,
  asistencia: Asistencia,
  movimientos: Movimientos,
  ultimos: Ultimos,
  adentro: Kpi,
  ingresos: Kpi,
  activos: Kpi,
  vencidas: Kpi,
};

/**
 * El contenido de un widget: encabezado y cuerpo según su tipo.
 * Lo usan el Inicio (con enlaces y botones que andan) y el editor (`interactivo = false`: solo se ve).
 */
export function WidgetCuerpo({
  widget,
  datos,
  acciones,
  onCobrar,
  ojo,
  interactivo = true,
  cargando = false,
  ctx = CTX_VISTA,
}: {
  widget: Widget;
  datos: DatosWidget;
  acciones?: Acciones;
  onCobrar?: (dni: string) => void;
  /** Botón de ocultar montos (solo en widgets con plata). */
  ojo?: ReactNode;
  interactivo?: boolean;
  /** Todavía no llegaron los datos: se muestra un esqueleto en vez de ceros o de «no hay nada». Los atajos no dependen de datos. */
  cargando?: boolean;
  ctx?: CtxInicio;
}) {
  const Nuevo = NUEVOS[widget.type];
  if (Nuevo) return <>{Nuevo({ widget, datos, acciones, ctx, ojo, interactivo, cargando })}</>;
  return (
    <CuerpoGenerico
      widget={widget}
      datos={datos}
      acciones={acciones}
      onCobrar={onCobrar}
      ojo={ojo}
      interactivo={interactivo}
      cargando={cargando}
    />
  );
}

/** Miniatura de la galería del editor. */
export function Miniatura({ tipo }: { tipo: TipoWidget }) {
  const c = CATALOGO[tipo];
  const Ico = ICONO[tipo];
  return (
    <div className="wg-mini">
      <Ico size={18} sw={2.2} />
      {c.mini === 'kpi' && <span className="wg-mini-num">{c.muestra}</span>}
      {c.mini === 'list' && (
        <div className="wg-mini-lista">
          <i style={{ width: '100%' }} />
          <i style={{ width: '75%' }} />
          <i style={{ width: '88%' }} />
        </div>
      )}
      {c.mini === 'chart' && (
        <div className="wg-mini-barras">
          {[40, 65, 45, 100, 70].map((h, i) => (
            <i key={i} style={{ height: `${h}%` }} className={h === 100 ? 'is-y' : ''} />
          ))}
        </div>
      )}
      {c.mini === 'btns' && (
        <div className="wg-mini-btns">
          <i className="is-y" />
          <i className="is-y" />
          <i />
          <i />
        </div>
      )}
    </div>
  );
}
