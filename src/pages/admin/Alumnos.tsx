import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  IconAlert,
  IconCash,
  IconCheck,
  IconChevronDown,
  IconCompact,
  IconDownload,
  IconGrid,
  IconList,
  IconMessage,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconUserPlus,
  IconX,
} from '../../components/Icons';
import { MenuOrden } from '../../components/MenuOrden';
import { useAuth } from '../../data/auth';
import { memberStatus, statusLabel, useStore, type Status } from '../../data/store';
import { PLANS } from '../../data/types';
import { linkWhatsAppCuota, paisDeZona } from '../../lib/caja';
import { dayKey, fmtShort } from '../../lib/dates';
import { fmtDni } from '../../lib/format';
import { descargarAlumnos, renglonesAlumnos } from '../../lib/informeAlumnos';
import { refrescarMarca, useMarca } from '../../lib/marca';
import { coincideNombre, primerNombre } from '../../lib/nombres';
import { ORDENES, ORDEN_INICIAL, esOrden, type FilaAlumno, type OrdenId } from '../../lib/ordenAlumnos';
import { useZonaGimnasio } from '../../lib/zonaGimnasio';
import { useAdmin } from './AdminContext';
import './alumnos.css';

type F = 'todos' | 'vencidas' | 'por-vencer' | 'al-dia' | 'bajas';
const FILTROS: F[] = ['todos', 'vencidas', 'por-vencer', 'al-dia', 'bajas'];
const NOMBRE_FILTRO = { vencidas: 'Vencidos', 'por-vencer': 'Por vencer', 'al-dia': 'Al día', bajas: 'Bajas' } as const;
const PAGE = 60;
const ITEMS_ORDEN = (Object.keys(ORDENES) as OrdenId[]).map((id) => ({ id, label: ORDENES[id].label, sub: ORDENES[id].sub }));

/** Cómo se ve la lista. La elección queda guardada en este navegador. */
const VISTAS = [
  { id: 'lista', label: 'Lista', Icono: IconList },
  { id: 'tarjetas', label: 'Tarjetas', Icono: IconGrid },
  { id: 'compacta', label: 'Compacta', Icono: IconCompact },
] as const;
type Vista = (typeof VISTAS)[number]['id'];
const CLAVE_VISTA = 'gymaccess.alumnosVista';
function vistaGuardada(): Vista {
  try {
    const v = localStorage.getItem(CLAVE_VISTA);
    return VISTAS.find((x) => x.id === v)?.id ?? 'lista';
  } catch {
    return 'lista';
  }
}

const grupo = (s: Status): Exclude<F, 'todos' | 'bajas'> => (s.kind === 'over' ? 'vencidas' : s.kind === 'soon' ? 'por-vencer' : 'al-dia');

