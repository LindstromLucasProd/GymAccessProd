import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconChevronLeft, IconChevronRight, IconClock, IconDownload, IconLogIn, IconSearch, IconUser, IconX } from '../../components/Icons';
import { FilasCargando, GraficoCargando, TileCargando } from '../../components/Esqueleto';
import { useAuth } from '../../data/auth';
import { ENTRY_DAYS, memberStatus, useStore } from '../../data/store';
import { PLANS, type Entry } from '../../data/types';
import { useActividad } from '../../hooks/useActividad';
import { addDays, dayKey, diaSemana, fmtDayLong, fmtTime, fmtWhen, horaDe, startOfDayMs } from '../../lib/dates';
import { cambioPorcentual } from '../../lib/estadisticas';
import { fmtDni } from '../../lib/format';
import { ingresosPorHora, rangoHoras } from '../../lib/horas';
import { VISTAS, diasDelTramo, etiquetaPeriodo, moverPeriodo, tramoDe, type Vista } from '../../lib/periodo';
import { descargarPlanilla, nombreArchivo } from '../../lib/planilla';
import { useAdmin } from './AdminContext';
import { PageHead } from './shared';
import './estadisticasIngresos.css';

type F = 'todos' | 'ok' | 'no' | 'unk';

const LETRA_DIA = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
/** Cuántos ingresos se muestran de entrada en la lista; «Ver más» suma otros tantos. */
const PASO_LISTA = 25;
const RESULTADO_TXT: Record<Entry['result'], string> = { ok: 'Entró', no: 'Rechazado', unk: 'DNI sin alta' };

