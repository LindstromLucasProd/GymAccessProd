import { useEffect, useRef, useState } from 'react';
import { IconChevronDown, IconChevronUp } from '../../../components/Icons';
import { useNow } from '../../../hooks/useNow';
import { etiquetas } from '../../../lib/entreno/grupos';
import { descansando, type Accion, type WorkoutSession } from '../../../lib/entreno/sesion';
import { fmtPeso, type Unit } from '../../../lib/unidades';
import { fmtClock } from '../../../lib/entreno/formato';
import { FOCUSABLES } from './descansoActivo';

type Props = {
  s: WorkoutSession;
  unit: Unit;
  dispatch: (a: Accion) => void;
  /** Cómo se muestra el descanso (ajuste del alumno). */
  restMode: 'completa' | 'barra';
  /** Abre la hoja para corregir una serie hecha. */
  onCorregir: (ex: number, k: number) => void;
  /** Hay una hoja abierta: el descanso se muestra como barra hasta que se cierre. */
  hayHoja: boolean;
  /** Avisa si hay un descanso corriendo y si se muestra a pantalla completa (Workout decide qué queda inerte). */
  onEstado: (activo: boolean, completa: boolean) => void;
};

/** La serie hecha más reciente, con su posición. */
function ultimaHecha(s: WorkoutSession): { j: number; k: number; reps: number; kg: number } | null {
  let bj = -1;
  let bk = -1;
  let bt = -Infinity;
  for (let j = 0; j < s.done.length; j++) {
    for (let k = 0; k < s.done[j].length; k++) {
      const t = s.hechoEn?.[j]?.[k] ?? 0;
      if (t >= bt) {
        bj = j;
        bk = k;
        bt = t;
      }
    }
  }
  if (bj < 0) return null;
  const [reps, kg] = s.done[bj][bk];
  return { j: bj, k: bk, reps, kg };
}

/** Cuántas series hay hechas. Cambia cada vez que se completa una serie, es decir, cada vez que empieza un descanso nuevo. */
function seriesHechas(s: WorkoutSession): number {
  return s.done.reduce((n, d) => n + d.length, 0);
}

/** Demora para devolver el foco: deja que el reloj (se redibuja cada 250 ms) habilite el botón principal. */
const DEMORA_FOCO = 300;

/**
 * Al achicar o terminar el descanso (pantalla completa o barra), el foco nunca queda en <body>:
 * con una hoja abierta va a su primer control; si no, al botón principal; y si ese sigue deshabilitado
 * (sin reps, o el reloj todavía no lo habilitó), a un destino que sigue existiendo: la barra o el pie.
 */
function devolverFoco() {
  const enfoque = document.activeElement;
  if (enfoque && enfoque !== document.body) return;
  const opciones = { preventScroll: true };
  const hoja = document.querySelector<HTMLElement>('.en-hoja');
  if (hoja) {
    (hoja.querySelector<HTMLElement>(FOCUSABLES) ?? hoja).focus(opciones);
    return;
  }
  const principal = document.querySelector<HTMLButtonElement>('.en-principal');
  if (principal && !principal.disabled) principal.focus(opciones);
  else (document.querySelector<HTMLElement>('.en-rest-bar') ?? document.querySelector<HTMLElement>('.en-pie'))?.focus(opciones);
}

/**
 * Descanso entre series. Con el ajuste «Pantalla completa» ocupa la pantalla (salvo que el alumno lo achique);
 * con «Barra arriba» es una barra fija arriba. Lo que depende del reloj vive acá: el resto de la pantalla no se redibuja.
 */
