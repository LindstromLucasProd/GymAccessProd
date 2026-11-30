import { targetOf } from '../../../data/types';
import { repsKg } from '../../../lib/entreno/formato';
import { etiquetas, nombreGrupo, rangoGrupo } from '../../../lib/entreno/grupos';
import type { Accion, WorkoutSession } from '../../../lib/entreno/sesion';
import { fmtPeso, type Unit } from '../../../lib/unidades';
import { Steppers } from './Tablero';

type Props = {
  s: WorkoutSession;
  unit: Unit;
  dispatch: (a: Accion) => void;
  /** Toca una serie hecha para abrir la hoja que la corrige. */
  onCorregir: (ex: number, k: number) => void;
};

const kgTxt = (kg: number, unit: Unit) => (kg > 0 ? `${fmtPeso(kg, unit)} ${unit}` : 'sin peso');

/**
 * Superserie: los ejercicios del bloque se hacen por vueltas (A1 y A2 seguidos, sin descanso).
 * La planilla muestra una fila por vuelta y una columna por ejercicio.
 */
export default function Planilla({ s, unit, dispatch, onCorregir }: Props) {
  const exs = s.exercises;
  const et = etiquetas(exs);
  const [a, b] = rangoGrupo(exs, s.ex);
  const cols = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const e = exs[s.ex];
  const k = s.done[s.ex].length;
  const filas = Math.max(...cols.map((j) => exs[j].sets));
  const vuelta = Math.min(k + 1, e.sets);
  const letra = (et[a] ?? '').charAt(0);
  const grid = { gridTemplateColumns: `34px repeat(${cols.length}, minmax(0, 1fr))` };

  const celda = (j: number, i: number) => {
    const x = exs[j];
    if (i >= x.sets) return <span key={j} />;
    const h = s.done[j][i];
    if (h) {
      const [reps, kg] = h;
      return (
        <button
          key={j}
          type="button"
          className="en-cell en-hecho"
          onClick={() => onCorregir(j, i)}
          aria-label={`${x.name}, serie ${i + 1}: ${reps} por ${fmtPeso(kg, unit)} ${unit}. Tocá para corregirla`}
        >
          <span className="num">{repsKg({ reps, kg }, unit)}</span>
          <small>hecha</small>
        </button>
      );
    }
    const t = targetOf(x, i);
    if (j === s.ex && i === k) {
      return (
        <div key={j} className="en-cell is-ahora" aria-current="step">
          <span className="num">Ahora</span>
          <small>{repsKg(t, unit)}</small>
        </div>
      );
    }
    return (
      <button
        key={j}
        type="button"
        className={`en-cell${j !== s.ex && i === k ? ' is-prox' : ''}`}
        onClick={() => dispatch({ t: 'irA', ex: j })}
        aria-label={`Ir a ${x.name}, serie ${i + 1}: ${t.reps} por ${kgTxt(t.kg, unit)}`}
      >
        <span className="num">{t.reps}</span>
        <small>{kgTxt(t.kg, unit)}</small>
      </button>
    );
  };

  return (
    <>
      <section className="en-ex">
        <div className="en-sup-head">
          <div className="en-sup-titulo">
            <span className="en-tag en-tag-sup">{nombreGrupo(cols.length)} · sin descanso entre ejercicios</span>
            <h1 className="en-ex-name">Superserie {letra}</h1>
          </div>
          <div className="en-vuelta" aria-label={`Vuelta ${vuelta} de ${e.sets}`}>
            <span className="num en-vuelta-n">
              {vuelta}/{e.sets}
            </span>
            <span className="en-lbl">vuelta</span>
          </div>
        </div>
      </section>

      <div className="en-bloque" role="group" aria-label="Ejercicios de la superserie">
        {cols.map((j) => (
          <button key={j} type="button" aria-pressed={j === s.ex} onClick={() => dispatch({ t: 'irA', ex: j })}>
            <b className="num en-et">{et[j]}</b>
            <span className="en-ej-nombre">{exs[j].name}</span>
            <span className="en-note">
              {s.done[j].length}/{exs[j].sets} series
            </span>
          </button>
        ))}
      </div>

      <div className="en-planilla" role="table" aria-label="Series por vuelta">
        <div className="en-pl-head" style={grid} role="row">
          <span>Vta.</span>
          {cols.map((j) => (
            <span key={j} className="ellipsis" role="columnheader">
              {et[j] && <b className="num en-et">{et[j]} </b>}
              {exs[j].name}
            </span>
          ))}
        </div>
        {Array.from({ length: filas }, (_, i) => (
          <div key={i} className="en-pl-row" style={grid} role="row">
            <span className="num">{i + 1}</span>
            {cols.map((j) => celda(j, i))}
          </div>
        ))}
      </div>

      <p className="en-ahora" aria-live="polite">
        Ahora:{' '}
        <b>
          {et[s.ex] ? `${et[s.ex]} · ` : ''}
          {e.name}
        </b>
      </p>

      {/* Con el ejercicio completo no hay serie que ajustar: reps y kilos no sirven. */}
      {k < e.sets && <Steppers s={s} unit={unit} dispatch={dispatch} compacto />}
    </>
  );
}
