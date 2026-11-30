import { ExerciseViewer } from '../../../components/ExercisePhotos';
import { IconCheck, IconMinus, IconPlus } from '../../../components/Icons';
import { NumEdit } from '../../../components/NumEdit';
import { targetOf, type Exercise } from '../../../data/types';
import { repsKg } from '../../../lib/entreno/formato';
import type { Accion, WorkoutSession } from '../../../lib/entreno/sesion';
import { fmtPeso, fromUnit, stepPeso, type Unit } from '../../../lib/unidades';

/** Objetivo de una serie, en texto: «8 reps · 42,5 kg». */
function objetivoDe(ex: Exercise, i: number, unit: Unit): string {
  const t = targetOf(ex, i);
  const reps = `${ex.guia?.reps || t.reps} reps`;
  return t.kg > 0 ? `${reps} · ${fmtPeso(t.kg, unit)} ${unit}` : reps;
}

type Props = {
  s: WorkoutSession;
  unit: Unit;
  dispatch: (a: Accion) => void;
  /** Toca una serie hecha para abrir la hoja que la corrige. */
  onCorregir: (ex: number, k: number) => void;
};

/** Ejercicio solo: la serie actual manda. Las series hechas se pueden tocar para corregirlas. */
export default function Tablero({ s, unit, dispatch, onCorregir }: Props) {
  const ex = s.exercises[s.ex];
  const hechas = s.done[s.ex];
  const k = hechas.length;
  const tipo = ex.perSet?.[k]?.tipo;
  const nota = ex.guia?.nota || ex.note;
  const g = ex.guia;

  return (
    <>
      <section className="en-ex">
        {(g?.bloque || g?.tecnica) && (
          <div className="en-tags">
            {g.bloque && <span className="en-tag">{g.bloque}</span>}
            {g.tecnica && <span className="en-tag">{g.tecnica}</span>}
          </div>
        )}
        <h1 className="en-ex-name">{ex.name}</h1>
        <p className="en-obj" aria-live="polite">
          {k < ex.sets ? (
            <>
              Serie {k + 1} de {ex.sets} · <b>{objetivoDe(ex, k, unit)}</b>
            </>
          ) : (
            'Ejercicio completo'
          )}
        </p>
        {g?.carga && <span className="en-carga">{g.carga}</span>}
        {tipo && <span className={`en-tipo is-${tipo}`}>{tipo === 'warm' ? 'Serie de calentamiento' : 'Serie de descarga'}</span>}
        {nota && <p className="en-nota">{nota}</p>}
      </section>

      <ExerciseViewer key={ex.id} name={ex.name} photos={ex.photos} />

      <div className="en-sets" role="group" aria-label="Series">
        {Array.from({ length: ex.sets }, (_, i) => {
          const h = hechas[i];
          if (h) {
            const [reps, kg] = h;
            return (
              <button
                key={i}
                type="button"
                className="en-set en-hecho"
                onClick={() => onCorregir(s.ex, i)}
                aria-label={`Serie ${i + 1}: ${reps} por ${fmtPeso(kg, unit)} ${unit}. Tocá para corregirla`}
              >
                <span className="num">{repsKg({ reps, kg }, unit)}</span>
                <small className="en-chk">
                  <IconCheck size={12} sw={3} />
                  serie {i + 1}
                </small>
              </button>
            );
          }
          if (i === k) {
            return (
              <div key={i} className="en-set is-ahora" aria-current="step">
                <span className="num">Ahora</span>
                <small>{repsKg(targetOf(ex, i), unit)}</small>
              </div>
            );
          }
          return (
            <div key={i} className="en-set">
              <span className="num">{i + 1}</span>
              <small>{repsKg(targetOf(ex, i), unit)}</small>
            </div>
          );
        })}
      </div>

      {/* Con el ejercicio completo no hay serie que ajustar: reps y kilos no sirven. */}
      {k < ex.sets && <Steppers s={s} unit={unit} dispatch={dispatch} />}
    </>
  );
}

/** Reps y kilos de la serie actual, con los números tocables para escribirlos. Lo usan las dos variantes. */
export function Steppers({
  s,
  unit,
  dispatch,
  compacto = false,
}: {
  s: WorkoutSession;
  unit: Unit;
  dispatch: (a: Accion) => void;
  compacto?: boolean;
}) {
  return (
    <div className={compacto ? 'en-mini' : 'en-steps'}>
      <Stepper
        compacto={compacto}
        etiqueta="REPS"
        nombre="repeticiones"
        texto={String(s.reps)}
        decimal={false}
        onMenos={() => dispatch({ t: 'ajustar', reps: Math.max(0, s.reps - 1) })}
        onMas={() => dispatch({ t: 'ajustar', reps: s.reps + 1 })}
        onSet={(n) => dispatch({ t: 'ajustar', reps: n })}
      />
      <Stepper
        compacto={compacto}
        etiqueta={unit.toUpperCase()}
        nombre={unit === 'kg' ? 'kilos' : 'libras'}
        texto={fmtPeso(s.kg, unit)}
        decimal
        onMenos={() => dispatch({ t: 'ajustar', kg: stepPeso(s.kg, -1, unit) })}
        onMas={() => dispatch({ t: 'ajustar', kg: stepPeso(s.kg, 1, unit) })}
        onSet={(n) => dispatch({ t: 'ajustar', kg: fromUnit(n, unit) })}
      />
    </div>
  );
}

function Stepper({
  compacto,
  etiqueta,
  nombre,
  texto,
  decimal,
  onMenos,
  onMas,
  onSet,
}: {
  compacto: boolean;
  etiqueta: string;
  nombre: string;
  texto: string;
  decimal: boolean;
  onMenos: () => void;
  onMas: () => void;
  onSet: (n: number) => void;
}) {
  const icono = compacto ? 22 : 28;
  return (
    <div className="en-stepper">
      <button type="button" className="en-pm" onClick={onMenos} aria-label={`Menos ${nombre}`}>
        <IconMinus size={icono} sw={3} />
      </button>
      <div className="en-mid">
        <NumEdit text={texto} onSet={onSet} label={nombre.charAt(0).toUpperCase() + nombre.slice(1)} decimal={decimal} className="en-num" />
        <span className="en-lbl">{etiqueta}</span>
      </div>
      <button type="button" className="en-pm" onClick={onMas} aria-label={`Más ${nombre}`}>
        <IconPlus size={icono} sw={3} />
      </button>
    </div>
  );
}
