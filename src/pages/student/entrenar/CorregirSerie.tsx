import { useState } from 'react';
import { IconCheck, IconMinus, IconPlus } from '../../../components/Icons';
import { NumEdit } from '../../../components/NumEdit';
import { etiquetas } from '../../../lib/entreno/grupos';
import type { Accion, WorkoutSession } from '../../../lib/entreno/sesion';
import { fmtPeso, fromUnit, stepPeso, type Unit } from '../../../lib/unidades';
import Hoja from './Hoja';

type Props = {
  s: WorkoutSession;
  /** Serie a corregir: ejercicio y posición (0 = primera). */
  ex: number;
  k: number;
  unit: Unit;
  dispatch: (a: Accion) => void;
  onCerrar: () => void;
};

/** Hoja para cambiar reps y kilos de una serie ya hecha. No mueve al alumno de lugar. */
export default function CorregirSerie({ s, ex, k, unit, dispatch, onCerrar }: Props) {
  const hecha = s.done[ex]?.[k];
  const [reps, setReps] = useState(hecha?.[0] ?? 0);
  const [kg, setKg] = useState(hecha?.[1] ?? 0);
  if (!hecha) return null;

  const e = s.exercises[ex];
  const et = etiquetas(s.exercises)[ex];

  return (
    <Hoja titulo={`Corregir la serie ${k + 1}`} onCerrar={onCerrar}>
      <p className="en-nota-c en-nota-arriba">
        <b>
          {et ? `${et} · ` : ''}
          {e.name}
        </b>
        . No cambia dónde estás.
      </p>

      <div className="en-mini">
        <div className="en-stepper">
          <button type="button" className="en-pm" onClick={() => setReps(Math.max(0, reps - 1))} aria-label="Menos repeticiones">
            <IconMinus size={22} sw={3} />
          </button>
          <div className="en-mid">
            <NumEdit text={String(reps)} onSet={(n) => setReps(Math.max(0, n))} label="Repeticiones" decimal={false} />
            <span className="en-lbl">REPS</span>
          </div>
          <button type="button" className="en-pm" onClick={() => setReps(reps + 1)} aria-label="Más repeticiones">
            <IconPlus size={22} sw={3} />
          </button>
        </div>

        <div className="en-stepper">
          <button type="button" className="en-pm" onClick={() => setKg(stepPeso(kg, -1, unit))} aria-label="Menos kilos">
            <IconMinus size={22} sw={3} />
          </button>
          <div className="en-mid">
            <NumEdit text={fmtPeso(kg, unit)} onSet={(n) => setKg(fromUnit(n, unit))} label={unit === 'kg' ? 'Kilos' : 'Libras'} />
            <span className="en-lbl">{unit.toUpperCase()}</span>
          </div>
          <button type="button" className="en-pm" onClick={() => setKg(stepPeso(kg, 1, unit))} aria-label="Más kilos">
            <IconPlus size={22} sw={3} />
          </button>
        </div>
      </div>

      <button
        type="button"
        className="en-principal"
        onClick={() => {
          dispatch({ t: 'corregir', ex, k, reps, kg });
          onCerrar();
        }}
      >
        <span>Guardar la corrección</span>
        <IconCheck size={28} sw={3} />
      </button>
    </Hoja>
  );
}
