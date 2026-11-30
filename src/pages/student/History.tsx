import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconChevronLeft, IconClock, IconDumbbell, IconFlame } from '../../components/Icons';
import { ThemeToggle } from '../../components/ThemeToggle';
import { addDays, dayKey, diaDelMes, diaSemana, fmtTime, startOfDayMs } from '../../lib/dates';
import { fmtDecimal, fmtVolumen } from '../../lib/format';
import { fmtPeso, toUnit, type Unit } from '../../lib/unidades';
import { useStudent } from './StudentApp';

/** Días que se muestran en el historial. */
const HISTORY_DAYS = 30;
const WEEKDAY = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

/** Historial de entrenamientos del alumno: solo el último mes. */
export default function History() {
  const { member } = useStudent();
  const unit = member.settings.unit;
  const [open, setOpen] = useState<string | null>(null);

  // Día actual del gimnasio: cambia a la medianoche de la zona del gimnasio y mueve la ventana.
  const hoy = dayKey();
  const list = useMemo(() => {
    // Desde la medianoche (zona del gimnasio) de hace HISTORY_DAYS-1 días, incluido hoy.
    const since = startOfDayMs(addDays(hoy, -(HISTORY_DAYS - 1)));
    return member.workouts.filter((w) => w.at >= since).sort((a, b) => b.at - a.at);
  }, [member.workouts, hoy]);

  const totals = {
    sessions: list.length,
    // Toneladas en kg; en libras, miles de libras.
    tons:
      toUnit(
        list.reduce((s, w) => s + w.volume, 0),
        unit,
      ) / 1000,
    hours: list.reduce((s, w) => s + w.minutes, 0) / 60,
  };
  // Lo poco no se redondea a "0".
  const corto = (n: number) => (n > 0 && n < 0.1 ? '<0,1' : fmtDecimal(n));
  const tons = corto(totals.tons);
  const hours = corto(totals.hours);

  return (
    <div className="st st-history">
      <div className="st-top">
        <Link to="/" className="wk-round" aria-label="Volver al inicio">
          <IconChevronLeft size={22} sw={2.6} />
        </Link>
        <h1 className="hs-title">Mi historial</h1>
        <ThemeToggle className="wk-theme" />
      </div>

      <div className="st-stats">
        <div>
          <IconFlame size={18} sw={2.4} />
          <span className="num">{totals.sessions}</span>
          <span>{totals.sessions === 1 ? 'entrenamiento' : 'entrenamientos'}</span>
        </div>
        <div>
          <IconDumbbell size={18} sw={2.4} />
          <span className="num">{tons}</span>
          <span>{unit === 'lb' ? 'miles de lb' : tons === '1' ? 'tonelada' : 'toneladas'}</span>
        </div>
        <div>
          <IconClock size={18} sw={2.4} />
          <span className="num">{hours}</span>
          <span>{hours === '1' ? 'hora' : 'horas'}</span>
        </div>
      </div>
      <span className="st-caption">Últimos {HISTORY_DAYS} días</span>

      {list.length === 0 ? (
        <div className="st-card st-empty">
          <IconDumbbell size={40} sw={2} />
          <span>Todavía no hay entrenamientos en los últimos {HISTORY_DAYS} días</span>
        </div>
      ) : (
        <ul className="hs-list">
          {list.map((w) => {
            const k = dayKey(w.at);
            const isOpen = open === w.id;
            return (
              <li key={w.id} className="hs-item">
                <button onClick={() => setOpen(isOpen ? null : w.id)} aria-expanded={isOpen}>
                  <span className="hs-day">
                    <span className="num">{diaDelMes(k)}</span>
                    <span>{WEEKDAY[diaSemana(k)]}</span>
                  </span>
                  <span className="hs-main">
                    <b className="ellipsis">{w.title}</b>
                    <span>
                      {fmtTime(w.at)} · {w.minutes} min · {w.sets} {w.sets === 1 ? 'serie' : 'series'}
                    </span>
                  </span>
                  <span className="hs-kg">
                    <span className="num">{fmtVolumen(w.volume, unit)}</span>
                    <span>{unit}</span>
                  </span>
                </button>
                {isOpen && w.items && (
                  <ul className="hs-detail">
                    {w.items.map((it, i) => (
                      <li key={i}>
                        <span className="ellipsis">{it.name}</span>
                        <span className="num">{summarize(it.sets, unit)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** "4×10 · 40 kg" si todas las series son iguales; si no, "10·10·8 · 40 kg". */
function summarize(sets: [number, number][], unit: Unit) {
  if (!sets.length) return '—';
  const kgs = [...new Set(sets.map((s) => s[1]))];
  const reps = sets.map((s) => s[0]);
  const sameReps = reps.every((r) => r === reps[0]);
  const r = sameReps ? `${sets.length}×${reps[0]}` : reps.join('·');
  const k =
    kgs.length === 1
      ? kgs[0]
        ? ` · ${fmtPeso(kgs[0], unit)} ${unit}`
        : ''
      : ` · ${fmtPeso(Math.min(...kgs), unit)}–${fmtPeso(Math.max(...kgs), unit)} ${unit}`;
  return r + k;
}
