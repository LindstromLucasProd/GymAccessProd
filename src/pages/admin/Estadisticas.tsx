import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconArrowUp, IconCalendar, IconClock, IconDownload, IconUsers } from '../../components/Icons';
import { GraficoCargando, TileCargando } from '../../components/Esqueleto';
import { useAuth } from '../../data/auth';
import { ENTRY_DAYS, memberStatus, useStore } from '../../data/store';
import { addDays, diaDelMes, keyToDate, startOfDayMs } from '../../lib/dates';
import {
  cambioPorcentual,
  diaMasConcurrido,
  ejeHoras,
  frecuenciaSemanal,
  personasDistintas,
  promedioPorHora,
  promedioVisitas,
  sinVenir,
  ultimosDias,
  visitasPorDia,
} from '../../lib/estadisticas';
import { descargarPlanilla, nombreArchivo } from '../../lib/planilla';
import { useAdmin } from './AdminContext';
import { PageHead } from './shared';
import './estadisticasIngresos.css';

type Rango = 7 | 14 | 30;
const RANGOS: Rango[] = [7, 14, 30];
const DIAS_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DIAS_LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** Pestañas de «Cuándo hay más gente»: todos los días y cada día de la semana (lunes a domingo). */
const PESTANAS: { id: number | null; label: string }[] = [
  { id: null, label: 'Todos' },
  ...[1, 2, 3, 4, 5, 6, 0].map((wd) => ({ id: wd, label: DIAS_CORTO[wd] })),
];
const num1 = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
const plural = (dia: number) => (DIAS_LARGO[dia].endsWith('s') ? DIAS_LARGO[dia] : `${DIAS_LARGO[dia]}s`);
const fechaCorta = (k: string) =>
  keyToDate(k).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '');

