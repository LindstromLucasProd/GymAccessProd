import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconChevronRight, IconTimer, IconUndo } from '../../../components/Icons';
import { useNow } from '../../../hooks/useNow';
import { etiquetas } from '../../../lib/entreno/grupos';
import { descansando, vistaPrevia, type Accion, type WorkoutSession } from '../../../lib/entreno/sesion';
import { fmtClock } from '../../../lib/entreno/formato';

type Props = {
  s: WorkoutSession;
  dispatch: (a: Accion) => void;
};

/**
 * Botón principal, deshacer y el «qué sigue». Lo que depende del reloj (el descanso) vive en Principal,
 * así el resto de la pantalla no se vuelve a dibujar cada cuarto de segundo.
 */
export default function Pie({ s, dispatch }: Props) {
  const exs = s.exercises;
  const et = etiquetas(exs);
  // La vista previa no depende del reloj: el descanso que corre lo muestra Principal.
  const sig = vistaPrevia(s);
  const k = s.done[s.ex].length;
  const hay = s.done.some((d) => d.length > 0);
  // Con el ejercicio ya completo (se llegó desde la lista), el botón no completa serie: lleva al próximo pendiente.
  const completo = sig.completo;
  const sinReps = !completo && s.reps < 1;

  let texto: string;
  let accion: Accion = { t: 'completar' };
  if (completo && sig.fin) {
    texto = 'Terminar rutina';
    accion = { t: 'terminar' };
  } else if (completo) {
    texto = `Ir a ${et[sig.ex] ? `${et[sig.ex]} · ` : ''}${exs[sig.ex].name}`;
    accion = { t: 'irA', ex: sig.ex };
  } else if (sig.fin) texto = 'Terminar rutina';
  else if (!sig.descansa && sig.ex !== s.ex) texto = `Lista · sigue ${et[sig.ex] ?? exs[sig.ex].name}`;
  else texto = `Serie ${k + 1} de ${exs[s.ex].sets} lista`;

  let sigue: string;
  if (completo) sigue = sig.fin ? 'Hiciste todas las series.' : 'Este ejercicio ya está completo.';
  else if (sinReps) sigue = 'Poné al menos 1 repetición para completar la serie';
  else if (sig.fin) sigue = 'Es la última serie de la rutina.';
  else if (!sig.descansa)
    sigue =
      sig.ex === s.ex ? `Sin descanso · serie ${k + 2}` : `Sin descanso · sigue ${et[sig.ex] ? `${et[sig.ex]} ` : ''}${exs[sig.ex].name}`;
  else sigue = `Después: descanso de ${fmtClock(sig.segundos * 1000)} · ${sig.ex === s.ex ? `serie ${k + 2}` : exs[sig.ex].name}`;

  return (
    // tabIndex -1: si el botón principal está deshabilitado, el foco puede quedar acá en vez de caer en <body>.
    <div className="en-pie" role="group" aria-label="Serie actual" tabIndex={-1}>
      <Principal s={s} texto={texto} accion={accion} sinReps={sinReps} completo={completo} dispatch={dispatch} />
      <div className="en-tools">
        <button type="button" className="en-ghost" onClick={() => dispatch({ t: 'deshacer' })} disabled={!hay}>
          <IconUndo size={20} sw={2.2} />
          Deshacer
        </button>
      </div>
      <p className="en-sigue">{sigue}</p>
    </div>
  );
}

/** Botón principal: mientras corre el descanso queda deshabilitado con la cuenta (la pantalla del descanso la muestra en grande). */
function Principal({
  s,
  texto,
  accion,
  sinReps,
  completo,
  dispatch,
}: {
  s: WorkoutSession;
  texto: string;
  accion: Accion;
  sinReps: boolean;
  completo: boolean;
  dispatch: (a: Accion) => void;
}) {
  const now = useNow(250).getTime();
  const descansa = descansando(s, now);
  const resta = s.restEnd - now;

  return (
    <>
      <button type="button" className="en-principal" disabled={descansa || sinReps} onClick={() => dispatch(accion)}>
        <span>
          {descansa ? (
            <>
              Descansando · <span className="num">{fmtClock(resta)}</span>
            </>
          ) : (
            texto
          )}
        </span>
        {descansa ? <IconTimer size={26} sw={2.4} /> : completo ? <IconChevronRight size={28} sw={3} /> : <IconCheck size={28} sw={3} />}
      </button>
    </>
  );
}

/**
 * Anuncia «Terminó el descanso» a los lectores de pantalla. Es hija directa de la pantalla y Workout no la vuelve
 * inerte: dentro del pie, o de cualquier cosa que quede detrás de una hoja, el aviso podría perderse.
 */
export function AvisoDescanso({ s }: { s: WorkoutSession }) {
  const descansa = descansando(s, useNow(250).getTime());
  const [aviso, setAviso] = useState('');
  const antes = useRef(descansa);
  useEffect(() => {
    if (antes.current !== descansa) setAviso(descansa ? '' : 'Terminó el descanso');
    antes.current = descansa;
  }, [descansa]);
  return (
    <span className="en-sr" role="status">
      {aviso}
    </span>
  );
}