/** Lista de alumnos: el estado de cada cuota, a quién cobrarle y a quién avisarle por WhatsApp. */
export default function Alumnos() {
  const { db, today, loading, error, refresh } = useStore();
  const { canCreate, canMoney, name: usuario } = useAuth();
  const { openPayment, openAlta, toast } = useAdmin();
  const [params, setParams] = useSearchParams();
  const f = (FILTROS as string[]).includes(params.get('f') ?? '') ? (params.get('f') as F) : 'todos';
  const q = params.get('q') ?? '';
  const orden = esOrden(params.get('o')) ? (params.get('o') as OrdenId) : ORDEN_INICIAL;
  const [limit, setLimit] = useState(PAGE);
  const [vista, setVista] = useState<Vista>(vistaGuardada);
  const elegirVista = (v: Vista) => {
    setVista(v);
    try {
      localStorage.setItem(CLAVE_VISTA, v);
    } catch {
      /* sin almacenamiento: queda solo mientras la pantalla esté abierta */
    }
  };
  const [exp, setExp] = useState<'no' | 'exportando' | { archivo: string; cantidad: number }>('no');
  const [reintentando, setReintentando] = useState(false);

  // Los textos de WhatsApp del gimnasio solo llegan con la sesión del personal: se piden al abrir la lista.
  useEffect(() => {
    void refrescarMarca();
  }, []);

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
    setLimit(PAGE);
  };

  const todos = useMemo<FilaAlumno[]>(() => db.members.map((m) => ({ m, s: memberStatus(m, today) })), [db.members, today]);
  // Los dados de baja van aparte: no cuentan en «Todos» ni en los estados de la cuota.
  const bajas = useMemo<FilaAlumno[]>(() => db.bajas.map((m) => ({ m, s: memberStatus(m, today) })), [db.bajas, today]);
  const enBajas = f === 'bajas';
  const base = enBajas ? bajas : todos;
  const counts = useMemo(() => {
    const c = { todos: todos.length, vencidas: 0, 'por-vencer': 0, 'al-dia': 0 };
    for (const { s } of todos) c[grupo(s)]++;
    return c;
  }, [todos]);

  const lista = useMemo(() => {
    const texto = q.trim();
    // Solo números (con o sin puntos) = busca por DNI; con letras, por apellido y nombre.
    const porDni = /^[\d.\s]+$/.test(texto) ? texto.replace(/\D/g, '') : '';
    return base
      .filter(
        ({ m, s }) =>
          (f === 'todos' || f === 'bajas' || grupo(s) === f) &&
          (!texto || (porDni ? m.dni.includes(porDni) : coincideNombre(m.name, texto))),
      )
      .sort(ORDENES[orden].cmp);
  }, [base, f, q, orden]);

  // El aviso de «exportación lista» se va solo.
  useEffect(() => {
    if (typeof exp === 'string') return;
    const id = setTimeout(() => setExp('no'), 10_000);
    return () => clearTimeout(id);
  }, [exp]);

  const exportar = async () => {
    if (exp === 'exportando' || loading || enBajas || !lista.length) return;
    setExp('exportando');
    try {
      const archivo = await descargarAlumnos(renglonesAlumnos(lista), today, usuario ?? 'GymAccess');
      setExp({ archivo, cantidad: lista.length });
    } catch {
      setExp('no');
      toast('No se pudo armar el Excel. Probá de nuevo.', true);
    }
  };

  const reintentar = async () => {
    setReintentando(true);
    await refresh();
    setReintentando(false);
  };

  const hayAlumnos = db.members.length + db.bajas.length > 0;
  const hayError = Boolean(error) && !hayAlumnos;
  const vacio = !loading && !hayError && !hayAlumnos;
  const sinResultados = !loading && !hayError && hayAlumnos && !lista.length;
  const verLista = !loading && !hayError && lista.length > 0;
  const filtrado = f !== 'todos' || q.trim() !== '';
  const subtitulo = loading
    ? 'Cargando…'
    : hayError || vacio
      ? ''
      : enBajas
        ? `${lista.length} ${lista.length === 1 ? 'dado' : 'dados'} de baja`
        : filtrado
          ? `${lista.length} de ${todos.length} socios`
          : `${todos.length} socios`;
  const cifra = (n: number) => (loading ? '—' : n);

  return (
    <main className="page">
      <div className="al-wrap">
        <div className={`al${canCreate ? '' : ' al--sincobro'}`}>
          <header className="al-cab">
            <h1>Alumnos</h1>
            <span className="al-sub" aria-live="polite">
              {subtitulo}
            </span>
            <div className="al-acc-cab">
              {canMoney && (
                <button
                  type="button"
                  className="al-btn al-btn--sec"
                  aria-disabled={loading || exp === 'exportando' || enBajas || !lista.length}
                  onClick={exportar}
                >
                  <IconDownload size={18} sw={1.8} />
                  {exp === 'exportando' ? 'Exportando…' : 'Exportar a Excel'}
                </button>
              )}
              {canCreate && (
                <button type="button" className="al-btn al-btn--pri" onClick={() => openAlta()}>
                  <IconPlus size={18} sw={2.2} />
                  Nuevo alumno
                </button>
              )}
            </div>
          </header>

          <div className="al-barra">
            <div className="al-buscar">
              <label className="al-sr" htmlFor="buscar-alumnos">
                Buscar alumno por DNI o nombre
              </label>
              <IconSearch size={20} sw={1.8} />
              <input
                id="buscar-alumnos"
                type="search"
                placeholder="Buscar por DNI o nombre"
                autoComplete="off"
                value={q}
                onChange={(e) => set('q', e.target.value)}
              />
              {q && (
                <button type="button" className="al-buscar__x" aria-label="Borrar búsqueda" onClick={() => set('q', '')}>
                  <IconX size={20} sw={1.8} />
                </button>
              )}
            </div>
            <div className="al-chips" role="group" aria-label="Filtrar por estado">
              {(
                [
                  ['todos', 'Todos', ''],
                  ['vencidas', 'Vencidos', ' al-chip__n--no'],
                  ['por-vencer', 'Por vencer', ' al-chip__n--soon'],
                  ['al-dia', 'Al día', ''],
                  ['bajas', 'Bajas', ''],
                ] as const
              )
                // «Bajas» aparece recién cuando hay alguien dado de baja.
                .filter(([id]) => id !== 'bajas' || bajas.length > 0 || enBajas)
                .map(([id, etiqueta, color]) => (
                  <button
                    key={id}
                    type="button"
                    className={`al-chip${f === id ? ' is-on' : ''}`}
                    aria-pressed={f === id}
                    onClick={() => set('f', id === 'todos' ? '' : id)}
                  >
                    {etiqueta}
                    <span className={`al-chip__n${color}`}>{cifra(id === 'bajas' ? bajas.length : counts[id])}</span>
                  </button>
                ))}
            </div>
            <div className="al-vistas" role="group" aria-label="Vista">
              {VISTAS.map(({ id, label, Icono }) => (
                <button
                  key={id}
                  type="button"
                  className={`al-vista${vista === id ? ' is-on' : ''}`}
                  aria-pressed={vista === id}
                  aria-label={`Vista ${label.toLowerCase()}`}
                  title={label}
                  onClick={() => elegirVista(id)}
                >
                  <Icono size={20} sw={1.8} />
                </button>
              ))}
            </div>
            <div className="al-orden">
              <MenuOrden
                items={ITEMS_ORDEN}
                value={orden}
                onChange={(v) => set('o', v === ORDEN_INICIAL ? '' : v)}
                titulo="Ordenar alumnos"
              />
            </div>
          </div>

          {loading && <Esqueleto />}

          {hayError && (
            <Lista>
              <div className="al-panel">
                <div className="al-alerta" role="alert">
                  <IconAlert size={20} sw={1.8} />
                  <div>
                    <strong>No pudimos cargar los alumnos</strong>
                    <span>Puede ser la conexión a internet. Los datos están a salvo: probá de nuevo en un momento.</span>
                  </div>
                </div>
                <div className="al-panel__acc">
                  <button
                    type="button"
                    className="al-btn al-btn--sec"
                    aria-disabled={reintentando}
                    onClick={() => !reintentando && void reintentar()}
                  >
                    <IconRefresh size={18} sw={1.8} />
                    {reintentando ? 'Probando…' : 'Reintentar'}
                  </button>
                </div>
              </div>
            </Lista>
          )}

          {vacio && (
            <Lista aparece>
              <div className="al-panel">
                <div className="al-panel__ico">
                  <IconUserPlus size={26} sw={1.8} />
                </div>
                <h2>Todavía no hay alumnos</h2>
                <p>Cargá el primero y GymAccess empieza a avisarte quién está al día y a quién le toca pagar.</p>
                {canCreate && (
                  <div className="al-panel__acc">
                    <button type="button" className="al-btn al-btn--pri" onClick={() => openAlta()}>
                      <IconPlus size={18} sw={2.2} />
                      Nuevo alumno
                    </button>
                  </div>
                )}
              </div>
            </Lista>
          )}

          {sinResultados && (
            <Lista>
              <div className="al-panel" role="status">
                <div className="al-panel__ico">
                  <IconSearch size={26} sw={1.8} />
                </div>
                <h2>
                  {q.trim()
                    ? `Ningún alumno coincide con «${q.trim()}»`
                    : f === 'todos'
                      ? 'No hay alumnos activos'
                      : `No hay alumnos ${f === 'vencidas' ? 'vencidos' : f === 'por-vencer' ? 'por vencer' : f === 'bajas' ? 'dados de baja' : 'al día'}`}
                </h2>
                <p>
                  {q.trim()
                    ? `${f !== 'todos' ? `Buscamos solo en «${NOMBRE_FILTRO[f]}». ` : ''}Revisá cómo está escrito o probá con el DNI, sin puntos.`
                    : 'Cuando haya alumnos en este estado van a aparecer acá.'}
                </p>
                <div className="al-panel__acc">
                  <button type="button" className="al-btn al-btn--sec" onClick={() => (q.trim() ? set('q', '') : set('f', ''))}>
                    <IconX size={18} sw={1.8} />
                    {q.trim() ? 'Limpiar búsqueda' : 'Ver todos'}
                  </button>
                </div>
              </div>
            </Lista>
          )}

          {verLista && (
            <Lista aparece etiqueta="Lista de alumnos">
              {vista === 'lista' && <Encabezado bajas={enBajas} />}
              <div className={`al-cuerpo al-cuerpo--${vista}`}>
                {lista.slice(0, limit).map(({ m, s }) => (
                  <Fila
                    key={m.dni}
                    m={m}
                    s={s}
                    // La vista compacta es para mirar muchos de un vistazo: cobrar y avisar se hacen desde las otras o desde la ficha.
                    conAcciones={vista !== 'compacta' && !m.baja}
                    conCobro={canCreate}
                    onPay={() => openPayment(m.dni)}
                  />
                ))}
              </div>
              {lista.length > limit && (
                <div className="al-mas">
                  <button type="button" className="al-btn al-btn--sec" onClick={() => setLimit((l) => l + PAGE)}>
                    <IconChevronDown size={18} sw={1.8} />
                    Mostrar más · quedan {lista.length - limit}
                  </button>
                  <p>
                    Mostrando {limit} de {lista.length}
                  </p>
                </div>
              )}
            </Lista>
          )}
        </div>
      </div>

      {typeof exp === 'object' && (
        <div className="al-toast" role="status">
          <span className="al-ind" aria-hidden="true">
            <IconCheck size={16} sw={2.6} />
          </span>
          <div>
            <strong>Exportación lista</strong>
            <span>
              Se descargó {exp.archivo} · {exp.cantidad} alumnos
            </span>
          </div>
          <button type="button" className="al-btn al-btn--fan" onClick={exportar}>
            Descargar otra vez
          </button>
          <button type="button" className="al-btn al-btn--fan al-btn--ico" aria-label="Cerrar aviso" onClick={() => setExp('no')}>
            <IconX size={20} sw={1.8} />
          </button>
        </div>
      )}
    </main>
  );
}

