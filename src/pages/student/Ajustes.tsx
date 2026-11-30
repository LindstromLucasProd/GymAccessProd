import { useId, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { IconCheck, IconChevronLeft } from '../../components/Icons';
import { ThemeToggle } from '../../components/ThemeToggle';
import { DEFAULT_REST } from '../../data/types';
import { studentSaveSettings, type StudentSettings } from '../../lib/api';
import { MAX_REST, REST_STEP, fmtRest } from '../../lib/ejercicios';
import { alturaActual, fmtPeso, fromUnit, leerCampo, textosAltura, type TextosAltura, type Unit } from '../../lib/unidades';
import { Step } from './Step';
import { useStudent } from './StudentApp';

const txt = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

const SEXOS = [
  ['masculino', 'Masculino'],
  ['femenino', 'Femenino'],
  ['otro', 'Otro'],
  ['no_dice', 'Prefiero no decir'],
] as const;

const VISTAS = [
  ['completa', 'Pantalla completa'],
  ['barra', 'Barra arriba'],
] as const;

type Campo = 'edad' | 'peso' | 'altura';

/** Switch de la app: botón con role="switch"; el estilo es el mismo que el de la unidad (.aj-track). */
function Interruptor({
  on,
  labelledBy,
  describedBy,
  onToggle,
}: {
  on: boolean;
  labelledBy: string;
  describedBy?: string;
  onToggle: () => void;
}) {
  return (
    <div className="aj-switch">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={`aj-track${on ? ' is-lb' : ''}`}
        onClick={onToggle}
      >
        <span />
      </button>
    </div>
  );
}

/** Ajustes del alumno: unidad (kg/lb), descanso promedio, entrenamiento y sus datos personales. */
export default function Ajustes() {
  const { member, refresh } = useStudent();
  const s = member.settings;
  const id = useId();
  const [unit, setUnit] = useState<Unit>(s.unit);
  const [rest, setRest] = useState<number | null>(s.rest);
  const [sound, setSound] = useState(s.sound);
  const [vibration, setVibration] = useState(s.vibration);
  const [screen, setScreen] = useState(s.screen);
  const [restMode, setRestMode] = useState<StudentSettings['restMode']>(s.restMode);
  const [age, setAge] = useState(txt(s.age));
  // El peso se muestra y se escribe en la unidad elegida; se guarda siempre en kg.
  const [weight, setWeight] = useState(s.weightKg === null ? '' : fmtPeso(s.weightKg, s.unit));
  // La altura vive en cm; `borrador` es lo escrito en la unidad actual (null = sin tocar: se muestra derivado de los cm).
  const [alturaCm, setAlturaCm] = useState<number | null>(s.heightCm);
  const [borrador, setBorrador] = useState<TextosAltura | null>(null);
  // El error de un campo se muestra recién al salir de él.
  const [tocado, setTocado] = useState<Partial<Record<Campo, boolean>>>({});
  const [sex, setSex] = useState<StudentSettings['sex']>(s.sex);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Al cambiar de unidad, el peso escrito se convierte (no se pierde ni cambia de valor real).
  const cambiarUnidad = (to: Unit) => {
    if (to === unit) return;
    const w = leerCampo(weight);
    if (w !== null && !Number.isNaN(w)) setWeight(fmtPeso(fromUnit(w, unit), to));
    // La altura no se convierte: al soltar el borrador se muestra derivada de los cm.
    setBorrador(null);
    setUnit(to);
    setMsg(null);
  };

  const textos = borrador ?? textosAltura(alturaCm);
  const escribirAltura = (campo: keyof TextosAltura, v: string) => {
    const nuevo = { ...textos, [campo]: v };
    const cm = alturaActual(alturaCm, nuevo, unit);
    setBorrador(nuevo);
    if (cm === null || !Number.isNaN(cm)) setAlturaCm(cm);
    setMsg(null);
  };
  const salir = (campo: Campo) => setTocado((t) => ({ ...t, [campo]: true }));

  const ageN = leerCampo(age);
  const weightN = leerCampo(weight);
  const heightN = alturaActual(alturaCm, borrador, unit);
  const weightKg = weightN === null || Number.isNaN(weightN) ? null : Math.round(fromUnit(weightN, unit) * 10) / 10;
  const problems: [Campo, string][] = [];
  if (Number.isNaN(ageN) || (ageN !== null && (!Number.isInteger(ageN) || ageN < 5 || ageN > 120)))
    problems.push(['edad', 'La edad tiene que estar entre 5 y 120 años']);
  if (Number.isNaN(weightN) || (weightKg !== null && (weightKg < 20 || weightKg > 500)))
    problems.push(['peso', `El peso tiene que estar entre ${fmtPeso(20, unit)} y ${fmtPeso(500, unit)} ${unit}`]);
  if (Number.isNaN(heightN) || (heightN !== null && (!Number.isInteger(heightN) || heightN < 80 || heightN > 260)))
    problems.push([
      'altura',
      unit === 'kg' ? 'La altura tiene que estar entre 80 y 260 cm' : `La altura tiene que estar entre 2'7" y 8'6" (pulgadas de 0 a 11)`,
    ]);
  const invalid = problems.length > 0;
  const problem = problems.find(([c]) => tocado[c])?.[1] ?? null;

  // Se parte de lo guardado: así no se pisan los ajustes que esta pantalla no muestra (aviso y descanso).
  const next: StudentSettings = {
    ...s,
    unit,
    rest,
    age: ageN as number | null,
    weightKg,
    heightCm: heightN as number | null,
    sex,
    sound,
    vibration,
    screen,
    restMode,
  };
  const dirty =
    unit !== s.unit ||
    rest !== s.rest ||
    next.age !== s.age ||
    next.weightKg !== s.weightKg ||
    next.heightCm !== s.heightCm ||
    sex !== s.sex ||
    sound !== s.sound ||
    vibration !== s.vibration ||
    screen !== s.screen ||
    restMode !== s.restMode;

  // Radios con flechas: se mueve el foco y se elige la opción (como en una radiogroup nativa).
  const flechas =
    <T extends string>(valores: readonly T[], elegir: (v: T) => void) =>
    (e: KeyboardEvent<HTMLDivElement>) => {
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      const radios = [...e.currentTarget.querySelectorAll('button')];
      const i = (radios.indexOf(e.target as HTMLButtonElement) + dir + radios.length) % radios.length;
      radios[i].focus();
      elegir(valores[i]);
      setMsg(null);
    };

  const save = async () => {
    if (invalid || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await studentSaveSettings(next);
      await refresh();
      setBorrador(null);
      setMsg({ ok: true, text: 'Guardado' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };

  return (
    <div className="st st-propias st-ajustes">
      <div className="st-top">
        <Link to="/" className="wk-round" aria-label="Volver al inicio">
          <IconChevronLeft size={22} sw={2.6} />
        </Link>
        <h1 className="hs-title">Ajustes</h1>
        <ThemeToggle className="wk-theme" />
      </div>

      <section className="st-card aj-card">
        <div className="aj-row">
          <div className="aj-text">
            <b>Unidad de peso</b>
            <span>Cómo ves los pesos en tus rutinas</span>
          </div>
          <div className="aj-switch" role="group" aria-label="Unidad de peso">
            <span className={unit === 'kg' ? 'is-on' : ''}>kg</span>
            <button
              type="button"
              role="switch"
              aria-checked={unit === 'lb'}
              aria-label="Usar libras (lb) en vez de kilos (kg)"
              className={`aj-track${unit === 'lb' ? ' is-lb' : ''}`}
              onClick={() => cambiarUnidad(unit === 'kg' ? 'lb' : 'kg')}
            >
              <span />
            </button>
            <span className={unit === 'lb' ? 'is-on' : ''}>lb</span>
          </div>
        </div>

        <div className="aj-row">
          <div className="aj-text">
            <b>Descanso promedio</b>
            <span>Para tus ejercicios nuevos y los que no traen descanso. El que puso tu profe no cambia.</span>
            {rest === null ? (
              <span>Sin dato: se usa {fmtRest(DEFAULT_REST)}.</span>
            ) : (
              <button
                type="button"
                className="pe-link aj-quitar"
                onClick={() => {
                  setRest(null);
                  setMsg(null);
                }}
              >
                Dejar sin dato
              </button>
            )}
          </div>
          <Step
            label="descanso"
            value={rest ?? DEFAULT_REST}
            step={REST_STEP}
            fmt={fmtRest}
            onChange={(v) => {
              setRest(Math.max(0, Math.min(MAX_REST, v)));
              setMsg(null);
            }}
          />
        </div>
      </section>

      <section className="st-card aj-card">
        <div className="aj-text">
          <b id={`${id}-ent`}>Entrenamiento</b>
          <span>Cómo suena, vibra y se ve el descanso mientras entrenás.</span>
        </div>
        <div className="aj-row">
          <div className="aj-text">
            <b id={`${id}-sonido`}>Sonido al terminar el descanso</b>
            <span id={`${id}-sonido-nota`}>Un pitido corto. Se oye con auriculares si la app está abierta.</span>
          </div>
          <Interruptor
            on={sound}
            labelledBy={`${id}-sonido`}
            describedBy={`${id}-sonido-nota`}
            onToggle={() => (setSound(!sound), setMsg(null))}
          />
        </div>
        <div className="aj-row">
          <div className="aj-text">
            <b id={`${id}-vibracion`}>Vibración</b>
          </div>
          <Interruptor on={vibration} labelledBy={`${id}-vibracion`} onToggle={() => (setVibration(!vibration), setMsg(null))} />
        </div>
        <div className="aj-row">
          <div className="aj-text">
            <b id={`${id}-pantalla`}>Pantalla siempre encendida mientras entrenás</b>
          </div>
          <Interruptor on={screen} labelledBy={`${id}-pantalla`} onToggle={() => (setScreen(!screen), setMsg(null))} />
        </div>
        <div className="field">
          <span id={`${id}-vista`}>Cómo ver el descanso</span>
          <div
            className="aj-seg"
            role="radiogroup"
            aria-labelledby={`${id}-vista`}
            onKeyDown={flechas(
              VISTAS.map(([v]) => v),
              setRestMode,
            )}
          >
            {VISTAS.map(([v, l], i) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={restMode === v}
                tabIndex={restMode === v || (!VISTAS.some(([x]) => x === restMode) && i === 0) ? 0 : -1}
                className={restMode === v ? 'is-on' : ''}
                onClick={() => (setRestMode(v), setMsg(null))}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="st-card aj-card">
        <div className="aj-text">
          <b>Mis datos</b>
          <span>Opcionales. Los ve tu profe para armarte mejor la rutina.</span>
        </div>
        <div className={`aj-fields${unit === 'lb' ? ' is-lb' : ''}`}>
          <label className="field">
            <span>Edad</span>
            <input
              className="input num"
              inputMode="numeric"
              placeholder="años"
              value={age}
              maxLength={3}
              onChange={(e) => (setAge(e.target.value), setMsg(null))}
              onBlur={() => salir('edad')}
            />
          </label>
          <label className="field">
            <span>Peso ({unit})</span>
            <input
              className="input num"
              inputMode="decimal"
              placeholder={unit}
              value={weight}
              maxLength={6}
              onChange={(e) => (setWeight(e.target.value), setMsg(null))}
              onBlur={() => salir('peso')}
            />
          </label>
          {unit === 'kg' ? (
            <label className="field">
              <span>Altura (cm)</span>
              <input
                className="input num"
                inputMode="numeric"
                placeholder="cm"
                value={textos.cm}
                maxLength={3}
                onChange={(e) => escribirAltura('cm', e.target.value)}
                onBlur={() => salir('altura')}
              />
            </label>
          ) : (
            // El error aparece al salir de los dos campos, no al pasar de pies a pulgadas.
            <div className="field" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && salir('altura')}>
              <span>Altura (ft/in)</span>
              <div className="aj-ftin">
                <input
                  className="input num"
                  inputMode="numeric"
                  placeholder="ft"
                  aria-label="Altura, pies"
                  value={textos.ft}
                  maxLength={1}
                  onChange={(e) => escribirAltura('ft', e.target.value)}
                />
                <input
                  className="input num"
                  inputMode="numeric"
                  placeholder="in"
                  aria-label="Altura, pulgadas"
                  value={textos.inch}
                  maxLength={2}
                  onChange={(e) => escribirAltura('inch', e.target.value)}
                />
              </div>
            </div>
          )}
        </div>
        <div className="field">
          <span id="aj-sexo">Sexo</span>
          <div
            className="aj-seg"
            role="radiogroup"
            aria-labelledby="aj-sexo"
            onKeyDown={flechas(
              SEXOS.map(([v]) => v),
              setSex,
            )}
          >
            {SEXOS.map(([v, l], i) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={sex === v}
                // Un solo punto de tabulación; entre opciones se pasa con las flechas.
                tabIndex={sex === v || (!SEXOS.some(([x]) => x === sex) && i === 0) ? 0 : -1}
                className={sex === v ? 'is-on' : ''}
                // Tocar el elegido otra vez lo deja sin dato.
                onClick={() => (setSex(sex === v ? null : v), setMsg(null))}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </section>

      {(problem || msg) && (
        <p className={`pe-error${!problem && msg?.ok ? ' is-ok' : ''}`} role={problem || !msg?.ok ? 'alert' : 'status'}>
          {problem ?? msg?.text}
        </p>
      )}

      <button className="wk-cta wk-complete" onClick={save} disabled={!dirty || invalid || busy}>
        <span>{busy ? 'Guardando…' : dirty ? 'Guardar' : 'Sin cambios'}</span>
        <IconCheck size={28} sw={3} />
      </button>
    </div>
  );
}
