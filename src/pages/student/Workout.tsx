import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { IconCheck, IconChevronLeft, IconClock, IconList, IconMore } from '../../components/Icons';
import { useNow } from '../../hooks/useNow';
import { rangoGrupo } from '../../lib/entreno/grupos';
import { estadoEjercicio, type WorkoutSession } from '../../lib/entreno/sesion';
import { fmtVolumen } from '../../lib/format';
import CorregirSerie from './entrenar/CorregirSerie';
import Descanso from './entrenar/Descanso';
import { DescansoActivoContext, FocoPrevioContext } from './entrenar/descansoActivo';
import ListaEjercicios from './entrenar/ListaEjercicios';
import MenuEntreno from './entrenar/MenuEntreno';
import Pie, { AvisoDescanso } from './entrenar/Pie';
import Planilla from './entrenar/Planilla';
import Tablero from './entrenar/Tablero';
import './entrenar/entrenar.css';
import { useStudent } from './StudentApp';
import { fmtClock } from '../../lib/entreno/formato';
import { useSession } from './session';

/** Hoja que está abierta sobre la pantalla de entrenar (como mucho una). */
type Abierta = { t: 'lista' } | { t: 'menu' } | { t: 'corregir'; ex: number; k: number };

/** Entrenamiento en curso. El progreso vive en la sesión: se puede salir y volver. */
export default function Workout() {
  const { session: w, saving, saveError, dispatch, discard, retrySave } = useSession();
  const navigate = useNavigate();
  const { member } = useStudent();
  const unit = member.settings.unit;
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [abierta, setAbierta] = useState<Abierta | null>(null);
  // Lo que informa el descanso: si hay uno corriendo y si se ve a pantalla completa.
  const [desc, setDesc] = useState({ activo: false, completa: false });
  const pantalla = useRef<HTMLDivElement>(null);
  const hayHoja = abierta !== null;
  const { activo: descansoActivo, completa: descansoCompleto } = desc;

  // El botón que abrió la hoja, guardado ANTES de aplicar `inert` (al volverse inerte el navegador puede soltarle el foco).
  // Layout y declarado antes que el de abajo: corre primero, y la hoja (efecto normal) lo lee después.
  const focoPrevio = useRef<HTMLElement | null>(null);
  // Último botón tocado en la pantalla, anotado en la fase de captura del clic. En Safari/iOS tocar un botón
  // no lo enfoca, así que el foco no sirve de respaldo: el disparador se toma del propio clic.
  const ultimoBoton = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!hayHoja) {
      focoPrevio.current = null;
      return;
    }
    // Con el disparador ya guardado por el clic, se conserva. Sin él (sin evento), respaldo: lo que tiene el foco.
    if (focoPrevio.current) return;
    const f = document.activeElement;
    focoPrevio.current = f instanceof HTMLElement && f !== document.body ? f : null;
  }, [hayHoja]);
  const abrirHoja = (a: Abierta) => {
    focoPrevio.current = ultimoBoton.current;
    setAbierta(a);
  };

  // Único responsable de `inert`. Hoja abierta: todo salvo la hoja y la barra del descanso.
  // Descanso a pantalla completa sin hoja: todo salvo el descanso. Es de layout para que el foco de la hoja
  // (que se devuelve al cerrar, en un efecto normal) ya encuentre sus botones sin inert.
  useLayoutEffect(() => {
    const el = pantalla.current;
    // `en-sr` es el aviso «Terminó el descanso» (role=status): nunca inerte, así se anuncia siempre.
    const dejar = hayHoja ? ['en-scrim', 'en-rest-bar', 'en-sr'] : descansoCompleto ? ['en-rest-full', 'en-sr'] : null;
    if (!el || !dejar) return;
    const detras = [...el.children].filter((h) => !dejar.some((c) => h.classList.contains(c)));
    for (const h of detras) h.setAttribute('inert', '');
    return () => {
      for (const h of detras) h.removeAttribute('inert');
    };
  }, [hayHoja, descansoCompleto]);
  const onEstado = (activo: boolean, completa: boolean) =>
    setDesc((p) => (p.activo === activo && p.completa === completa ? p : { activo, completa }));

  if (!w) return <Navigate to="/" replace />;

  if (w.finished) {
    const f = w.finished;
    const summary = [
      { v: w.exercises.length, l: w.exercises.length === 1 ? 'ejercicio' : 'ejercicios' },
      { v: f.sets, l: f.sets === 1 ? 'serie' : 'series' },
      { v: fmtVolumen(f.volume, unit), l: `${unit} levantados` },
      { v: f.minutes, l: f.minutes === 1 ? 'minuto' : 'minutos' },
    ];
    // Se puede salir siempre: si todavía no se guardó, queda en el teléfono y se reintenta.
    const salir = (a: string) => {
      if (f.saved) discard();
      navigate(a);
    };
    return (
      <div className="wk wk-done">
        <div className="wk-done-badge">
          <IconCheck size={52} sw={3} />
        </div>
        <h1>{f.saved ? 'Rutina guardada' : 'Rutina terminada'}</h1>
        <div className="wk-summary">
          {summary.map((t) => (
            <div key={t.l}>
              <span className="num">{t.v}</span>
              <span>{t.l}</span>
            </div>
          ))}
        </div>
        {f.saved ? (
          <ul className="wk-saved">
            <li>
              <IconCheck size={20} sw={3} style={{ color: 'var(--okTx)' }} />
              <span>En tu historial</span>
            </li>
            <li>
              <IconCheck size={20} sw={3} style={{ color: 'var(--okTx)' }} />
              <span>Enviada a tu profe</span>
            </li>
          </ul>
        ) : (
          <div className="wk-confirm" role="status">
            {saving || !saveError ? (
              <span>Guardando…</span>
            ) : confirmDiscard ? (
              <Confirmar
                texto="¿Descartar? Este entrenamiento no queda en tu historial."
                onSi={() => {
                  discard();
                  navigate('/');
                }}
                onNo={() => setConfirmDiscard(false)}
              />
            ) : (
              <>
                <span>No se pudo guardar: {saveError} Si es por internet, se reintenta solo cuando vuelva.</span>
                <button className="btn btn-s" onClick={retrySave}>
                  Reintentar
                </button>
                <button className="btn btn-s" onClick={() => setConfirmDiscard(true)}>
                  Descartar
                </button>
              </>
            )}
          </div>
        )}
        <div className="wk-spacer" />
        <button className="wk-cta" onClick={() => salir('/historial')}>
          Ver mi historial
        </button>
        <button className="wk-cta wk-cta-s" onClick={() => salir('/')}>
          Volver al inicio
        </button>
      </div>
    );
  }

  const [inicio, fin] = rangoGrupo(w.exercises, w.ex);
  const enSuperserie = fin > inicio;
  const cerrar = () => setAbierta(null);
  const corregir = (ex: number, k: number) => abrirHoja({ t: 'corregir', ex, k });

  return (
    <div
      className="en"
      ref={pantalla}
      onClickCapture={(e) => {
        ultimoBoton.current = e.target instanceof HTMLElement ? e.target.closest('button') : null;
      }}
    >
      <Arriba w={w} onAbrirLista={() => abrirHoja({ t: 'lista' })} onAbrirMenu={() => abrirHoja({ t: 'menu' })} />
      <Descanso
        s={w}
        unit={unit}
        dispatch={dispatch}
        restMode={member.settings.restMode}
        onCorregir={corregir}
        hayHoja={hayHoja}
        onEstado={onEstado}
      />
      {enSuperserie ? (
        <Planilla s={w} unit={unit} dispatch={dispatch} onCorregir={corregir} />
      ) : (
        <Tablero s={w} unit={unit} dispatch={dispatch} onCorregir={corregir} />
      )}
      <Pie s={w} dispatch={dispatch} />
      <AvisoDescanso s={w} />
      <FocoPrevioContext.Provider value={focoPrevio}>
        <DescansoActivoContext.Provider value={descansoActivo}>
          {abierta?.t === 'lista' && <ListaEjercicios s={w} dispatch={dispatch} onCerrar={cerrar} />}
          {abierta?.t === 'menu' && <MenuEntreno s={w} dispatch={dispatch} onCerrar={cerrar} />}
          {abierta?.t === 'corregir' && (
            <CorregirSerie s={w} ex={abierta.ex} k={abierta.k} unit={unit} dispatch={dispatch} onCerrar={cerrar} />
          )}
        </DescansoActivoContext.Provider>
      </FocoPrevioContext.Provider>
    </div>
  );
}