function Lista({ children, aparece = false, etiqueta }: { children: ReactNode; aparece?: boolean; etiqueta?: string }) {
  return (
    <section className={`al-lista${aparece ? ' al-aparece' : ''}`} aria-label={etiqueta}>
      {children}
    </section>
  );
}

function Encabezado({ bajas }: { bajas: boolean }) {
  return (
    <div className="al-thead">
      <span />
      <span>Alumno</span>
      <span className="al-col-plan">Plan</span>
      <span>{bajas ? 'Baja' : 'Vence'}</span>
      <span>Estado</span>
      <span />
    </div>
  );
}

/** Filas grises mientras llegan los datos: nunca se muestra «0 alumnos» ni «no hay nadie» antes de saberlo. */
function Esqueleto() {
  const anchos = [138, 192, 246, 164, 216, 120, 186, 152, 204, 132];
  return (
    <section className="al-lista" aria-busy="true" aria-label="Cargando alumnos">
      <div className="al-thead" aria-hidden="true">
        <span />
        <span>Alumno</span>
        <span className="al-col-plan">Plan</span>
        <span>Vence</span>
        <span>Estado</span>
        <span />
      </div>
      <div className="al-cuerpo">
        {anchos.map((a, i) => (
          <div className="al-fila" key={i} aria-hidden="true">
            <span className="al-sk al-sk--c" />
            <div className="al-alumno">
              <span className="al-sk" style={{ width: a, height: 14 }} />
              <span className="al-sk" style={{ width: 84, height: 10, marginTop: 8 }} />
            </div>
            <div className="al-col-plan">
              <span className="al-sk" style={{ width: 60 + (a % 40), height: 12 }} />
            </div>
            <div>
              <span className="al-sk" style={{ width: 44, height: 12 }} />
            </div>
            <div>
              <span className="al-sk" style={{ width: 70 + (a % 50), height: 26 }} />
            </div>
            <div />
          </div>
        ))}
      </div>
    </section>
  );
}

