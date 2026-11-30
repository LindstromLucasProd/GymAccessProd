import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IconActivity,
  IconCalendar,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconDumbbell,
  IconLogOut,
  IconMoon,
  IconPlay,
  IconPlus,
  IconSettings,
  IconSun,
} from '../../components/Icons';
import { InstallApp } from '../../components/InstallApp';
import { Modal } from '../../components/ui';
import { memberStatus, statusColor } from '../../data/store';
import { useActividad } from '../../hooks/useActividad';
import { useTheme } from '../../hooks/useTheme';
import { addDays, dayKey, diaSemana, fmtShort, fmtTime } from '../../lib/dates';
import { firstName, fmtDni } from '../../lib/format';
import { entrenamientosUltimoMes, sesionDeRutina, ultimoDeHoy } from '../../lib/inicioAlumno';
import { MAX_OWN_ROUTINES } from '../../lib/ejercicios';
import { studentPlanHoy, type PlanHoy } from '../../lib/api';
import { DIAS_LARGOS } from '../../lib/planSemanal';
import { NIVELES } from '../../lib/planRutina';
import type { Routine } from '../../data/types';
import { useStudent } from './StudentApp';
import { useSession, type WorkoutSession } from './session';

/** Pedido del plan de hoy. `plan` null = el gimnasio no publicó ninguno. */
type CargaPlan = { estado: 'cargando' } | { estado: 'error' } | { estado: 'listo'; plan: PlanHoy | null };

