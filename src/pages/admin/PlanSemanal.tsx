import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as PointerEv } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IconAlert,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconGrip,
  IconMoon,
  IconPlus,
  IconSearch,
  IconX,
} from '../../components/Icons';
import { useStore } from '../../data/store';
import { addDays, diaDelMes } from '../../lib/dates';
import { NIVELES, OBJETIVOS } from '../../lib/planRutina';
import {
  DIAS_CORTOS,
  DIAS_LARGOS,
  avisosSemana,
  cambiarModo,
  cambiosEntre,
  copiarSemana,
  infoDe,
  lunesDe,
  normalizarSemana,
  planDeSemana,
  poner,
  quitar,
  sesionesDe,
  vaciarDia,
  type FilaSemana,
  type Hueco,
  type InfoSesion,
  type Pieza,
  type Semana,
} from '../../lib/planSemanal';
import { errMsg, supabase } from '../../lib/supabase';
import { useAdmin } from './AdminContext';
import './planSemanal.css';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const ETIQUETA_HUECO: Record<Hueco, string> = { todos: 'TODOS', h: 'HOMBRES', m: 'MUJERES' };
type Local = { plan: Semana; repetir: boolean };

/** true en pantallas táctiles (celular y tablet): ahí no andan bien el arrastrar y soltar del navegador, así que se usa un arrastre propio. */
function useTactil() {
  const q = '(pointer: coarse)';
  const [t, setT] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setT(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return t;
}

/** Ícono de candado (gimnasio cerrado). */
function IconCandado({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

/**
 * Plan semanal: qué sesión (un día de una rutina) toca cada día, para todos o por género. Se arma arrastrando sesiones,
 * se publica, y la app del alumno muestra «Tu rutina de hoy» según su género. La rutina individual tiene prioridad.
 */
export default function PlanSemanal() {
  const { db, today, loading } = useStore();
  const { toast } = useAdmin();
  const navigate = useNavigate();

  const [filas, setFilas] = useState<FilaSemana[]>([]);
  const [cargando, setCargando] = useState(true);
  const [sinTabla, setSinTabla] = useState(false);
  const [off, setOff] = useState(0);
  const [locales, setLocales] = useState<Record<string, Local>>({});
  const [q, setQ] = useState('');
  const [mq, setMq] = useState('');
  const [modal, setModal] = useState<{ dia: number; hueco: Hueco } | null>(null);
  const [arrastre, setArrastre] = useState<Pieza | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [publicando, setPublicando] = useState(false);
  const tactil = useTactil();
  /** La pieza que lleva el dedo (arrastre táctil), para dibujarla debajo del dedo. */
  const [flotante, setFlotante] = useState<{ x: number; y: number; texto: string } | null>(null);
  const sobreRef = useRef<string | null>(null);
  const limpiarToque = useRef<(() => void) | null>(null);
  useEffect(() => () => limpiarToque.current?.(), []);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from('plan_semanal').select('semana,borrador,publicado,repetir').order('semana');
    setCargando(false);
    if (error) {
      setSinTabla(true);
      return;
    }
    setSinTabla(false);
    setFilas(
      (data ?? []).map((r: { semana: string; borrador: unknown; publicado: unknown; repetir: boolean }) => ({
        semana: r.semana,
        borrador: normalizarSemana(r.borrador),
        publicado: r.publicado ? normalizarSemana(r.publicado) : null,
        repetir: r.repetir,
      })),
    );
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const lunesHoy = lunesDe(today);
  const semana = addDays(lunesHoy, off * 7);
  const guardada = useMemo(() => planDeSemana(filas, semana, 'borrador'), [filas, semana]);
  const publicada = useMemo(() => planDeSemana(filas, semana, 'publicado'), [filas, semana]);
  const fila = filas.find((f) => f.semana === semana);
  const actual: Local = locales[semana] ?? { plan: guardada.plan, repetir: fila?.repetir ?? true };
  const plan = actual.plan;
  const cambios = cambiosEntre(plan, publicada.plan) + (fila && fila.publicado && fila.repetir !== actual.repetir ? 1 : 0);
  const avisos = avisosSemana(plan);
  const sesiones = useMemo(() => sesionesDe(db.routines), [db.routines]);

  // Avisa antes de cerrar la pestaña con cambios sin publicar.
  const hayLocales = Object.keys(locales).length > 0;
  useEffect(() => {
    if (!hayLocales) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, [hayLocales]);

  const editar = (fn: (s: Semana) => Semana) => setLocales((l) => ({ ...l, [semana]: { ...actual, plan: fn(plan) } }));

  // ——— Arrastrar ———
  const empezar = (e: DragEvent, p: Pieza) => {
    e.dataTransfer.effectAllowed = 'copyMove';
    try {
      e.dataTransfer.setData('text/plain', JSON.stringify(p));
    } catch {
      /* algunos navegadores no dejan */
    }
    setTimeout(() => setArrastre(p), 0);
  };
  const terminar = () => {
    setArrastre(null);
    setSobre(null);
  };
  const destino = (dia: number, hueco: Hueco) => ({
    'data-destino': `${dia}-${hueco}`,
    onDragOver: (e: DragEvent) => {
      if (!arrastre) return;
      e.preventDefault();
      const k = `${dia}-${hueco}`;
      if (sobre !== k) setSobre(k);
    },
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
      if (sobre === `${dia}-${hueco}`) setSobre(null);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      if (arrastre) editar((s) => poner(s, dia, hueco, arrastre));
      terminar();
    },
  });

  // ——— Arrastre con el dedo (celular y tablet) ———
  // Se levanta una pieza manteniéndola apretada un momento (así no se confunde con deslizar la pantalla), se lleva sobre un día
  // y se suelta. Cerca de los bordes la pantalla y la semana se mueven solas. Si el dedo se mueve antes, es un deslizamiento normal.
  const editarRef = useRef(editar);
  editarRef.current = editar;
  const empezarToque = (e: PointerEv, p: Pieza, texto: string) => {
    if (e.button > 0 || limpiarToque.current || (e.target as HTMLElement).closest('button')) return;
    const id = e.pointerId;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const conMouse = e.pointerType === 'mouse';
    let ult = { x: x0, y: y0 };
    let activo = false;
    let raf = 0;
    const bloquear = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
    };
    const marcar = () => {
      const k = document.elementFromPoint(ult.x, ult.y)?.closest<HTMLElement>('[data-destino]')?.dataset.destino ?? null;
      if (k !== sobreRef.current) {
        sobreRef.current = k;
        setSobre(k);
      }
    };
    const vuelta = () => {
      if (!activo) return;
      const caja = document.querySelector('.ps-dias-scroll');
      if (caja) {
        const r = caja.getBoundingClientRect();
        if (ult.y > r.top - 20 && ult.y < r.bottom + 20) {
          if (ult.x < r.left + 48) caja.scrollLeft -= 9;
          else if (ult.x > r.right - 48) caja.scrollLeft += 9;
        }
      }
      if (ult.y < 72) window.scrollBy(0, -10);
      else if (ult.y > window.innerHeight - 72) window.scrollBy(0, 10);
      marcar();
      raf = requestAnimationFrame(vuelta);
    };
    const activar = () => {
      activo = true;
      setArrastre(p);
      setFlotante({ ...ult, texto });
      window.addEventListener('touchmove', bloquear, { passive: false });
      navigator.vibrate?.(12);
      raf = requestAnimationFrame(vuelta);
    };
    const timer = conMouse ? 0 : window.setTimeout(activar, 280);
    const fin = (aplicar: boolean) => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      window.removeEventListener('touchmove', bloquear);
      limpiarToque.current = null;
      const k = sobreRef.current;
      const llevaba = activo;
      activo = false;
      sobreRef.current = null;
      setFlotante(null);
      terminar();
      if (aplicar && llevaba && k) {
        const [d, h] = k.split('-');
        editarRef.current((s) => poner(s, Number(d), h as Hueco, p));
      }
    };
    const mover = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return;
      ult = { x: ev.clientX, y: ev.clientY };
      if (!activo) {
        const lejos = Math.hypot(ult.x - x0, ult.y - y0);
        if (conMouse && lejos > 6) activar();
        else if (!conMouse && lejos > 10) fin(false); // deslizó: es un scroll
        return;
      }
      setFlotante({ ...ult, texto });
      marcar();
    };
    const soltar = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId === id) fin(ev.type === 'pointerup');
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    limpiarToque.current = () => fin(false);
  };
  /** Lo que hay que ponerle a algo que se puede arrastrar: el arrastre del navegador con mouse, el propio con el dedo. */
  const agarre = (p: Pieza, texto: string) =>
    tactil
      ? {
          onPointerDown: (e: PointerEv) => empezarToque(e, p, texto),
          onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
        }
      : { draggable: true, onDragStart: (e: DragEvent) => empezar(e, p), onDragEnd: terminar };

  // ——— Publicar ———
  const publicar = async () => {
    if (!cambios) return toast('No hay cambios para publicar');
    if (sinTabla) return toast('Falta actualizar la base de datos (schema.sql) para guardar el plan', true);
    setPublicando(true);
    const { error } = await supabase
      .from('plan_semanal')
      .upsert({ semana, borrador: plan, publicado: plan, repetir: actual.repetir, actualizado: new Date().toISOString() });
    setPublicando(false);
    if (error) return toast(`No se pudo publicar: ${errMsg(error)}`, true);
    await cargar();
    setLocales((l) => {
      const n = { ...l };
      delete n[semana];
      return n;
    });
    toast(
      avisos.length
        ? `Plan publicado · ${avisos.length} ${avisos.length === 1 ? 'aviso pendiente' : 'avisos pendientes'}`
        : 'Plan publicado · la app ya muestra «Tu rutina de hoy»',
    );
  };
  const copiarAnterior = () => {
    const prev = locales[addDays(semana, -7)]?.plan ?? planDeSemana(filas, addDays(semana, -7), 'borrador').plan;
    setLocales((l) => ({ ...l, [semana]: { ...actual, plan: copiarSemana(prev) } }));
    toast('Semana anterior copiada · revisá y publicá');
  };
  const alternarRepetir = () => {
    setLocales((l) => ({ ...l, [semana]: { ...actual, repetir: !actual.repetir } }));
    toast(actual.repetir ? 'Ya no se repite: cada semana se arma aparte' : 'Este plan se repite todas las semanas');
  };
  const elegirEspecial = (tipo: 'descanso' | 'cerrado') => {
    if (!modal) return;
    editar((p) => poner(p, modal.dia, modal.hueco, { tipo }));
    toast(`${tipo === 'descanso' ? 'Descanso' : 'Gimnasio cerrado'} → ${DIAS_LARGOS[modal.dia]}`);
    setModal(null);
  };
  const elegir = (s: InfoSesion) => {
    if (!modal) return;
    editar((p) => poner(p, modal.dia, modal.hueco, { tipo: 'sesion', sesion: s.sesion }));
    toast(`${s.nombre} → ${DIAS_LARGOS[modal.dia]}`);
    setModal(null);
  };

  // ——— Encabezado de la semana ———
  const domingo = addDays(semana, 6);
  const etiquetaSemana = `${diaDelMes(semana)} – ${diaDelMes(domingo)} ${MESES[Number(domingo.slice(5, 7)) - 1]}`;
  const subSemana =
    off === 0
      ? 'Esta semana'
      : off === 1
        ? 'Próxima semana'
        : off === -1
          ? 'Semana pasada'
          : off > 0
            ? `En ${off} semanas`
            : `Hace ${-off} semanas`;
  const heredada = !fila && guardada.desde && guardada.desde !== semana;

  const agrupar = (texto: string) => {
    const t = texto.trim().toLowerCase();
    const grupos = new Map<string, InfoSesion[]>();
    for (const s of sesiones) {
      if (t && !`${s.rutina} ${s.nombre}`.toLowerCase().includes(t)) continue;
      const k = s.sesion.rutina;
      grupos.set(k, [...(grupos.get(k) ?? []), s]);
    }
    return [...grupos.values()];
  };

  return (
    <main className="ps">
      <header className="ps-head">
        <div className="ps-titulo">
          <nav className="ps-migas" aria-label="Dónde estás">
            <Link to="/admin/rutinas">Rutinas</Link>
            <span>›</span>
            <b>Plan semanal</b>
          </nav>
          <h1>Plan semanal</h1>
        </div>
        <div className="ps-semana">
          <button type="button" onClick={() => setOff((o) => o - 1)} title="Semana anterior" aria-label="Semana anterior">
            <IconChevronLeft size={18} sw={2.6} />
          </button>
          <div>
            <b className="num">{etiquetaSemana}</b>
            <span className={off === 0 ? 'is-y' : ''}>{subSemana}</span>
          </div>
          <button type="button" onClick={() => setOff((o) => o + 1)} title="Semana siguiente" aria-label="Semana siguiente">
            <IconChevronRight size={18} sw={2.6} />
          </button>
        </div>
        <button type="button" className="ps-btn" onClick={alternarRepetir} aria-pressed={actual.repetir}>
          <span className={`ps-switch${actual.repetir ? ' is-on' : ''}`} aria-hidden="true">
            <i />
          </span>
          Repetir cada semana
        </button>
        <button type="button" className="ps-btn" onClick={copiarAnterior}>
          <IconCopy size={18} sw={2.3} />
          Copiar semana anterior
        </button>
        <button type="button" className={`ps-btn${cambios ? ' is-y' : ' is-quieto'}`} onClick={publicar} disabled={publicando}>
          <IconCheck size={18} sw={3} />
          {cambios ? 'Publicar' : 'Publicado'}
          {cambios > 0 && <b className="ps-cuenta num">{cambios}</b>}
        </button>
      </header>

      {(cambios > 0 || avisos.length > 0 || sinTabla || heredada) && (
        <div className="ps-avisos">
          {sinTabla && !cargando && (
            <span className="ps-aviso is-no">Falta actualizar la base de datos (schema.sql): el plan todavía no se puede guardar.</span>
          )}
          {cambios > 0 && (
            <span className="ps-aviso is-y">
              <i />
              {cambios} {cambios === 1 ? 'cambio' : 'cambios'} sin publicar · los alumnos todavía ven la versión anterior
            </span>
          )}
          {heredada && cambios === 0 && (
            <span className="ps-aviso">Esta semana repite el plan de la semana del {diaDelMes(guardada.desde!)}.</span>
          )}
          {avisos.slice(0, 3).map((a) => (
            <span key={a} className="ps-aviso is-warn">
              <IconAlert size={15} sw={2.6} />
              {a}
            </span>
          ))}
        </div>
      )}

      <div className={`ps-cuerpo${arrastre ? ' is-arrastrando' : ''}`} aria-busy={cargando || loading}>
        <div className="ps-dias-scroll">
          <div className="ps-dias">
            {plan.map((d, i) => {
              const fecha = addDays(semana, i);
              const esHoy = fecha === today;
              const especial = d.modo === 'descanso' || d.modo === 'cerrado';
              const huecos: Hueco[] = d.modo === 'genero' ? ['h', 'm', 'todos'] : d.modo === 'todos' ? ['todos'] : [];
              const spSobre = sobre === `${i}-todos`;
              return (
                <section key={i} className={`ps-dia${esHoy ? ' is-hoy' : ''}`} aria-label={`${DIAS_LARGOS[i]} ${diaDelMes(fecha)}`}>
                  <div className="ps-dia-head">
                    <span>{DIAS_CORTOS[i]}</span>
                    <b className="num">{diaDelMes(fecha)}</b>
                    {esHoy && <em>HOY</em>}
                  </div>
                  {!especial && (
                    <div className="ps-seg" role="group" aria-label={`Para quién es el ${DIAS_LARGOS[i]}`}>
                      {(
                        [
                          ['todos', 'Todos'],
                          ['genero', 'H / M'],
                        ] as const
                      ).map(([m, label]) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={d.modo === m}
                          className={d.modo === m ? 'is-on' : ''}
                          onClick={() => editar((s) => cambiarModo(s, i, m))}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  {huecos.map((h) => {
                    const info = infoDe(sesiones, d[h]);
                    const chico = d.modo === 'genero' && h === 'todos';
                    const enSobre = sobre === `${i}-${h}`;
                    const moviendo = arrastre?.tipo === 'mover' && arrastre.dia === i && arrastre.hueco === h;
                    return (
                      <div key={h} className={`ps-hueco${chico ? ' is-chico' : ''}${enSobre ? ' is-sobre' : ''}`} {...destino(i, h)}>
                        <span className="ps-hueco-tit">{chico ? 'SIN GÉNERO CARGADO' : ETIQUETA_HUECO[h]}</span>
                        {d[h] ? (
                          <div
                            className="ps-ses"
                            {...agarre(
                              { tipo: 'mover', sesion: d[h]!, dia: i, hueco: h },
                              info ? `${info.rutina} · ${info.nombre}` : 'Sesión',
                            )}
                            style={{
                              background: info ? `var(--g-${info.objetivo}S)` : 'var(--s2)',
                              opacity: moviendo ? 0.35 : 1,
                            }}
                          >
                            <i style={{ background: info ? `var(--g-${info.objetivo})` : 'var(--s3)' }} />
                            <div>
                              <small style={{ color: info ? `var(--g-${info.objetivo})` : 'var(--tx2)' }}>
                                {info?.rutina ?? (loading ? 'Cargando…' : 'Rutina que ya no existe')}
                              </small>
                              <b>{info?.nombre ?? '—'}</b>
                              <span className="ps-ses-datos">
                                {info && (
                                  <>
                                    <span className="num">
                                      {info.minutos}
                                      <small> min</small>
                                    </span>
                                    <span className="num">
                                      {info.ejercicios}
                                      <small> ej.</small>
                                    </span>
                                  </>
                                )}
                              </span>
                            </div>
                            <button
                              type="button"
                              title="Quitar"
                              aria-label={`Quitar la sesión del ${DIAS_LARGOS[i]}`}
                              onClick={() => editar((s) => quitar(s, i, h))}
                            >
                              <IconX size={13} sw={3} />
                            </button>
                          </div>
                        ) : (
                          <div className={`ps-vacio${arrastre ? ' is-arrastre' : ''}`}>
                            <span>{arrastre ? 'Soltá acá' : chico ? 'Opcional: si falta, no ven rutina' : 'Arrastrá una sesión'}</span>
                            <button type="button" onClick={() => (setModal({ dia: i, hueco: h }), setMq(''))}>
                              Elegir
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {especial && (
                    <div
                      className={`ps-especial${spSobre ? ' is-sobre' : ''}${d.modo === 'cerrado' ? ' is-cerrado' : ''}`}
                      {...destino(i, 'todos')}
                    >
                      <div className="ps-especial-ico">
                        {d.modo === 'descanso' ? <IconMoon size={22} sw={2.2} /> : <IconCandado size={22} />}
                      </div>
                      <b>{d.modo === 'descanso' ? 'Descanso' : 'Gimnasio cerrado'}</b>
                      <span>
                        {d.modo === 'descanso' ? 'La app muestra un día de descanso activo.' : 'La app avisa que hoy está cerrado.'}
                      </span>
                      <button type="button" onClick={() => editar((s) => vaciarDia(s, i))}>
                        Quitar
                      </button>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        <aside className="ps-lado">
          <b className="ps-lado-tit">Sesiones</b>
          {tactil && (
            <span className="ps-pista">
              Mantené apretada una sesión y arrastrala hasta el día. También podés usar «Elegir» en cada día.
            </span>
          )}
          {
            <>
              <label className="ps-buscar">
                <IconSearch size={17} sw={2.4} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar sesión o rutina"
                  aria-label="Buscar sesión o rutina"
                />
              </label>
              <div className="ps-especiales">
                <div {...agarre({ tipo: 'descanso' }, 'Descanso')}>
                  <IconMoon size={17} sw={2.3} />
                  Descanso
                </div>
                <div {...agarre({ tipo: 'cerrado' }, 'Gimnasio cerrado')} className="is-no">
                  <IconCandado size={17} />
                  Cerrado
                </div>
              </div>
              <button type="button" className="ps-nueva" onClick={() => navigate('/admin/rutinas/nueva')}>
                <IconPlus size={16} sw={3} /> Sesión nueva
              </button>
              <span className="ps-etq">DESDE LA BIBLIOTECA · ARRASTRÁ</span>
              <div className="ps-lib">
                {agrupar(q).map((g) => (
                  <div key={g[0].sesion.rutina} className="ps-lib-rutina">
                    <div className="ps-lib-tit">
                      <i style={{ background: `var(--g-${g[0].objetivo})` }} />
                      <b>{g[0].rutina}</b>
                      <span>{OBJETIVOS[g[0].objetivo]}</span>
                    </div>
                    {g.map((s) => {
                      const levantada =
                        arrastre?.tipo === 'sesion' && arrastre.sesion.rutina === s.sesion.rutina && arrastre.sesion.dia === s.sesion.dia;
                      return (
                        <div
                          key={s.sesion.dia}
                          className={`ps-lib-ses${levantada ? ' is-levantada' : ''}`}
                          {...agarre({ tipo: 'sesion', sesion: s.sesion }, `${s.rutina} · ${s.nombre}`)}
                        >
                          <IconGrip size={14} sw={2.2} />
                          <span>{s.nombre}</span>
                          <b className="num">{s.minutos}′</b>
                        </div>
                      );
                    })}
                  </div>
                ))}
                {loading && <span className="ps-lib-vacia">Cargando rutinas…</span>}
                {!loading && !sesiones.length && (
                  <span className="ps-lib-vacia">
                    Todavía no hay rutinas publicadas. Armá una con <Link to="/admin/rutinas/nueva">Nueva rutina</Link>.
                  </span>
                )}
                {sesiones.length > 0 && !agrupar(q).length && <span className="ps-lib-vacia">Ninguna sesión coincide.</span>}
              </div>
            </>
          }
        </aside>
      </div>

      {flotante && (
        <div className="ps-flotante" style={{ left: flotante.x, top: flotante.y }} aria-hidden="true">
          {flotante.texto}
        </div>
      )}

      {modal && (
        <div className="ps-fondo" onClick={() => setModal(null)}>
          <div className="ps-modal" role="dialog" aria-modal="true" aria-label="Elegir sesión" onClick={(e) => e.stopPropagation()}>
            <div className="ps-modal-head">
              <div>
                <h2>Elegir sesión</h2>
                <span>
                  {DIAS_LARGOS[modal.dia]} {diaDelMes(addDays(semana, modal.dia))} ·{' '}
                  {plan[modal.dia].modo === 'genero'
                    ? modal.hueco === 'todos'
                      ? 'Sin género cargado'
                      : modal.hueco === 'h'
                        ? 'Hombres'
                        : 'Mujeres'
                    : 'Todos'}
                </span>
              </div>
              <button type="button" onClick={() => setModal(null)} aria-label="Cerrar">
                <IconX size={18} sw={2.6} />
              </button>
            </div>
            <label className="ps-buscar is-grande">
              <IconSearch size={18} sw={2.4} />
              <input
                autoFocus
                value={mq}
                onChange={(e) => setMq(e.target.value)}
                placeholder="Buscar sesión o rutina"
                aria-label="Buscar sesión o rutina"
              />
            </label>
            <div className="ps-modal-especiales">
              <button type="button" onClick={() => elegirEspecial('descanso')}>
                <IconMoon size={16} sw={2.3} /> Día de descanso
              </button>
              <button type="button" className="is-no" onClick={() => elegirEspecial('cerrado')}>
                <IconCandado size={16} /> Gimnasio cerrado
              </button>
            </div>
            <div className="ps-modal-lista">
              {agrupar(mq).map((g) => (
                <div key={g[0].sesion.rutina} className="ps-modal-rutina">
                  <div className="ps-modal-rtit">
                    <span className="ps-objetivo" style={{ background: `var(--g-${g[0].objetivo}S)`, color: `var(--g-${g[0].objetivo})` }}>
                      <i />
                      {OBJETIVOS[g[0].objetivo]}
                    </span>
                    <b>{g[0].rutina}</b>
                    {g[0].nivel && <span>{NIVELES.find((n) => n.id === g[0].nivel)?.label}</span>}
                  </div>
                  <div className="ps-modal-ses">
                    {g.map((s) => (
                      <button key={s.sesion.dia} type="button" onClick={() => elegir(s)}>
                        <b>{s.nombre}</b>
                        <span>
                          {s.minutos} min · {s.ejercicios} ejercicios
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {!agrupar(mq).length && (
                <span className="ps-lib-vacia">
                  {loading ? 'Cargando rutinas…' : sesiones.length ? 'Ninguna sesión coincide.' : 'Todavía no hay rutinas publicadas.'}
                </span>
              )}
            </div>
            <div className="ps-modal-pie">
              <button type="button" className="ps-btn is-y" onClick={() => navigate('/admin/rutinas/nueva')}>
                <IconPlus size={16} sw={3} /> Sesión nueva
              </button>
              <span style={{ flex: 1 }} />
              <button type="button" className="ps-btn" onClick={() => setModal(null)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
