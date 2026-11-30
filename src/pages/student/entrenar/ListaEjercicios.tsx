import type { ReactNode } from 'react';
import { IconCheck, IconChevronRight } from '../../../components/Icons';
import { etiquetas, rangoGrupo } from '../../../lib/entreno/grupos';
import { estadoEjercicio, type Accion, type WorkoutSession } from '../../../lib/entreno/sesion';
import Hoja from './Hoja';

type Props = {
  s: WorkoutSession;
  dispatch: (a: Accion) => void;
  onCerrar: () => void;
};

/** Hoja con todos los ejercicios de la rutina. Tocar uno lleva a ese ejercicio y cierra la hoja. */
export default function ListaEjercicios({ s, dispatch, onCerrar }: Props) {
  const exs = s.exercises;
  const et = etiquetas(exs);

  const fila = (j: number) => {
    const est = estadoEjercicio(s, j);
    const e = exs[j];
    return (
      <button
        key={j}
        type="button"
        className="en-fila"
        onClick={() => {
          onCerrar();
          dispatch({ t: 'irA', ex: j });
        }}
      >
        <span className={`en-dot is-${est}`} aria-hidden="true">
          {est === 'hecho' && <IconCheck size={16} sw={3} />}
        </span>
        <span className="en-fila-cuerpo">
          <b className="en-fila-nombre">
            {et[j] && <span className="num en-et">{et[j]} </span>}
            {e.name}
          </b>
          <span className="en-fila-s">
            {s.done[j].length}/{e.sets} series
          </span>
        </span>
        {j === s.ex ? <span className="en-ahora-tag">Ahora</span> : <IconChevronRight size={18} sw={2.4} aria-hidden="true" />}
      </button>
    );
  };

  const filas: ReactNode[] = [];
  for (let i = 0; i < exs.length; ) {
    const [a, b] = rangoGrupo(exs, i);
    if (b > a) {
      filas.push(
        <div key={`g${a}`} className="en-grupo">
          <span className="en-tag en-tag-sup">Superserie {(et[a] ?? 'A').charAt(0)} · se hace por vueltas</span>
          {Array.from({ length: b - a + 1 }, (_, n) => fila(a + n))}
        </div>,
      );
    } else {
      filas.push(fila(i));
    }
    i = b + 1;
  }

  return (
    <Hoja titulo="Ejercicios" onCerrar={onCerrar}>
      <p className="en-nota-c en-nota-arriba">¿Máquina ocupada? Elegí otro. Cuando lo termines, te traigo de vuelta al que salteaste.</p>
      <div className="en-lista">{filas}</div>
    </Hoja>
  );
}