/** Panel general del administrador: cada número se compara con el período anterior y se ve cuándo hay más gente. */
export default function Estadisticas() {
  const { db, today, loading } = useStore();
  const { name: usuario } = useAuth();
  const { toast } = useAdmin();
  const [rango, setRango] = useState<Rango>(30);
  const [comparar, setComparar] = useState(true);
  const [hov, setHov] = useState<number | null>(null);
  const [pestana, setPestana] = useState<number | null>(null);
  const [horaHov, setHoraHov] = useState<number | null>(null);
  const [verAusentes, setVerAusentes] = useState(false);
  const [exportando, setExportando] = useState(false);

  // Solo se guardan los últimos ENTRY_DAYS días de ingresos: el período anterior tiene que entrar en ese tramo.
  const primero = addDays(today, -(ENTRY_DAYS - 1));
  const hayAnterior = addDays(today, -(2 * rango - 1)) >= primero;
  const conAnterior = comparar && hayAnterior;

  const d = useMemo(() => {
    const dias = ultimosDias(today, rango);
    const diasAntes = ultimosDias(addDays(today, -rango), rango);
    const porDia = visitasPorDia(db.entries, dias);
    const porDiaAntes = visitasPorDia(db.entries, diasAntes);
    const promedio = promedioVisitas(porDia, dias, today);
    const promedioAntes = promedioVisitas(porDiaAntes, diasAntes, addDays(today, 1));
    const unicos = personasDistintas(db.entries, dias);
    const unicosAntes = personasDistintas(db.entries, diasAntes);
    const desde = startOfDayMs(dias[0]);
    const delPeriodo = db.entries.filter((e) => e.at >= desde);
    const horas = ejeHoras(delPeriodo);
    const porHora = promedioPorHora(db.entries, dias, today, horas, null);
    const picoHora = porHora.indexOf(Math.max(...porHora));
    const hayPico = porHora[picoHora] > 0;
    // La segunda franja fuerte: la hora más cargada que no sea vecina de la pico.
    let segunda = -1;
    porHora.forEach((v, i) => {
      if (v > 0 && Math.abs(i - picoHora) > 3 && (segunda < 0 || v > porHora[segunda])) segunda = i;
    });
    const diaPico = diaMasConcurrido(porDia, dias, today);
    const vigente = (m: (typeof db.members)[number]) => {
      const s = memberStatus(m, today);
      return s.kind === 'ok' || s.kind === 'soon';
    };
    return {
      dias,
      diasAntes,
      porDia,
      porDiaAntes,
      promedio,
      promedioAntes,
      unicos,
      unicosAntes,
      horas,
      porHora,
      picoHora: hayPico ? horas[picoHora] : null,
      segundaHora: segunda >= 0 ? horas[segunda] : null,
      diaPico,
      frecuencia: frecuenciaSemanal(db.entries, dias),
      ausentes: sinVenir(db.members, db.entries, today, vigente, 14),
    };
  }, [db.entries, db.members, today, rango]);

  const horasDia = useMemo(
    () => promedioPorHora(db.entries, d.dias, today, d.horas, pestana),
    [db.entries, d.dias, d.horas, today, pestana],
  );

  if (loading) {
    return (
      <main className="page">
        <PageHead title="Estadísticas" />
        <div className="stats">
          <TileCargando icono={<IconUsers size={22} sw={2.2} />} etiqueta="Visitas por día" />
          <TileCargando icono={<IconUsers size={22} sw={2.2} />} etiqueta="Alumnos distintos" />
          <TileCargando icono={<IconClock size={22} sw={2.2} />} etiqueta="Hora pico" />
          <TileCargando icono={<IconCalendar size={22} sw={2.2} />} etiqueta="Día más concurrido" />
        </div>
        <section className="card">
          <h2>Visitas por día</h2>
          <GraficoCargando alto={250} />
        </section>
      </main>
    );
  }

  const socios = db.members.length;
  const cambioVisitas = conAnterior ? cambioPorcentual(d.promedio, d.promedioAntes) : null;
  const cambioUnicos = conAnterior ? cambioPorcentual(d.unicos, d.unicosAntes) : null;
  const maxDia = Math.max(...d.porDia, ...(conAnterior ? d.porDiaAntes : []), 1) * 1.08;
  const promedioRedondo = Math.round(d.promedio);
  const picoDeHoras = Math.max(...horasDia);
  const idxPicoDia = horasDia.indexOf(picoDeHoras);
  const idxHora = horaHov ?? (picoDeHoras > 0 ? idxPicoDia : -1);
  const maxFrec = Math.max(...d.frecuencia.map((t) => t.personas), 1);
  const dentroDeRiesgo = d.ausentes.length;

  const lectura =
    hov === null
      ? 'Pasá el mouse o tocá una barra para ver el detalle'
      : `${fechaCorta(d.dias[hov])} · ${d.porDia[hov]} ${d.porDia[hov] === 1 ? 'persona' : 'personas'}${conAnterior ? ` · antes ${d.porDiaAntes[hov]}` : ''}`;

  const insight = (() => {
    const l: string[] = [];
    if (d.diaPico && d.promedio > 0) {
      const mas = Math.round((d.diaPico.promedio / d.promedio - 1) * 100);
      if (mas > 0) l.push(`Los ${plural(d.diaPico.dia)} vienen ${mas}% más personas que el promedio.`);
    }
    if (d.picoHora !== null) l.push(`La franja de las ${d.picoHora} h es la más cargada.`);
    if (cambioVisitas !== null && cambioVisitas !== 0)
      l.push(`${cambioVisitas > 0 ? 'Subió' : 'Bajó'} ${Math.abs(cambioVisitas)}% la asistencia contra los ${rango} días anteriores.`);
    return l;
  })();

  const exportar = async () => {
    if (exportando) return;
    setExportando(true);
    try {
      const archivo = await descargarPlanilla(
        nombreArchivo('estadisticas', today),
        [
          {
            nombre: 'Resumen',
            columnas: [
              { header: 'Indicador', key: 'indicador', width: 32 },
              { header: `Últimos ${rango} días`, key: 'actual', width: 20 },
              { header: 'Período anterior', key: 'antes', width: 20 },
            ],
            filas: [
              {
                indicador: 'Visitas por día (promedio)',
                actual: Math.round(d.promedio * 10) / 10,
                antes: hayAnterior ? Math.round(d.promedioAntes * 10) / 10 : '',
              },
              { indicador: 'Alumnos distintos', actual: d.unicos, antes: hayAnterior ? d.unicosAntes : '' },
              { indicador: 'Hora pico', actual: d.picoHora !== null ? `${d.picoHora} h` : '', antes: '' },
              { indicador: 'Día más concurrido', actual: d.diaPico ? DIAS_LARGO[d.diaPico.dia] : '', antes: '' },
              { indicador: 'Sin venir hace 14+ días', actual: dentroDeRiesgo, antes: '' },
            ],
          },
          {
            nombre: 'Por día',
            columnas: [
              { header: 'Fecha', key: 'fecha', width: 14 },
              { header: 'Personas', key: 'personas', width: 12 },
              { header: 'Mismo día del período anterior', key: 'antes', width: 30 },
            ],
            filas: d.dias.map((k, i) => ({
              fecha: `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}`,
              personas: d.porDia[i],
              antes: hayAnterior ? d.porDiaAntes[i] : '',
            })),
          },
          {
            nombre: 'Por hora',
            columnas: [
              { header: 'Hora', key: 'hora', width: 10 },
              { header: 'Personas (promedio)', key: 'promedio', width: 22 },
            ],
            filas: d.horas.map((h, i) => ({ hora: `${h} h`, promedio: Math.round(d.porHora[i] * 10) / 10 })),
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

  return (
    <main className="page ei">
      <PageHead title="Estadísticas">
        <button
          type="button"
          className="ei-comparar"
          role="switch"
          aria-checked={conAnterior}
          disabled={!hayAnterior}
          title={
            hayAnterior
              ? undefined
              : `Solo se guardan los ingresos de los últimos ${ENTRY_DAYS} días: no alcanza para comparar ${rango} días`
          }
          onClick={() => setComparar((c) => !c)}
        >
          <span className="ei-interruptor" aria-hidden="true">
            <i />
          </span>
          Comparar con el período anterior
        </button>
        <div className="ei-seg" role="tablist" aria-label="Período">
          {RANGOS.map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={rango === r}
              className={rango === r ? 'is-on' : ''}
              onClick={() => (setRango(r), setHov(null))}
            >
              {r} días
            </button>
          ))}
        </div>
        <button type="button" className="btn" onClick={() => void exportar()} disabled={exportando}>
          <IconDownload size={18} sw={2.2} />
          <span>{exportando ? 'Armando…' : 'Excel'}</span>
        </button>
      </PageHead>

      <div className="ei-kpis">
        <Kpi
          etiqueta="Visitas por día"
          valor={String(promedioRedondo)}
          sub={conAnterior ? `promedio · antes ${Math.round(d.promedioAntes)}` : 'promedio por día'}
          cambio={cambioVisitas}
        />
        <Kpi
          etiqueta="Alumnos distintos"
          valor={String(d.unicos)}
          sub={`de ${socios} socios · ${socios ? Math.round((d.unicos / socios) * 100) : 0}% vino`}
          cambio={cambioUnicos}
        />
        <Kpi
          etiqueta="Hora pico"
          valor={d.picoHora !== null ? `${d.picoHora} h` : '—'}
          destacado
          sub={d.picoHora === null ? 'sin datos' : d.segundaHora !== null ? `después ${d.segundaHora} h` : 'una sola franja fuerte'}
        />
        <Kpi
          etiqueta="Día más concurrido"
          valor={d.diaPico ? DIAS_CORTO[d.diaPico.dia] : '—'}
          sub={d.diaPico ? `${Math.round(d.diaPico.promedio)} personas en promedio` : 'sin datos'}
        />
      </div>

      <section className="ei-card" aria-label="Visitas por día">
        <div className="ei-card-cab">
          <h2>Visitas por día</h2>
          <span className="ei-lectura" aria-live="polite">
            {lectura}
          </span>
          {conAnterior && (
            <span className="ei-leyenda">
              <i className="ei-marca" />
              Período anterior
            </span>
          )}
        </div>
        <div className="ei-barras" style={{ gap: rango > 14 ? 5 : 14 }} onMouseLeave={() => setHov(null)}>
          <div className="ei-promedio" style={{ bottom: `${(d.promedio / maxDia) * 100}%` }} aria-hidden="true">
            <span>promedio {promedioRedondo}</span>
          </div>
          {d.dias.map((k, i) => {
            const v = d.porDia[i];
            return (
              <button
                key={k}
                type="button"
                className={`ei-barra${hov === i ? ' is-hov' : ''}${hov !== null && hov !== i ? ' is-opaca' : ''}`}
                aria-label={`${fechaCorta(k)}: ${v} personas`}
                onMouseEnter={() => setHov(i)}
                onFocus={() => setHov(i)}
                onBlur={() => setHov(null)}
                onClick={() => setHov(i)}
              >
                <i className={v >= d.promedio && v > 0 ? 'es-alta' : ''} style={{ height: `${(v / maxDia) * 100}%` }} />
                {conAnterior && <b style={{ bottom: `${(d.porDiaAntes[i] / maxDia) * 100}%` }} />}
              </button>
            );
          })}
        </div>
        <div className="ei-ejex" style={{ gap: rango > 14 ? 5 : 14 }}>
          {d.dias.map((k, i) => (
            <span key={k} className={hov === i ? 'is-hov' : ''}>
              {rango <= 14 ? DIAS_CORTO[keyToDate(k).getUTCDay()] : i % 2 === 0 ? diaDelMes(k) : ''}
            </span>
          ))}
        </div>
        {insight.length > 0 && (
          <ul className="ei-insights">
            {insight.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="ei-dos">
        <section className="ei-card" aria-label="Cuándo hay más gente">
          <div className="ei-card-cab">
            <h2>Cuándo hay más gente</h2>
            <div className="ei-seg ei-seg--chico" role="tablist" aria-label="Día de la semana">
              {PESTANAS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  role="tab"
                  aria-selected={pestana === p.id}
                  className={pestana === p.id ? 'is-on' : ''}
                  onClick={() => (setPestana(p.id), setHoraHov(null))}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="ei-pico">
            <span className="num">{idxHora >= 0 ? `${d.horas[idxHora]} h` : '—'}</span>
            <span>
              {idxHora < 0
                ? 'sin datos para este día'
                : `${horaHov === null ? 'hora pico · ' : ''}${num1(horasDia[idxHora])} personas en promedio${pestana === null ? '' : ` los ${plural(pestana)}`}`}
            </span>
          </div>
          <div className="ei-horas" onMouseLeave={() => setHoraHov(null)}>
            {horasDia.map((v, i) => (
              <button
                key={d.horas[i]}
                type="button"
                className="ei-hora"
                aria-label={`${d.horas[i]} h: ${num1(v)} personas en promedio`}
                onMouseEnter={() => setHoraHov(i)}
                onFocus={() => setHoraHov(i)}
                onBlur={() => setHoraHov(null)}
                onClick={() => setHoraHov(i)}
              >
                <i
                  className={i === idxHora ? 'es-alta' : ''}
                  style={{ height: `${Math.max(3, picoDeHoras ? (v / picoDeHoras) * 100 : 3)}%` }}
                />
              </button>
            ))}
          </div>
          <div className="ei-ejex ei-ejex--horas">
            {d.horas.map((h) => (
              <span key={h}>{h % 2 === 0 ? h : ''}</span>
            ))}
          </div>
        </section>

        <div className="ei-columna">
          <section className="ei-card" aria-label="Cuántas veces vienen por semana">
            <h2>Cuántas veces vienen por semana</h2>
            <ul className="ei-frec">
              {d.frecuencia.map((t) => (
                <li key={t.id}>
                  <span>{t.etiqueta}</span>
                  <div aria-hidden="true">
                    <i
                      className={t.id === 'cinco' || t.id === 'tres' ? 'es-alta' : ''}
                      style={{ width: `${(t.personas / maxFrec) * 100}%` }}
                    />
                  </div>
                  <b className="num">{t.personas}</b>
                </li>
              ))}
            </ul>
          </section>
          <section className="ei-card ei-riesgo" aria-label="Sin venir hace 14 días o más">
            <div className="ei-riesgo-cab">
              <span className="num">{dentroDeRiesgo}</span>
              <span>sin venir hace 14+ días</span>
              <button
                type="button"
                className="btn"
                disabled={!dentroDeRiesgo}
                aria-expanded={verAusentes}
                onClick={() => setVerAusentes((v) => !v)}
              >
                {verAusentes ? 'Ocultar' : 'Ver lista'}
              </button>
            </div>
            {verAusentes && (
              <ul className="ei-ausentes">
                {d.ausentes.slice(0, 40).map((m) => (
                  <li key={m.dni}>
                    <Link to={`/admin/alumnos/${m.dni}`}>{m.name}</Link>
                  </li>
                ))}
                {d.ausentes.length > 40 && <li className="ei-mas">y {d.ausentes.length - 40} más</li>}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function Kpi({
  etiqueta,
  valor,
  sub,
  cambio,
  destacado,
}: {
  etiqueta: string;
  valor: string;
  sub: string;
  /** Cambio contra el período anterior, en % (null = no se muestra). */
  cambio?: number | null;
  destacado?: boolean;
}) {
  return (
    <section className="ei-kpi">
      <div className="ei-kpi-etq">{etiqueta}</div>
      <div className="ei-kpi-valor">
        <span className={`num${destacado ? ' is-dest' : ''}`}>{valor}</span>
        {cambio !== null && cambio !== undefined && (
          <span className={`ei-delta ${cambio >= 0 ? 'es-sube' : 'es-baja'}`}>
            <IconArrowUp size={12} sw={3.4} style={{ transform: cambio >= 0 ? 'none' : 'rotate(180deg)' }} />
            {Math.abs(cambio)}%
          </span>
        )}
      </div>
      <span className="ei-kpi-sub">{sub}</span>
    </section>
  );
}