export default function StudentHome() {
  const { member: m, logout, stale, refresh } = useStudent();
  const { count: activos } = useActividad({ ms: 30000 });
  const today = dayKey();
  const { session, begin } = useSession();
  const navigate = useNavigate();
  const inProgress = !!session && !session.finished;
  /** Entrenamiento terminado que no se llegó a guardar (sin conexión): no se puede empezar otro encima. */
  const unsaved = !!session?.finished && !session.finished.saved;
  const s = memberStatus(m, today);
  const routine = m.routine;
  // Lo que toca hoy según el plan semanal del gimnasio (si el profe lo publicó).
  const [carga, setCarga] = useState<CargaPlan>({ estado: 'cargando' });
  const pedirPlan = useRef<() => void>(() => {});
  useEffect(() => {
    let vivo = true;
    // Si ya había un plan cargado, un fallo posterior no lo borra.
    const fallo = () => {
      if (vivo) setCarga((c) => (c.estado === 'listo' ? c : { estado: 'error' }));
    };
    const pedir = () => {
      setCarga((c) => (c.estado === 'error' ? { estado: 'cargando' } : c));
      studentPlanHoy()
        .then((plan) => {
          if (!plan && !navigator.onLine) return fallo();
          if (vivo) setCarga({ estado: 'listo', plan });
        })
        .catch(fallo);
    };
    const alVolver = () => {
      if (document.visibilityState === 'visible') pedir();
    };
    pedirPlan.current = pedir;
    pedir();
    window.addEventListener('online', pedir);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vivo = false;
      window.removeEventListener('online', pedir);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);
  const planHoy = carga.estado === 'listo' ? carga.plan : null;
  const [saliendo, setSaliendo] = useState(false);
  const empezar = (r: Routine) => {
    begin(r);
    // Si no arrancó porque hay uno sin guardar, /entrenar muestra ese para reintentar.
    navigate('/entrenar');
  };
  const textoEmpezar = unsaved ? 'Guardar pendiente' : inProgress ? 'Seguir' : null;

  const mes = useMemo(() => entrenamientosUltimoMes(m.workouts, today), [m.workouts, today]);
  /** La tarjeta principal: su estado sale solo de lo hecho con ESA rutina. */
  const tarjeta = (r: Routine) => {
    const enCurso = sesionDeRutina(session, r.id);
    const ultimo = ultimoDeHoy(m.workouts, r.id, today);
    return (
      <RutinaHoy
        routine={r}
        ultimo={ultimo}
        session={enCurso}
        otraEnCurso={inProgress && !enCurso ? session!.title : null}
        texto={textoEmpezar ?? (ultimo ? 'Repetir' : 'Empezar')}
        onEmpezar={() => empezar(r)}
      />
    );
  };

  // Semana de lunes a domingo, con los días entrenados.
  const semana = useMemo(() => {
    const lunes = addDays(today, -((diaSemana(today) + 6) % 7));
    const entrenados = new Set(m.workouts.map((w) => dayKey(w.at)));
    const dias = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, i) => {
      const k = addDays(lunes, i);
      return { l, k, n: Number(k.slice(-2)), done: entrenados.has(k), today: k === today, future: k > today };
    });
    return { dias, n: dias.filter((x) => x.done).length };
  }, [m.workouts, today]);
  const nivel = activos === null ? 0 : activos <= 15 ? 1 : activos <= 35 ? 2 : 3;

  const over = s.kind === 'over';
  const cardBg = over ? 'var(--noSoft)' : s.kind === 'soon' ? 'var(--ySoft)' : 'var(--s1)';
  const label = over
    ? s.days === 1
      ? 'día vencida'
      : 'días vencida'
    : s.days === 0
      ? 'último día de cuota'
      : s.days === 1
        ? 'día de cuota'
        : 'días de cuota';

  return (
    <div className="st st-home">
      <div className="st-top">
        <div className="st-hello">
          <span>Hola,</span>
          <span>{firstName(m.name)}</span>
        </div>
        <ProfileMenu name={m.name} dni={m.dni} onLogout={() => setSaliendo(true)} />
      </div>

      {stale && (
        <div className="st-unsaved st-stale" role="status">
          <span>No pudimos actualizar tus datos.</span>
          <button className="btn btn-s" onClick={() => refresh()}>
            Reintentar
          </button>
        </div>
      )}

      {unsaved && (
        <Link to="/entrenar" className="st-progress-link st-unsaved" style={{ background: 'var(--ySoft)' }}>
          <IconDumbbell size={26} sw={2.4} />
          <span>
            <b>Tu último entrenamiento no se guardó</b>
            <span>Tocá para reintentar</span>
          </span>
          <IconChevronRight size={22} sw={2.6} />
        </Link>
      )}

      {/* La rutina de hoy y el plan del gimnasio van juntos: en PC son una sola columna de la grilla. */}
      <div className="st-main">
        <h2 className="st-hoy-titulo">Entrenamiento de Hoy</h2>
        {routine ? (
          tarjeta(routine)
        ) : planHoy?.modo === 'sesion' ? (
          tarjeta(planHoy.routine)
        ) : carga.estado === 'cargando' ? (
          <section className="st-card st-rh-carga" aria-busy="true" aria-label="Cargando tu rutina de hoy">
            <span className="esq" style={{ width: '35%', height: 14 }} />
            <span className="esq" style={{ width: '70%', height: 28 }} />
            <span className="esq" style={{ height: 52, marginTop: 'auto' }} />
          </section>
        ) : carga.estado === 'error' ? (
          <section className="st-card st-empty st-routine" role="alert">
            <IconDumbbell size={40} sw={2} />
            <b className="st-empty-title">No pudimos cargar tu rutina de hoy</b>
            <span>Revisá tu conexión y probá de nuevo.</span>
            <button className="wk-cta st-empty-cta" onClick={() => pedirPlan.current()}>
              Reintentar
            </button>
          </section>
        ) : (
          <section className="st-card st-empty st-routine">
            <IconDumbbell size={40} sw={2} />
            <b className="st-empty-title">Rutina no asignada por profesor</b>
            <span>
              {m.myRoutines.length >= MAX_OWN_ROUTINES
                ? 'Podés entrenar con alguna de las rutinas que ya armaste.'
                : 'Mientras tanto, podés crear tu propia rutina.'}
            </span>
            <Link to={m.myRoutines.length >= MAX_OWN_ROUTINES ? '/rutinas' : '/rutinas/nueva'} className="wk-cta wk-complete st-empty-cta">
              <span>{m.myRoutines.length >= MAX_OWN_ROUTINES ? 'Ver mis rutinas' : 'Crear mi rutina'}</span>
              <IconPlus size={28} sw={2.6} />
            </Link>
          </section>
        )}

        {routine && planHoy?.modo === 'sesion' && <PlanHoyCard p={planHoy} onEmpezar={empezar} texto={textoEmpezar ?? 'Hacer esta'} />}
        {planHoy && planHoy.modo !== 'sesion' && <PlanHoyCard p={planHoy} onEmpezar={empezar} texto="" />}
      </div>

      <div className="st-side">
        <section className="st-card st-week">
          <div className="st-week-head">
            <b>Esta semana</b>
            <span className="num">{semana.n}</span>
            <span>{semana.n === 1 ? 'día entrenado' : 'días entrenados'}</span>
          </div>
          <div className="st-week-days">
            {semana.dias.map((x) => (
              <div key={x.k} className={`st-day${x.today ? ' is-today' : ''}${x.done ? ' is-done' : ''}${x.future ? ' is-future' : ''}`}>
                <span>{x.l}</span>
                <i className="num">{x.done ? <IconCheck size={16} sw={3.2} /> : x.n}</i>
              </div>
            ))}
          </div>
          <span className="st-week-foot">
            {mes} {mes === 1 ? 'entrenamiento' : 'entrenamientos'} en los últimos 30 días
          </span>
        </section>

        <div className="st-pair">
          <section className="st-card st-gym" role="status">
            <b>Ahora en el gimnasio</b>
            <div className="st-big">
              <span className="num">{activos ?? '–'}</span>
              <span>{activos === 1 ? 'persona entrenando' : 'personas entrenando'}</span>
            </div>
            <div className="st-bars" aria-hidden="true">
              {[1, 2, 3].map((k) => (
                <i key={k} className={k <= nivel ? 'on' : ''} />
              ))}
            </div>
            <span className="st-gym-level">{['Consultando…', 'Tranquilo', 'Moderado', 'Lleno'][nivel]}</span>
          </section>
          <section className="st-card st-cuota" style={{ background: cardBg }}>
            <b>Tu cuota</b>
            <div className="st-big">
              <span className="num" style={{ color: statusColor(s.kind) }}>
                {s.days}
              </span>
              <span>{label}</span>
            </div>
            <div className="st-cuota-bar" aria-hidden="true">
              <i
                style={{
                  // Vencida no quedan días: la barra no crece con el atraso.
                  width: `${over ? 4 : Math.max(4, Math.min(100, Math.round((s.days / 90) * 100)))}%`,
                  background: over ? 'var(--no)' : s.kind === 'soon' ? 'var(--warn)' : 'var(--tx2)',
                }}
              />
            </div>
            <span className="st-cuota-msg">
              {over
                ? 'Pasá por recepción para renovar'
                : s.kind === 'soon'
                  ? `Vence pronto · renová antes del ${fmtShort(m.paidUntil)}`
                  : `${m.planLabel} · vence ${fmtShort(m.paidUntil)}`}
            </span>
          </section>
        </div>

        <div className="st-links">
          <Link to="/rutinas" className="st-progress-link">
            <IconDumbbell size={26} sw={2.4} />
            <span>
              <b>Mis rutinas</b>
              <span>
                <b className="num">
                  {m.myRoutines.length}/{MAX_OWN_ROUTINES}
                </b>{' '}
                {m.myRoutines.length ? 'armadas por vos' : 'armá la tuya'}
              </span>
            </span>
            <IconChevronRight size={22} sw={2.6} />
          </Link>
          <Link to="/historial" className="st-progress-link">
            <IconActivity size={26} sw={2.4} />
            <span>
              <b>Mi historial</b>
              <span>
                <b className="num">{mes}</b> {mes === 1 ? 'entrenamiento' : 'entrenamientos'} en los últimos 30 días
              </span>
            </span>
            <IconChevronRight size={22} sw={2.6} />
          </Link>
        </div>
      </div>

      <InstallApp />

      {saliendo && (
        <Modal title="¿Cerrar sesión?" onClose={() => setSaliendo(false)}>
          <p className="st-salir">
            {inProgress
              ? 'Tenés un entrenamiento en curso. Si cerrás sesión, se pierde.'
              : unsaved
                ? 'Tu último entrenamiento no se guardó. Queda en este teléfono y se envía cuando vuelvas a ingresar con tu DNI.'
                : 'Para volver a entrar vas a necesitar tu DNI y tu PIN.'}
          </p>
          <div className="st-salir-acciones">
            <button className="btn btn-s" data-autofocus onClick={() => setSaliendo(false)}>
              Cancelar
            </button>
            <button className="btn st-salir-si" onClick={() => logout({ conservar: unsaved })}>
              Cerrar sesión
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Avatar con el nombre: abre el menú de perfil (ajustes, modo claro/oscuro, cerrar sesión). */
function ProfileMenu({ name, dni, onLogout }: { name: string; dni: string; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const { mode, toggle } = useTheme();
  const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const cerrar = () => {
    boton.current?.focus();
    setOpen(false);
  };
  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    // Tab: el foco vuelve al botón antes de cerrar, así sigue desde ahí.
    if (e.key === 'Tab') return cerrar();
    const lista = items();
    const i = lista.indexOf(document.activeElement as HTMLElement);
    const destino = ({ ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: lista.length - 1 } as Record<string, number>)[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    lista[(destino + lista.length) % lista.length]?.focus();
  };
  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const fuera = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') cerrar();
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const oscuro = mode === 'dark';
  return (
    <div className="st-profile" ref={ref}>
      <button
        ref={boton}
        className="st-profile-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label="Menú de perfil"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="st-avatar">{name.trim().charAt(0).toUpperCase()}</span>
        <span className="st-profile-name">{firstName(name)}</span>
        <IconChevronDown size={18} sw={2.4} />
      </button>
      {open && (
        <div className="st-menu" role="menu" ref={menu} onKeyDown={teclas}>
          <Link to="/ajustes" role="menuitem">
            <IconSettings size={20} sw={2.2} />
            <span>Ajustes</span>
          </Link>
          <button
            role="menuitem"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
              cerrar();
            }}
          >
            {oscuro ? <IconSun size={20} sw={2.2} /> : <IconMoon size={20} sw={2.2} />}
            <span>{oscuro ? 'Modo claro' : 'Modo oscuro'}</span>
          </button>
          <button
            role="menuitem"
            className="st-menu-out"
            onClick={() => {
              cerrar();
              onLogout();
            }}
          >
            <IconLogOut size={20} sw={2.2} />
            <span>Cerrar sesión</span>
            <small className="num">DNI {fmtDni(dni)}</small>
          </button>
        </div>
      )}
    </div>
  );
}

/** El nivel («Intermedio»), solo si la rutina lo trae. */
const nombreNivel = (r: Routine) => NIVELES.find((n) => n.id === (r.plan?.nivel ?? r.level))?.label;

/** El botón grande de una rutina: nivel, nombre, series, duración y play. Toda la tarjeta empieza. */
function TarjetaHoy({
  routine,
  antes,
  series,
  minutos,
  accion,
  avance,
  secundaria,
  onClick,
}: {
  routine: Routine;
  /** Estado o procedencia («En curso», «Plan del gimnasio»), delante del nivel. */
  antes?: string;
  series: string;
  minutos: string;
  accion: string;
  /** De 0 a 1, solo con la rutina en curso. */
  avance?: number;
  secundaria?: boolean;
  onClick: () => void;
}) {
  const arriba = [antes, nombreNivel(routine)].filter(Boolean).join(' · ');
  return (
    <button className={`st-hoy${secundaria ? ' is-secundaria' : ''}`} disabled={!routine.exercises.length} onClick={onClick}>
      <span className="st-hoy-cab">
        {arriba && <span className="st-hoy-nivel">{arriba}</span>}
        <span className="st-hoy-nombre">{routine.title}</span>
      </span>
      {avance !== undefined && (
        <span className="st-hoy-avance" aria-hidden="true">
          <i style={{ width: `${Math.round(avance * 100)}%` }} />
        </span>
      )}
      <span className="st-hoy-pie">
        <span className="st-hoy-datos num">
          {series} · {minutos}
        </span>
        <span className="st-hoy-accion">
          <span>{accion}</span>
          <span className="st-hoy-play" aria-hidden="true">
            <IconPlay size={24} sw={2.8} />
          </span>
        </span>
      </span>
    </button>
  );
}

const seriesDe = (r: Routine) => r.exercises.reduce((a, e) => a + e.sets, 0);
const duracion = (series: number) => `≈ ${Math.round(series * 2.6)} min`;
const cuantas = (n: number) => `${n} ${n === 1 ? 'serie' : 'series'}`;

/** La rutina de hoy en sus tres estados: sin empezar, en curso (con avance) y entrenada (con lo hecho). */
function RutinaHoy({
  routine,
  ultimo,
  session,
  otraEnCurso,
  texto,
  onEmpezar,
}: {
  routine: Routine;
  ultimo: { at: number; minutes: number; sets: number } | null;
  /** Llega solo si es de esta rutina. */
  session: WorkoutSession | null;
  /** Título de otra rutina en curso: el botón lleva a esa, no a la de la tarjeta. */
  otraEnCurso: string | null;
  texto: string;
  onEmpezar: () => void;
}) {
  const total = seriesDe(routine);
  const hechas = session ? session.done.reduce((a, x) => a + x.length, 0) : 0;
  const entrenada = session ? null : ultimo;
  return (
    <>
      <TarjetaHoy
        routine={routine}
        antes={session ? 'En curso' : entrenada ? `Entrenada hoy ${fmtTime(entrenada.at)}` : undefined}
        series={session ? `${hechas} de ${cuantas(total)}` : cuantas(entrenada ? entrenada.sets : total)}
        minutos={entrenada ? `${entrenada.minutes} min` : duracion(total)}
        accion={texto}
        avance={session ? hechas / Math.max(1, total) : undefined}
        onClick={onEmpezar}
      />
      {otraEnCurso && <span className="st-hoy-nota">Tenés en curso: {otraEnCurso}</span>}
      {!routine.exercises.length && <span className="st-hoy-nota">Esta rutina todavía no tiene ejercicios.</span>}
      <Link to="/rutinas" className="st-rh-otra">
        Hacer otra rutina
      </Link>
    </>
  );
}

/** El plan del gimnasio de hoy como opción secundaria, o el aviso de descanso / cerrado. */
function PlanHoyCard({ p, onEmpezar, texto }: { p: PlanHoy; onEmpezar: (r: Routine) => void; texto: string }) {
  if (p.modo !== 'sesion') {
    const dia = DIAS_LARGOS[p.diaSemana] ?? 'Hoy';
    const [titulo, sub] =
      p.modo === 'descanso'
        ? ['Hoy es día de descanso', 'Descanso activo: caminá, estirá o movete suave.']
        : p.modo === 'cerrado'
          ? ['Hoy el gimnasio está cerrado', 'Volvé mañana.']
          : ['Hoy no hay rutina cargada', 'Consultá con tu profe en el gimnasio.'];
    return (
      <section className="st-card st-plan">
        <div className="st-label">
          <IconCalendar size={18} sw={2.4} />
          <span>Plan del gimnasio · {dia}</span>
        </div>
        <b className="st-plan-titulo">{titulo}</b>
        <span className="st-plan-sub">{sub}</span>
      </section>
    );
  }
  const total = seriesDe(p.routine);
  return (
    <TarjetaHoy
      routine={p.routine}
      antes="Plan del gimnasio"
      series={cuantas(total)}
      minutos={duracion(total)}
      accion={texto}
      secundaria
      onClick={() => onEmpezar(p.routine)}
    />
  );
}