export default function Ingresos() {
  const { db, today, loading, byDni } = useStore();
  const { canMoney, canCreate, name: usuario } = useAuth();
  const { openPayment, openAlta, toast } = useAdmin();
  const [vista, setVista] = useState<Vista>('dia');
  /** Un día cualquiera del período que se está mirando. */
  const [ref, setRef] = useState(today);
  const [f, setF] = useState<F>('todos');
  const [q, setQ] = useState('');
  const [limite, setLimite] = useState(PASO_LISTA);
  const [hov, setHov] = useState<number | null>(null);
  /** Hora elegida en el gráfico de un día: la lista muestra solo esa hora. */
  const [horaSel, setHoraSel] = useState<number | null>(null);
  /** De dónde vino el día que se está mirando (al tocar una barra de la semana o el mes), para poder volver. */
  const [origen, setOrigen] = useState<{ vista: Vista; ref: string } | null>(null);
  const [exportando, setExportando] = useState(false);

  const tramo = useMemo(() => tramoDe(vista, ref), [vista, ref]);
  // Solo se guardan los últimos días de ingresos: no se puede ir más atrás ni más adelante de hoy.
  const primero = addDays(today, -(ENTRY_DAYS - 1));
  const hayAntes = tramoDe(vista, moverPeriodo(vista, ref, -1)).hasta >= primero;
  const hayDespues = tramo.hasta < today;
  const esActual = tramo.desde <= today && today <= tramo.hasta;
  const parcial = tramo.desde < primero;
  const unDia = vista === 'dia';
  const isToday = unDia && ref === today;
  // La gente que está entrenando ahora solo se consulta mirando hoy.
  const { count: ahora } = useActividad({ ms: 30000 });

  const d = useMemo(() => {
    const desde = startOfDayMs(tramo.desde);
    const hasta = startOfDayMs(addDays(tramo.hasta, 1));
    const list = db.entries.filter((e) => e.at >= desde && e.at < hasta).sort((a, b) => b.at - a.at);
    const ok = list.filter((e) => e.result === 'ok');
    const no = list.filter((e) => e.result === 'no');
    const unk = list.filter((e) => e.result === 'unk');
    // El gráfico apila entraron / rechazados / no registrados en cada hora (un día) o cada día (semana y mes).
    let etiquetas: string[];
    let nombres: string[];
    // Qué es cada barra: una hora (un día) o un día (semana y mes).
    let horasEje: number[] = [];
    let claves: string[] = [];
    let e: number[];
    let r: number[];
    let n: number[];
    if (unDia) {
      const horas = rangoHoras(list.map((x) => x.at));
      e = ingresosPorHora(
        ok.map((x) => x.at),
        horas,
      );
      r = ingresosPorHora(
        no.map((x) => x.at),
        horas,
      );
      n = ingresosPorHora(
        unk.map((x) => x.at),
        horas,
      );
      horasEje = horas;
      etiquetas = horas.map((h) => `${h}h`);
      nombres = horas.map((h) => `${h}:00 a ${h + 1}:00`);
    } else {
      const dias = diasDelTramo(tramo);
      const cuenta = (l: Entry[]) => {
        const m = new Map<string, number>();
        for (const x of l) m.set(dayKey(x.at), (m.get(dayKey(x.at)) ?? 0) + 1);
        return dias.map((k) => m.get(k) ?? 0);
      };
      e = cuenta(ok);
      r = cuenta(no);
      n = cuenta(unk);
      claves = dias;
      etiquetas = dias.map((k) => (vista === 'semana' ? LETRA_DIA[diaSemana(k)] : String(Number(k.slice(8, 10)))));
      nombres = dias.map((k) => fmtDayLong(k, today));
    }
    const peak = e.indexOf(Math.max(...e, 0));
    const diasTranscurridos = diasDelTramo(tramo, today).length;
    return {
      list,
      ok,
      no,
      unk,
      e,
      r,
      n,
      etiquetas,
      horasEje,
      claves,
      nombres,
      peak,
      diasTranscurridos,
      unique: new Set(ok.map((x) => x.dni)).size,
    };
  }, [db.entries, tramo, today, unDia, vista]);

  // El período anterior (mismo largo) para comparar «Entraron»; solo si está completo dentro de lo guardado.
  const entraronAntes = useMemo(() => {
    const ant = tramoDe(vista, moverPeriodo(vista, ref, -1));
    if (ant.desde < primero) return null;
    const desde = startOfDayMs(ant.desde);
    const hasta = startOfDayMs(addDays(ant.hasta, 1));
    return db.entries.filter((e) => e.result === 'ok' && e.at >= desde && e.at < hasta).length;
  }, [db.entries, vista, ref, primero]);
  const cambio = entraronAntes !== null && !(esActual && !unDia) ? cambioPorcentual(d.ok.length, entraronAntes) : null;

  const lista = useMemo(() => {
    const porResultado = f === 'todos' ? d.list : f === 'ok' ? d.ok : f === 'no' ? d.no : d.unk;
    const base = unDia && horaSel !== null ? porResultado.filter((e) => horaDe(e.at) === d.horasEje[horaSel]) : porResultado;
    const t = q.trim().toLowerCase().replace(/\./g, '');
    if (!t) return base;
    return base.filter((e) => `${byDni.get(e.dni)?.name ?? ''} ${e.dni}`.toLowerCase().includes(t));
  }, [d, f, q, byDni, unDia, horaSel]);

  /** Tocar una barra: en la semana o el mes abre ese día; en un día deja solo esa hora en la lista (otro toque la saca). */
  const tocarBarra = (i: number) => {
    setHov(i);
    setLimite(PASO_LISTA);
    if (unDia) return setHoraSel((h) => (h === i ? null : i));
    const k = d.claves[i];
    if (!k || k > today) return;
    setOrigen({ vista, ref });
    setVista('dia');
    setRef(k);
    setF('todos');
    setQ('');
    setHoraSel(null);
    setHov(null);
  };

  const promedio = d.diasTranscurridos ? Math.round((d.ok.length / d.diasTranscurridos) * 10) / 10 : 0;
  const nombrePeriodoActual = vista === 'dia' ? 'Hoy' : vista === 'semana' ? 'Esta semana' : 'Este mes';
  const maxApilado = Math.max(...d.e.map((v, i) => v + d.r[i] + d.n[i]), 1) * 1.05;

  const exportar = async () => {
    if (exportando) return;
    setExportando(true);
    try {
      const fecha = (at: number) => {
        const k = dayKey(at);
        return `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}`;
      };
      const archivo = await descargarPlanilla(
        nombreArchivo('ingresos', today),
        [
          {
            nombre: 'Ingresos',
            columnas: [
              { header: 'Fecha', key: 'fecha', width: 13 },
              { header: 'Hora', key: 'hora', width: 9 },
              { header: 'DNI', key: 'dni', width: 13, texto: true },
              { header: 'Alumno', key: 'alumno', width: 30 },
              { header: 'Plan', key: 'plan', width: 13 },
              { header: 'Resultado', key: 'resultado', width: 16 },
            ],
            filas: lista.map((e) => {
              const m = byDni.get(e.dni);
              return {
                fecha: fecha(e.at),
                hora: fmtTime(e.at),
                dni: e.dni,
                alumno: m?.name ?? '',
                plan: m ? PLANS[m.plan].short : '',
                resultado: RESULTADO_TXT[e.result],
              };
            }),
          },
        ],
        usuario ?? 'GymAccess',
      );
      toast(`Se descargó ${archivo}`);
    } catch {
      toast('No se pudo armar el Excel. Probá de nuevo.', true);
    } finally {
      setExportando(false);
    }
  };

  // Hasta que llegan los datos no hay cifras que mostrar: un «0», «Sin ingresos» o un gráfico vacío se leería como que nadie entró.
  if (loading) {
    return (
      <main className="page">
        <PageHead title="Ingresos" />
        <div className="stats">
          <TileCargando icono={<IconLogIn size={22} sw={2.2} />} etiqueta="Entraron" />
          <TileCargando icono={<IconX size={22} sw={2.6} />} etiqueta="Rechazados" />
          <TileCargando icono={<IconUser size={22} sw={2.2} />} etiqueta="No registrados" />
          {canMoney && <TileCargando icono={<IconClock size={22} sw={2.2} />} etiqueta="Hora pico" />}
        </div>
        <section className="card">
          <h2>Por hora</h2>
          <GraficoCargando alto={220} />
        </section>
        <FilasCargando n={6} />
      </main>
    );
  }

  const lectura =
    hov === null
      ? unDia
        ? 'Tocá una hora para ver solo esa hora'
        : 'Tocá un día para ver todo lo que pasó ese día'
      : `${d.nombres[hov]} · ${d.e[hov]} entraron${d.r[hov] ? ` · ${d.r[hov]} rechazados` : ''}${d.n[hov] ? ` · ${d.n[hov]} sin registrar` : ''}`;
  const etiquetaCada = d.etiquetas.length > 16 ? 2 : 1;
  const filtros: { id: F; label: string; n: number; color: string }[] = [
    { id: 'todos', label: 'Todos', n: d.list.length, color: 'var(--tx)' },
    { id: 'ok', label: 'Entraron', n: d.ok.length, color: 'var(--okTx)' },
    { id: 'no', label: 'Rechazados', n: d.no.length, color: 'var(--noTx)' },
    { id: 'unk', label: 'No registrados', n: d.unk.length, color: 'var(--yTx)' },
  ];

  return (
    <main className="page ei">
      <PageHead title="Ingresos">
        <div className="ei-seg" role="tablist" aria-label="Período">
          {VISTAS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={vista === v.id}
              className={vista === v.id ? 'is-on' : ''}
              onClick={() => {
                setVista(v.id);
                setRef(today);
                setF('todos');
                setLimite(PASO_LISTA);
                setHov(null);
                setHoraSel(null);
                setOrigen(null);
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn" onClick={() => void exportar()} disabled={exportando || !lista.length}>
          <IconDownload size={18} sw={2.2} />
          <span>{exportando ? 'Armando…' : 'Descargar Excel'}</span>
        </button>
      </PageHead>

      <div className="ei-nav">
        <div className="ei-fecha">
          <button
            type="button"
            onClick={() => (setRef(moverPeriodo(vista, ref, -1)), setHov(null), setHoraSel(null), setOrigen(null), setLimite(PASO_LISTA))}
            aria-label={vista === 'dia' ? 'Día anterior' : vista === 'semana' ? 'Semana anterior' : 'Mes anterior'}
            disabled={!hayAntes}
          >
            <IconChevronLeft size={20} sw={2.8} />
          </button>
          <span>{etiquetaPeriodo(vista, ref, today, (k) => fmtDayLong(k, today))}</span>
          <button
            type="button"
            onClick={() => (setRef(moverPeriodo(vista, ref, 1)), setHov(null), setHoraSel(null), setOrigen(null), setLimite(PASO_LISTA))}
            aria-label={vista === 'dia' ? 'Día siguiente' : vista === 'semana' ? 'Semana siguiente' : 'Mes siguiente'}
            disabled={!hayDespues}
          >
            <IconChevronRight size={20} sw={2.8} />
          </button>
        </div>
        {origen && (
          <button
            type="button"
            className="btn btn-s"
            onClick={() => {
              setVista(origen.vista);
              setRef(origen.ref);
              setOrigen(null);
              setHoraSel(null);
              setF('todos');
              setLimite(PASO_LISTA);
            }}
          >
            <IconChevronLeft size={16} sw={2.6} />
            <span>Volver {origen.vista === 'semana' ? 'a la semana' : 'al mes'}</span>
          </button>
        )}
        {!esActual && (
          <button type="button" className="btn btn-s" onClick={() => (setRef(today), setHoraSel(null), setOrigen(null))}>
            {nombrePeriodoActual}
          </button>
        )}
        {isToday && (
          <div className="ei-ahora" role="status">
            <i aria-hidden="true" />
            <span>En el gimnasio ahora</span>
            <span className="num">{ahora ?? '–'}</span>
          </div>
        )}
      </div>
      {parcial && <p className="row-sub">Solo se guardan los ingresos de los últimos {ENTRY_DAYS} días: este período está incompleto.</p>}

      <div className="ei-kpis">
        <button
          type="button"
          className={`ei-kpi${f === 'ok' ? ' is-on' : ''}`}
          aria-pressed={f === 'ok'}
          onClick={() => setF(f === 'ok' ? 'todos' : 'ok')}
        >
          <span className="ei-kpi-etq">Entraron</span>
          <span className="ei-kpi-valor">
            <span className="num">{d.ok.length}</span>
            {cambio !== null && (
              <span className={`ei-delta ${cambio >= 0 ? 'es-sube' : 'es-baja'}`}>{`${cambio >= 0 ? '+' : '−'}${Math.abs(cambio)}%`}</span>
            )}
          </span>
          <span className="ei-kpi-sub">
            {d.unique} {d.unique === 1 ? 'persona distinta' : 'personas distintas'}
            {!unDia && d.diasTranscurridos > 1 ? ` · ${promedio} por día` : ''}
          </span>
        </button>
        <button
          type="button"
          className={`ei-kpi${f === 'no' ? ' is-on' : ''}`}
          aria-pressed={f === 'no'}
          onClick={() => setF(f === 'no' ? 'todos' : 'no')}
        >
          <span className="ei-kpi-etq">Rechazados</span>
          <span className="ei-kpi-valor">
            <span className="num is-no">{d.no.length}</span>
          </span>
          <span className="ei-kpi-sub">cuota vencida</span>
        </button>
        <button
          type="button"
          className={`ei-kpi${f === 'unk' ? ' is-on' : ''}`}
          aria-pressed={f === 'unk'}
          onClick={() => setF(f === 'unk' ? 'todos' : 'unk')}
        >
          <span className="ei-kpi-etq">No registrados</span>
          <span className="ei-kpi-valor">
            <span className="num is-dest">{d.unk.length}</span>
          </span>
          <span className="ei-kpi-sub">DNI sin alta</span>
        </button>
        {/* Horas pico: solo administrador. */}
        {canMoney && (
          <div className="ei-kpi">
            <span className="ei-kpi-etq">{unDia ? 'Hora pico' : 'Día más fuerte'}</span>
            <span className="ei-kpi-valor">
              <span className="num">{d.ok.length ? (unDia ? d.etiquetas[d.peak].replace('h', ' h') : d.etiquetas[d.peak]) : '—'}</span>
            </span>
            <span className="ei-kpi-sub">{d.ok.length ? `${d.e[d.peak]} ingresos` : 'sin datos'}</span>
          </div>
        )}
      </div>

      <section className="ei-card" aria-label={unDia ? 'Ingresos por hora' : 'Ingresos por día'}>
        <div className="ei-card-cab">
          <h2>{unDia ? 'Ingresos por hora' : vista === 'semana' ? 'Ingresos por día · semana' : 'Ingresos por día · mes'}</h2>
          <span className="ei-lectura" aria-live="polite">
            {lectura}
          </span>
          <div className="ei-leyendas">
            <span>
              <i style={{ background: 'var(--yLinea)' }} />
              Entraron
            </span>
            <span>
              <i style={{ background: 'var(--no)' }} />
              Rechazados
            </span>
            <span>
              <i style={{ background: 'var(--tx)' }} />
              No registrados
            </span>
          </div>
        </div>
        <div className="ei-apila" style={{ gap: d.e.length > 16 ? 5 : 10 }} onMouseLeave={() => setHov(null)}>
          {d.e.map((v, i) => (
            <button
              key={i}
              type="button"
              className={`ei-col${hov !== null && hov !== i ? ' is-opaca' : ''}${unDia && horaSel === i ? ' is-sel' : ''}`}
              aria-pressed={unDia ? horaSel === i : undefined}
              disabled={!unDia && (d.claves[i] ?? '') > today}
              title={unDia ? 'Tocá para ver solo esta hora' : 'Tocá para ver este día'}
              aria-label={`${d.nombres[i]}: ${v} entraron, ${d.r[i]} rechazados, ${d.n[i]} sin registrar. ${unDia ? 'Tocá para ver solo esta hora' : 'Tocá para ver este día'}`}
              onMouseEnter={() => setHov(i)}
              onFocus={() => setHov(i)}
              onBlur={() => setHov(null)}
              onClick={() => tocarBarra(i)}
            >
              <i className="n" style={{ height: `${(d.n[i] / maxApilado) * 100}%` }} />
              <i className="r" style={{ height: `${(d.r[i] / maxApilado) * 100}%` }} />
              <i className="e" style={{ height: `${(v / maxApilado) * 100}%` }} />
            </button>
          ))}
        </div>
        <div className="ei-ejex" style={{ gap: d.e.length > 16 ? 5 : 10 }}>
          {d.etiquetas.map((t, i) => (
            <span key={i} className={hov === i ? 'is-hov' : ''}>
              {i % etiquetaCada === 0 ? t : ''}
            </span>
          ))}
        </div>
      </section>

      <div className="ei-filtros">
        <div className="ei-chips" role="group" aria-label="Filtrar por resultado">
          {filtros.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={f === c.id}
              className={f === c.id ? 'is-on' : ''}
              onClick={() => (setF(c.id), setLimite(PASO_LISTA))}
            >
              <span className="num" style={{ color: c.color }}>
                {c.n}
              </span>
              {c.label}
            </button>
          ))}
        </div>
        <label className="ei-buscar">
          <IconSearch size={19} sw={2.4} />
          <span className="sr-only">Buscar por DNI o nombre</span>
          <input
            type="search"
            value={q}
            onChange={(e) => (setQ(e.target.value), setLimite(PASO_LISTA))}
            placeholder="Buscar por DNI o nombre"
            autoComplete="off"
          />
        </label>
      </div>

      {unDia && horaSel !== null && (
        <div className="ei-solo-hora" role="status">
          <span>
            Mostrando solo las <b>{d.horasEje[horaSel]} h</b> · {lista.length} {lista.length === 1 ? 'ingreso' : 'ingresos'}
          </span>
          <button type="button" className="btn btn-s" onClick={() => setHoraSel(null)}>
            Ver todo el día
          </button>
        </div>
      )}

      <div className="ei-tabla">
        <div className="ei-th" aria-hidden="true">
          <span>{unDia ? 'Hora' : 'Ingreso'}</span>
          <span>Alumno</span>
          <span>Plan</span>
          <span>Resultado</span>
          <span />
        </div>
        {lista.slice(0, limite).map((e) => {
          const m = byDni.get(e.dni);
          const s = m ? memberStatus(m, today) : null;
          const vencida = s?.kind === 'over';
          const res =
            e.result === 'ok'
              ? { txt: 'Entró', cls: 'es-ok', icono: 'M20 6 9 17l-5-5' }
              : e.result === 'no'
                ? {
                    txt: vencida && s ? `${s.days} ${s.days === 1 ? 'día' : 'días'} vencida` : 'Rechazado',
                    cls: 'es-no',
                    icono: 'M18 6 6 18M6 6l12 12',
                  }
                : { txt: 'DNI sin alta', cls: 'es-nr', icono: 'M12 8v4M12 16h.01' };
          const accion =
            canCreate && e.result === 'no' && m && !m.baja && vencida
              ? { txt: 'Cobrar', on: () => openPayment(m.dni) }
              : canCreate && e.result === 'unk'
                ? { txt: 'Dar de alta', on: () => openAlta(e.dni) }
                : null;
          return (
            <div key={e.id} className="ei-tr">
              <span className="ei-hora-txt">{unDia ? fmtTime(e.at) : fmtWhen(e.at, today)}</span>
              <div className="ei-alumno">
                {m ? <Link to={`/admin/alumnos/${m.dni}`}>{m.name}</Link> : <b>DNI no registrado</b>}
                <small>DNI {fmtDni(e.dni)}</small>
              </div>
              <span className="ei-plan">{m ? PLANS[m.plan].short : '—'}</span>
              <span className={`ei-res ${res.cls}`}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={res.icono} />
                </svg>
                {res.txt}
              </span>
              <div className="ei-acc">
                {accion && (
                  <button type="button" onClick={accion.on}>
                    {accion.txt}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!lista.length && (
          <div className="ei-vacio">{q.trim() || f !== 'todos' ? 'Nadie coincide con ese filtro.' : 'Sin ingresos en este período.'}</div>
        )}
        {lista.length > 0 && (
          <div className="ei-pie">
            <span>
              Mostrando {Math.min(limite, lista.length)} de {lista.length} · del más reciente al más viejo
            </span>
            {lista.length > limite && (
              <button type="button" className="btn btn-s" onClick={() => setLimite((l) => l + PASO_LISTA)}>
                Ver más
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