export default function Descanso({ s, unit, dispatch, restMode, onCorregir, hayHoja, onEstado }: Props) {
  const now = useNow(250).getTime();
  const activo = descansando(s, now);
  const hechas = seriesHechas(s);
  // «Achicar» vale para ESTE descanso: se guarda cuántas series había hechas al achicar. Al completar otra,
  // el número cambia y el descanso nuevo vuelve a pantalla completa. −15, +15 y fijar no lo cambian.
  const [achicadoEn, setAchicadoEn] = useState<number | null>(null);
  const seccion = useRef<HTMLElement>(null);
  const botonAchicar = useRef<HTMLButtonElement>(null);
  // Al terminar el descanso se olvida el achicado (si se deshizo una serie, el número podría volver a coincidir).
  if (!activo && achicadoEn !== null) setAchicadoEn(null);
  const achicado = achicadoEn === hechas;
  const pantallaCompleta = activo && restMode === 'completa' && !achicado && !hayHoja;
  const barra = activo && !pantallaCompleta;
  // ¿El foco está en la barra? Si la barra desaparece (terminó o «Saltar»), el foco vuelve al botón principal.
  const focoEnBarra = useRef(false);
  const avisar = useRef(onEstado);
  avisar.current = onEstado;

  useEffect(() => {
    avisar.current(activo, pantallaCompleta);
  }, [activo, pantallaCompleta]);
  useEffect(() => () => avisar.current(false, false), []);

  useEffect(() => {
    if (!pantallaCompleta) return;
    botonAchicar.current?.focus({ preventScroll: true });
    return () => {
      window.setTimeout(devolverFoco, DEMORA_FOCO);
    };
  }, [pantallaCompleta]);

  useEffect(() => {
    if (!barra) return;
    return () => {
      if (!focoEnBarra.current) return;
      focoEnBarra.current = false;
      window.setTimeout(devolverFoco, DEMORA_FOCO);
    };
  }, [barra]);

  if (!activo) return null;

  const resta = Math.max(0, s.restEnd - now);
  const pct = Math.min(100, (resta / Math.max(1000, s.restSec * 1000)) * 100);
  const cuenta = fmtClock(resta);
  const exs = s.exercises;
  const etiqueta = etiquetas(exs)[s.ex];

  if (pantallaCompleta) {
    const ultima = ultimaHecha(s);
    const k = s.done[s.ex].length;
    const quick = [60, 90, 120, 180];
    return (
      <section ref={seccion} className="en-rest-full" role="dialog" aria-modal="true" aria-label="Descanso">
        <div className="en-rest-col">
          <div className="en-rest-fila">
            <span className="en-rest-titulo">Descanso</span>
            <span className="en-rest-grow" />
            <button
              ref={botonAchicar}
              type="button"
              className="en-achicar"
              onClick={() => setAchicadoEn(hechas)}
              aria-label="Achicar el descanso y seguir usando la app"
            >
              <IconChevronDown size={20} sw={2.6} />
              Achicar
            </button>
          </div>

          {ultima && (
            <button
              type="button"
              className="en-corr-ultima"
              onClick={() => {
                onCorregir(ultima.j, ultima.k);
              }}
            >
              Hiciste {ultima.reps} × {fmtPeso(ultima.kg, unit)} {unit} · Corregir
            </button>
          )}

          <div className="num en-rest-cuenta" role="timer">
            {cuenta}
          </div>
          <div className="en-bar" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </div>

          <div className="en-adj">
            <button type="button" onClick={() => dispatch({ t: 'descanso', delta: -15 })} aria-label="Quitar 15 segundos">
              −15
            </button>
            <button type="button" onClick={() => dispatch({ t: 'descanso', delta: 15 })} aria-label="Sumar 15 segundos">
              +15
            </button>
          </div>

          <div className="en-quick" role="group" aria-label="Elegir el descanso">
            {quick.map((seg) => (
              <button
                key={seg}
                type="button"
                aria-pressed={s.restSec === seg}
                className={s.restSec === seg ? 'on' : undefined}
                onClick={() => dispatch({ t: 'descanso', fijar: seg })}
              >
                {fmtClock(seg * 1000)}
              </button>
            ))}
          </div>
          <p className="en-nota-c">Solo cambia este descanso.</p>

          <div className="en-sig">
            <span className="en-lbl">Sigue</span>
            <b>
              {etiqueta ? `${etiqueta} · ` : ''}
              {exs[s.ex].name}
            </b>
            <span>
              Serie {k + 1} de {exs[s.ex].sets} · {s.reps} reps ·{' '}
              <span className="num">
                {fmtPeso(s.kg, unit)} {unit}
              </span>
            </span>
          </div>

          <button type="button" className="en-saltar-grande" onClick={() => dispatch({ t: 'saltarDescanso' })}>
            Saltar descanso
          </button>
        </div>
      </section>
    );
  }

  return (
    <div
      className="en-rest-bar"
      role="group"
      aria-label="Descanso"
      tabIndex={-1}
      onFocus={() => {
        focoEnBarra.current = true;
      }}
      onBlur={(e) => {
        if (e.relatedTarget) focoEnBarra.current = false;
      }}
    >
      <div className="en-rest-bar-fila">
        <span className="num en-rest-bar-cuenta" role="timer">
          {cuenta}
        </span>
        <button type="button" onClick={() => dispatch({ t: 'descanso', delta: -15 })} aria-label="Quitar 15 segundos">
          −15
        </button>
        <button type="button" onClick={() => dispatch({ t: 'descanso', delta: 15 })} aria-label="Sumar 15 segundos">
          +15
        </button>
        <button type="button" className="en-rest-saltar" onClick={() => dispatch({ t: 'saltarDescanso' })} aria-label="Saltar descanso">
          Saltar
        </button>
        {restMode === 'completa' && !hayHoja && (
          <button
            type="button"
            className="en-rest-agrandar"
            onClick={() => setAchicadoEn(null)}
            aria-label="Ver el descanso en pantalla completa"
          >
            <IconChevronUp size={20} sw={2.6} />
          </button>
        )}
      </div>
      <div className="en-bar" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
