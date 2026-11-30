import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { IconCheck, IconChevronDown, IconChevronUp, IconMinus, IconPlus, IconSplit, IconTrash, IconX } from '../../components/Icons';
import { useStore } from '../../data/store';
import { DEFAULT_REST, uid, type Exercise, type Routine, type SetTarget } from '../../data/types';
import {
  MAX_EXERCISES,
  MAX_REST,
  REST_STEP,
  blankEx,
  cambiarSerie,
  cambiarSeries,
  clampReps,
  dividirSeries as dividir,
  fmtRest,
  juntarSeries as juntar,
} from '../../lib/ejercicios';
import { fmtDni, fmtKg } from '../../lib/format';
import { ErrorFoto, NOMBRE_LADO, borrarFotos, comprimir, conFoto, fotosDe, rutasDe, subirFoto, type Lado } from '../../lib/fotos';
import { errMsg } from '../../lib/supabase';
import { useAdmin } from './AdminContext';
import { FotoEjercicio } from './FotoEjercicio';
import { PageHead } from './shared';

export default function RutinaEditor() {
  const { id = '' } = useParams();
  const isNew = id === 'nueva';
  const { db, loading, saveRoutine, deleteRoutine, updateMember } = useStore();
  const { toast } = useAdmin();
  const navigate = useNavigate();
  const original = db.routines.find((r) => r.id === id);

  const [draft, setDraft] = useState<Routine>(() => original ?? { id: uid(), title: '', exercises: [blankEx()] });
  const [confirmDel, setConfirmDel] = useState(false);
  const [saving, setSaving] = useState(false);
  // Al abrir otra rutina, o cuando terminan de llegar los datos de la base.
  useEffect(() => {
    if (original) setDraft(original);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, original?.id]);
  const [busy, setBusy] = useState(false); // asignando / quitando / eliminando

  // ——— Fotos de las máquinas ———
  const [subiendo, setSubiendo] = useState<Set<string>>(new Set()); // "idEjercicio-lado" mientras se sube
  const subidas = useRef(new Set<string>()); // subidas en esta pantalla
  const guardadas = useRef(new Set<string>()); // las que ya están en la base
  const quitadas = useRef(new Set<string>()); // las que se sacaron: se borran del almacenamiento al guardar
  useEffect(() => {
    guardadas.current = new Set(rutasDe(original?.exercises));
  }, [original]);
  // Al salir (o abrir otra rutina) se borran las fotos que se subieron pero nunca se guardaron.
  useEffect(
    () => () => {
      const sueltas = [...subidas.current].filter((r) => !guardadas.current.has(r));
      subidas.current.clear();
      void borrarFotos(sueltas);
    },
    [id],
  );
  const done = (err: string | null, ok: string) => toast(err ? `No se pudo guardar: ${err}` : ok, !!err);

  const ponerFoto = async (ejId: string, lado: Lado, file: File) => {
    const clave = `${ejId}-${lado}`;
    setSubiendo((x) => new Set(x).add(clave));
    try {
      const ruta = await subirFoto(draft.id, ejId, lado, await comprimir(file));
      subidas.current.add(ruta);
      setDraft((d) => ({
        ...d,
        exercises: d.exercises.map((e) => {
          if (e.id !== ejId) return e;
          const anterior = e.photos?.[lado];
          if (anterior) quitadas.current.add(anterior);
          return { ...e, photos: conFoto(e.photos, lado, ruta) };
        }),
      }));
    } catch (e) {
      toast(e instanceof ErrorFoto ? e.message : `No se pudo subir la foto: ${errMsg(e)}`, true);
    } finally {
      setSubiendo((x) => {
        const n = new Set(x);
        n.delete(clave);
        return n;
      });
    }
  };
  const quitarFoto = (ejId: string, lado: Lado) =>
    setDraft((d) => ({
      ...d,
      exercises: d.exercises.map((e) => {
        if (e.id !== ejId) return e;
        const ruta = e.photos?.[lado];
        if (ruta) quitadas.current.add(ruta);
        return { ...e, photos: conFoto(e.photos, lado, undefined) };
      }),
    }));
  const quitarEjercicio = (ejId: string) =>
    setDraft((d) => {
      for (const f of fotosDe(d.exercises.find((e) => e.id === ejId)?.photos)) quitadas.current.add(f.ruta);
      return { ...d, exercises: d.exercises.filter((e) => e.id !== ejId) };
    });
  const subiendoFotos = subiendo.size > 0;

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(original), [draft, original]);
  const members = db.members.filter((m) => m.routineId === draft.id);
  const others = db.members.filter((m) => m.routineId !== draft.id).sort((a, b) => a.name.localeCompare(b.name, 'es'));

  if (!isNew && !original && loading) return <main className="page" />;
  if (!isNew && !original) {
    return (
      <main className="page">
        <PageHead title="Rutina no encontrada" back={{ to: '/admin/rutinas', label: 'Rutinas' }} />
      </main>
    );
  }

  const setEx = (i: number, patch: Partial<Exercise>) =>
    setDraft((d) => ({ ...d, exercises: d.exercises.map((e, j) => (j === i ? { ...e, ...patch } : e)) }));
  /** Aplica un cambio (de ../../lib/ejercicios) al ejercicio `i`. */
  const mapEx = (i: number, f: (e: Exercise) => Exercise) =>
    setDraft((d) => ({ ...d, exercises: d.exercises.map((e, j) => (j === i ? f(e) : e)) }));
  const setSeries = (i: number, n: number) => mapEx(i, (e) => cambiarSeries(e, n));
  const setSerie = (i: number, k: number, patch: Partial<SetTarget>) => mapEx(i, (e) => cambiarSerie(e, k, patch));
  const dividirSeries = (i: number) => mapEx(i, dividir);
  const juntarSeries = (i: number) => mapEx(i, juntar);
  const move = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const ex = [...d.exercises];
      const j = i + dir;
      if (j < 0 || j >= ex.length) return d;
      [ex[i], ex[j]] = [ex[j], ex[i]];
      return { ...d, exercises: ex };
    });

  const valid = draft.title.trim() && draft.exercises.length && draft.exercises.every((e) => e.name.trim());
  /** Guarda la rutina. `quiet`: sin aviso de éxito (lo da quien la llamó). Los errores siempre se avisan. */
  const save = async (quiet = false): Promise<string | null> => {
    if (!valid) {
      const err = 'Falta el nombre de la rutina o de algún ejercicio';
      toast(err, true);
      return err;
    }
    const clean = { ...draft, title: draft.title.trim(), exercises: draft.exercises.map((e) => ({ ...e, name: e.name.trim() })) };
    setSaving(true);
    const err = await saveRoutine(clean);
    setSaving(false);
    if (err) {
      done(err, '');
      return err;
    }
    setDraft(clean); // sin esto quedaba "con cambios" por los espacios recortados
    // La base ya tiene la versión nueva: ahora sí se pueden borrar las fotos que se sacaron.
    const usadas = new Set(rutasDe(clean.exercises));
    guardadas.current = usadas;
    void borrarFotos([...quitadas.current].filter((r) => !usadas.has(r)));
    quitadas.current.clear();
    if (!quiet) toast('Rutina guardada');
    if (isNew) navigate(`/admin/rutinas/${clean.id}`, { replace: true });
    return null;
  };

  /**
   * Envía la rutina a un alumno. Si es nueva o tiene cambios sin guardar, primero se guarda:
   * el alumno recibe exactamente lo que se ve en pantalla (antes recibía la versión vieja).
   */
  const assign = async (dni: string) => {
    setBusy(true);
    const pending = isNew || dirty;
    if (pending && (await save(true))) return setBusy(false);
    const err = await updateMember(dni, { routineId: draft.id });
    setBusy(false);
    done(err, pending ? 'Rutina guardada y enviada al alumno' : 'Rutina enviada al alumno');
  };

  return (
    <main className="page">
      <PageHead title={isNew ? 'Nueva rutina' : draft.title || 'Rutina'} back={{ to: '/admin/rutinas', label: 'Rutinas' }}>
        {!isNew &&
          (confirmDel ? (
            <>
              <button
                className="btn"
                style={{ background: 'var(--no)', color: '#fff' }}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const err = await deleteRoutine(draft.id);
                  setBusy(false);
                  done(err, 'Rutina eliminada');
                  if (!err) {
                    void borrarFotos([...rutasDe(original?.exercises), ...quitadas.current]);
                    guardadas.current = new Set();
                    navigate('/admin/rutinas');
                  }
                }}
              >
                <IconTrash size={20} sw={2.2} />
                <span>Sí, eliminar</span>
              </button>
              <button className="btn btn-s" onClick={() => setConfirmDel(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <button className="btn btn-s" onClick={() => setConfirmDel(true)} aria-label="Eliminar rutina">
              <IconTrash size={20} sw={2.2} />
            </button>
          ))}
        <button className="btn btn-y" onClick={() => save()} disabled={saving || subiendoFotos || !valid || (!dirty && !isNew)}>
          <IconCheck size={20} sw={3} />
          <span>{saving ? 'Guardando…' : subiendoFotos ? 'Subiendo foto…' : dirty || isNew ? 'Guardar' : 'Guardada'}</span>
        </button>
      </PageHead>

      <label className="field">
        <span>Nombre de la rutina</span>
        <input
          className="input input-xl"
          placeholder="Ej: Pecho y tríceps"
          value={draft.title}
          onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
          autoFocus={isNew}
          maxLength={80}
          style={{ background: 'var(--s1)' }}
        />
      </label>

      <p className="ex-hint">
        Opcional: dividí las series para que cada una tenga sus repeticiones y su peso, definí el descanso de cada ejercicio, y sumá hasta
        dos fotos de la máquina (inicio y final del recorrido).
      </p>

      <ol className="ex-list">
        {draft.exercises.map((e, i) => (
          <li key={e.id} className={`ex-row${e.perSet ? ' is-split' : ''}`}>
            <span className="ex-num num">{i + 1}</span>
            <input
              className="input ex-name"
              placeholder="Ejercicio"
              maxLength={60}
              value={e.name}
              onChange={(ev) => setEx(i, { name: ev.target.value })}
              aria-label={`Nombre del ejercicio ${i + 1}`}
            />
            <div className="ex-photos">
              {(['start', 'end'] as Lado[]).map((lado) => (
                <FotoEjercicio
                  key={lado}
                  etiqueta={NOMBRE_LADO[lado]}
                  ejercicio={e.name || `ejercicio ${i + 1}`}
                  ruta={e.photos?.[lado]}
                  cargando={subiendo.has(`${e.id}-${lado}`)}
                  onElegir={(f) => ponerFoto(e.id, lado, f)}
                  onQuitar={() => quitarFoto(e.id, lado)}
                />
              ))}
            </div>
            <MiniStepper className="ms-series" label="series" value={e.sets} onChange={(v) => setSeries(i, v)} step={1} />
            {e.perSet ? (
              <button
                className="ex-unsplit"
                onClick={() => juntarSeries(i)}
                title="Todas las series con las mismas repeticiones y el mismo peso"
              >
                <IconCheck size={18} sw={2.6} />
                <span>Series iguales</span>
              </button>
            ) : (
              <>
                <MiniStepper label="reps" value={e.reps} onChange={(v) => setEx(i, { reps: clampReps(v) })} step={1} />
                <MiniStepper label="kg" value={e.kg} onChange={(v) => setEx(i, { kg: Math.max(0, v) })} step={2.5} fmt={fmtKg} />
              </>
            )}
            <MiniStepper
              className="ms-rest"
              label="descanso"
              value={e.rest ?? DEFAULT_REST}
              onChange={(v) => setEx(i, { rest: Math.max(0, Math.min(MAX_REST, v)) })}
              step={REST_STEP}
              fmt={fmtRest}
            />
            <div className="ex-tools">
              <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir">
                <IconChevronUp size={20} sw={2.6} />
              </button>
              <button className="icon-btn" onClick={() => move(i, 1)} disabled={i === draft.exercises.length - 1} aria-label="Bajar">
                <IconChevronDown size={20} sw={2.6} />
              </button>
              <button
                className="icon-btn"
                onClick={() => quitarEjercicio(e.id)}
                disabled={draft.exercises.length === 1}
                aria-label="Quitar ejercicio"
              >
                <IconTrash size={18} sw={2.2} />
              </button>
            </div>

            {e.perSet ? (
              <ol className="ex-sets" aria-label={`Series de ${e.name || `ejercicio ${i + 1}`}`}>
                {e.perSet.map((t, k) => (
                  <li key={k}>
                    <span className="num">Serie {k + 1}</span>
                    <MiniStepper label="reps" value={t.reps} onChange={(v) => setSerie(i, k, { reps: clampReps(v) })} step={1} />
                    <MiniStepper label="kg" value={t.kg} onChange={(v) => setSerie(i, k, { kg: Math.max(0, v) })} step={2.5} fmt={fmtKg} />
                  </li>
                ))}
              </ol>
            ) : (
              <button className="ex-split" onClick={() => dividirSeries(i)}>
                <IconSplit size={18} sw={2.2} />
                <span>Dividir series</span>
                <small>cada serie con sus reps y su peso</small>
              </button>
            )}
          </li>
        ))}
      </ol>
      <button
        className="btn btn-s btn-add"
        disabled={draft.exercises.length >= MAX_EXERCISES}
        onClick={() => setDraft((d) => (d.exercises.length >= MAX_EXERCISES ? d : { ...d, exercises: [...d.exercises, blankEx()] }))}
      >
        <IconPlus size={20} sw={2.6} />
        <span>{draft.exercises.length >= MAX_EXERCISES ? `Máximo ${MAX_EXERCISES} ejercicios` : 'Agregar ejercicio'}</span>
      </button>

      <section className="card">
        <h2>
          Alumnos con esta rutina · <span className="num">{members.length}</span>
        </h2>
        {isNew && !valid ? (
          <div className="empty">Guardá la rutina para asignarla</div>
        ) : (
          <>
            <select
              className="input"
              value=""
              disabled={busy || saving || subiendoFotos}
              onChange={(e) => {
                const dni = e.target.value;
                if (dni) assign(dni);
              }}
              aria-label="Asignar a un alumno"
            >
              <option value="">+ Asignar a un alumno…</option>
              {others.map((m) => (
                <option key={m.dni} value={m.dni}>
                  {m.name} · {fmtDni(m.dni)}
                </option>
              ))}
            </select>
            {!isNew && dirty && <span className="row-sub">Hay cambios sin guardar: al asignarla se guardan primero.</span>}
            <ul className="tag-list">
              {members.map((m) => (
                <li key={m.dni}>
                  <Link to={`/admin/alumnos/${m.dni}`}>{m.name}</Link>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      const err = await updateMember(m.dni, { routineId: undefined });
                      setBusy(false);
                      done(err, 'Rutina quitada');
                    }}
                    aria-label={`Quitar a ${m.name}`}
                  >
                    <IconX size={16} sw={2.6} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}

function MiniStepper({
  label,
  value,
  onChange,
  step,
  fmt = String,
  className = '',
}: {
  className?: string;
  label: string;
  value: number;
  onChange: (v: number) => void;
  step: number;
  fmt?: (n: number) => string;
}) {
  return (
    <div className={`mini-stepper ${className}`.trim()}>
      <button onClick={() => onChange(value - step)} aria-label={`Menos ${label}`}>
        <IconMinus size={18} sw={3} />
      </button>
      <div>
        <span className="num">{fmt(value)}</span>
        <span>{label}</span>
      </div>
      <button onClick={() => onChange(value + step)} aria-label={`Más ${label}`}>
        <IconPlus size={18} sw={3} />
      </button>
    </div>
  );
}