/** Barra de arriba: volver (sin perder el entrenamiento), reloj, lista de ejercicios, menú y progreso. */
function Arriba({ w, onAbrirLista, onAbrirMenu }: { w: WorkoutSession; onAbrirLista: () => void; onAbrirMenu: () => void }) {
  const navigate = useNavigate();
  const hechos = w.exercises.filter((_, j) => estadoEjercicio(w, j) === 'hecho').length;
  return (
    <header className="en-top">
      <div className="en-row">
        <button
          type="button"
          className="en-round"
          onClick={() => navigate('/')}
          aria-label="Ir al inicio sin perder el entrenamiento"
          title="Seguir después"
        >
          <IconChevronLeft size={22} sw={2.6} />
        </button>
        <RelojEntreno inicio={w.start} />
        <button
          type="button"
          className="en-pill"
          onClick={onAbrirLista}
          aria-label={`Ejercicios: ${hechos} de ${w.exercises.length} hechos`}
        >
          <IconList size={20} sw={2.2} />
          <span className="num">
            {w.ex + 1}/{w.exercises.length}
          </span>
        </button>
        <button type="button" className="en-round" onClick={onAbrirMenu} aria-label="Más opciones">
          <IconMore size={22} sw={2.4} />
        </button>
      </div>
      <div className="en-segs" aria-hidden="true">
        {w.exercises.map((_, j) => {
          const estado = j === w.ex ? 'ahora' : estadoEjercicio(w, j);
          return <i key={j} className={`en-seg is-${estado}`} />;
        })}
      </div>
    </header>
  );
}

/** El reloj se redibuja solo: el resto de la pantalla no mira el tiempo. */
function RelojEntreno({ inicio }: { inicio: number }) {
  const now = useNow(250).getTime();
  return (
    <div className="en-reloj">
      <IconClock size={18} sw={2.4} />
      <span className="num" role="timer" aria-label="Tiempo de entrenamiento">
        {fmtClock(now - inicio)}
      </span>
    </div>
  );
}

/** Confirmación de descartar: toma el foco (en "No"), Esc la cierra y devuelve el foco a donde estaba. */
function Confirmar({ texto, onSi, onNo }: { texto: string; onSi: () => void; onNo: () => void }) {
  const no = useRef<HTMLButtonElement>(null);
  const cancelar = useRef(onNo);
  cancelar.current = onNo;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    no.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cancelar.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      antes?.focus();
    };
  }, []);
  return (
    <>
      <span>{texto}</span>
      <button className="btn" style={{ background: 'var(--no)', color: '#fff' }} onClick={onSi}>
        Descartar
      </button>
      <button ref={no} className="btn btn-s" onClick={onNo}>
        No
      </button>
    </>
  );
}