const ESTADO_TEXTO = { over: 'Vencida', soon: 'Por vencer', ok: 'Al día' } as const;

function Indicador({ kind }: { kind: Status['kind'] }) {
  return (
    <div className="al-ind" role="img" aria-label={ESTADO_TEXTO[kind]}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {kind === 'over' && (
          <>
            <path d="M12 6.5v7" />
            <path d="M12 17.5h.01" />
          </>
        )}
        {kind === 'soon' && (
          <>
            <circle cx="12" cy="12" r="7.5" />
            <path d="M12 8v4l2.5 2" />
          </>
        )}
        {kind === 'ok' && <path d="M5.5 12.5 10 17l8.5-9.5" />}
      </svg>
    </div>
  );
}

/** Una fila: toda ella lleva a la ficha (el nombre es el enlace); Cobrar y WhatsApp quedan por encima. */
function Fila({
  m,
  s,
  conAcciones,
  conCobro,
  onPay,
}: {
  m: FilaAlumno['m'];
  s: Status;
  conAcciones: boolean;
  conCobro: boolean;
  onPay: () => void;
}) {
  const plan = PLANS[m.plan].short;
  const necesitaAviso = conAcciones && s.kind !== 'ok';
  const marca = useMarca();
  const pais = paisDeZona(useZonaGimnasio());
  const vencida = s.kind === 'over';
  const wa = necesitaAviso
    ? linkWhatsAppCuota(m.phone, primerNombre(m), plan, fmtShort(m.paidUntil), vencida, {
        gimnasio: marca.nombre,
        plantilla: vencida ? marca.mensajes?.vencida : marca.mensajes?.porVencer,
        pais,
      })
    : null;
  const ttId = `sin-tel-${m.dni}`;
  const fechaBaja = m.baja ? fmtShort(dayKey(new Date(m.baja).getTime())) : null;
  return (
    <div className={`al-fila al-fila--${fechaBaja ? 'baja' : s.kind}`}>
      {fechaBaja ? (
        <div className="al-ind" role="img" aria-label="Dado de baja">
          <IconX size={16} sw={2.6} />
        </div>
      ) : (
        <Indicador kind={s.kind} />
      )}
      <div className="al-alumno">
        <Link to={`/admin/alumnos/${m.dni}`} className="al-nombre">
          {m.name}
        </Link>
        <span className="al-dni">
          DNI {fmtDni(m.dni)}
          <span className="al-solo-md"> · {plan}</span>
          <span className="al-solo-sm">{fechaBaja ? ` · baja ${fechaBaja}` : ` · vence ${fmtShort(m.paidUntil)}`}</span>
        </span>
      </div>
      <div className="al-col-plan al-t2">{plan}</div>
      <div className="al-vence">{fechaBaja ?? fmtShort(m.paidUntil)}</div>
      <div className="al-dias">
        {fechaBaja ? (
          <span className="al-dias__u">de baja</span>
        ) : (
          <>
            <span className="al-dias__n">{s.kind !== 'over' && s.days === 0 ? 'Hoy' : s.days}</span>
            <span className="al-dias__u">{statusLabel(s)}</span>
          </>
        )}
      </div>
      <div className="al-acc">
        {necesitaAviso && conCobro && (
          <button type="button" className="al-btn al-btn--sec" aria-label={`Cobrar a ${m.name}`} onClick={onPay}>
            <IconCash size={18} sw={1.8} />
            Cobrar
          </button>
        )}
        {necesitaAviso &&
          (wa ? (
            <a className="al-btn al-btn--sec al-wa" href={wa} target="_blank" rel="noreferrer noopener" aria-label={`WhatsApp a ${m.name}`}>
              <IconMessage size={18} sw={1.8} />
              <span className="al-btn__txt">WhatsApp</span>
            </a>
          ) : (
            <span className="al-tt">
              <button
                type="button"
                className="al-btn al-btn--sec al-wa"
                aria-disabled="true"
                aria-label={`WhatsApp a ${m.name}`}
                aria-describedby={ttId}
              >
                <IconMessage size={18} sw={1.8} />
                <span className="al-btn__txt">WhatsApp</span>
              </button>
              <span className="al-tt__b" role="tooltip" id={ttId}>
                Este alumno no tiene teléfono cargado
              </span>
            </span>
          ))}
      </div>
    </div>
  );
}
