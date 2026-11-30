import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { IconCheck, IconChevronLeft, IconDumbbell, IconPlay, IconPlus } from '../../components/Icons';
import { ThemeToggle } from '../../components/ThemeToggle';
import { MAX_OWN_ROUTINES } from '../../lib/ejercicios';
import { nombresDias, resumenPlan } from '../../lib/planRutina';
import { rutinaDeSesion } from '../../lib/planSemanal';
import type { Routine } from '../../data/types';
import { useStudent } from './StudentApp';
import { useSession } from './session';

/** Rutinas que se armó el propio alumno (máximo 8): empezar, editar o crear otra. */
export default function MisRutinas() {
  const { member } = useStudent();
  const { session, begin } = useSession();
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  // El editor vuelve acá con el aviso en el state de la navegación; se saca para que no reaparezca al recargar o volver.
  const [aviso, setAviso] = useState<string | null>(() => (state as { aviso?: string } | null)?.aviso ?? null);
  useEffect(() => {
    if (state) navigate(pathname, { replace: true, state: null });
  }, [state, pathname, navigate]);
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 3200);
    return () => clearTimeout(id);
  }, [aviso]);
  const list = member.myRoutines;
  const full = list.length >= MAX_OWN_ROUTINES;
  const current = session && !session.finished ? session.routineId : null;
  /** Rutina por días abierta para elegir cuál entrenar. */
  const [eligiendo, setEligiendo] = useState<string | null>(null);
  const empezar = (r: Routine, dia = 0) => {
    begin(rutinaDeSesion(r, dia));
    navigate('/entrenar');
  };

  return (
    <div className="st st-propias">
      <div className="st-top">
        <Link to="/" className="wk-round" aria-label="Volver al inicio">
          <IconChevronLeft size={22} sw={2.6} />
        </Link>
        <h1 className="hs-title">Mis rutinas</h1>
        <span className="pe-count num" aria-label={`${list.length} de ${MAX_OWN_ROUTINES} rutinas`}>
          {list.length}/{MAX_OWN_ROUTINES}
        </span>
        <ThemeToggle className="wk-theme" />
      </div>

      {list.length === 0 ? (
        <div className="st-card st-empty">
          <IconDumbbell size={40} sw={2} />
          <span>Todavía no armaste ninguna rutina</span>
        </div>
      ) : (
        <ul className="pe-routines">
          {list.map((r) => {
            const blocked = current !== null && current !== r.id;
            const label = current === r.id ? 'Seguir' : 'Empezar';
            const res = r.plan ? resumenPlan(r.plan) : null;
            const ejercicios = res ? res.ejercicios : r.exercises.length;
            const series = res ? res.series : r.exercises.reduce((t, e) => t + e.sets, 0);
            // Con varios días se elige cuál entrenar (si ya hay una en curso de esta rutina, se sigue esa).
            const elegir = !!r.plan && r.plan.dias.length > 1 && current !== r.id;
            const abierta = eligiendo === r.id;
            return (
              <li key={r.id} className={`st-card${abierta ? ' is-eligiendo' : ''}`}>
                <div className="pe-r-fila">
                  <Link to={`/rutinas/${r.id}`} className="pe-r-main" aria-label={`Editar ${r.title}`}>
                    <b className="ellipsis">{r.title}</b>
                    <span>
                      {res && res.dias > 1 && (
                        <>
                          <span className="num">{res.dias}</span> días ·{' '}
                        </>
                      )}
                      <span className="num">{ejercicios}</span> {ejercicios === 1 ? 'ejercicio' : 'ejercicios'} ·{' '}
                      <span className="num">{series}</span> series
                    </span>
                  </Link>
                  <button
                    className="pe-go"
                    disabled={blocked || !r.exercises.length}
                    aria-expanded={elegir ? abierta : undefined}
                    onClick={() => (elegir ? setEligiendo(abierta ? null : r.id) : empezar(r))}
                  >
                    <IconPlay size={18} sw={2.6} />
                    <span>{label}</span>
                  </button>
                </div>
                {blocked && <span className="pe-motivo">Para empezar esta, terminá o descartá el entrenamiento en curso.</span>}
                {abierta && r.plan && (
                  <div className="pe-dias" role="group" aria-label={`¿Qué día de ${r.title} entrenás?`}>
                    <span>¿Qué día entrenás?</span>
                    {nombresDias(r.plan).map((n, i) => {
                      const vacio = !rutinaDeSesion(r, i).exercises.length;
                      return (
                        <button key={i} className="pe-dia" disabled={vacio} onClick={() => empezar(r, i)}>
                          <span className="ellipsis">{n}</span>
                          <IconPlay size={16} sw={2.6} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <button className="pe-add" disabled={full} onClick={() => navigate('/rutinas/nueva')}>
        <IconPlus size={20} sw={2.6} />
        <span>{full ? `Llegaste al máximo de ${MAX_OWN_ROUTINES} rutinas` : 'Crear rutina'}</span>
      </button>
      {full && <p className="pe-hint">Para crear otra, borrá una de las que ya tenés (tocá una para editarla o borrarla).</p>}
      {aviso && (
        <div className="toast" role="status">
          <IconCheck size={20} sw={3} style={{ color: 'var(--ok)' }} />
          <span>{aviso}</span>
        </div>
      )}
    </div>
  );
}
