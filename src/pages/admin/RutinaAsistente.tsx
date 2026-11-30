import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  IconArrowUp,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconSearch,
  IconTrash,
  IconX,
} from '../../components/Icons';
import { DEFAULT_REST, uid, type Exercise, type Routine, type SetKind } from '../../data/types';
import {
  DESCANSOS,
  MAX_EXERCISES,
  MAX_NOMBRE,
  MAX_NOTA,
  MAX_SETS,
  MUSCULOS,
  agregarSerie,
  cambiarSerie,
  chequeos,
  clampReps,
  conLista,
  ejercicioNuevo,
  errorParaPublicar,
  esCardio,
  etiquetasSuperserie,
  minutosRutina,
  mover,
  musculoDe,
  normalizarSuperseries,
  quitarSerie,
  resumenSeries,
  seriesDe,
  siguienteTipo,
  totalSeries,
} from '../../lib/asistenteRutina';
import { AVISO_SIN_GUARDAR, useConfirmarAtras } from '../../hooks/useConfirmarAtras';
import { useFinePointer } from '../../hooks/useFinePointer';
import { BIBLIOTECA } from '../../lib/biblioteca';
import { OBJETIVOS } from '../../lib/planRutina';
import { fmtPeso, stepPeso, type Unit } from '../../lib/unidades';
import type { FuenteRutina } from './RutinaPlan';
import './asistenteRutina.css';

type Objetivo = keyof typeof OBJETIVOS;
const OBJETIVOS_TXT: [Objetivo, string, string][] = [
  ['hip', 'Ganar músculo', 'Hipertrofia'],
  ['fue', 'Más fuerza', 'Cargas altas, pocas reps'],
  ['gra', 'Bajar grasa', 'Circuitos y cardio'],
  ['res', 'Resistencia', 'Aguantar más tiempo'],
  ['sal', 'Salud general', 'Moverse y sentirse bien'],
];
const NIVELES_TXT: [1 | 2 | 3, string, string][] = [
  [1, 'Principiante', 'Recién empieza'],
  [2, 'Intermedio', 'Entrena hace meses'],
  [3, 'Avanzado', 'Entrena hace años'],
];
const PASOS: [string, string][] = [
  ['Datos', 'Nombre, objetivo y nivel'],
  ['Ejercicios', 'Series, repeticiones y kilos'],
  ['Revisar', 'Ver y publicar'],
];
const TIPO_TXT: Record<SetKind | 'normal', string> = { warm: 'Calentamiento', drop: 'Descarga', normal: 'Serie normal' };

/**
 * Crear o editar una rutina de un solo día, paso a paso: Datos, Ejercicios (cada uno con su lista de series) y Revisar.
 * El profe y el alumno usan el mismo asistente; el alumno no elige objetivo ni nivel y no tiene borradores.
 */
export function AsistenteRutina({
  fuente,
  unit = 'kg',
  descansoBase = DEFAULT_REST,
}: {
  fuente: FuenteRutina;
  unit?: Unit;
  descansoBase?: number;
}) {
  const { id: idUrl = '' } = useParams();
  const esNueva = idUrl === 'nueva';
  const { original, loading, toast, guardar, borrar, quien } = fuente;
  const esAlumno = quien === 'alumno';
  const navigate = useNavigate();
  // «Nueva rutina» desde una carpeta: se guarda ahí (?carpeta=).
  const carpetaNueva = useSearchParams()[0].get('carpeta') ?? undefined;

  const [rutinaId] = useState(() => (esNueva ? uid() : idUrl));
  const [paso, setPaso] = useState(0);
  const [nombre, setNombre] = useState(original?.title ?? '');
  const [objetivo, setObjetivo] = useState<Objetivo>(original?.goal ?? 'hip');
  const [nivel, setNivel] = useState<1 | 2 | 3>(original?.level ?? 2);
  const [ex, setEx] = useState<Exercise[]>(() => (original ? original.exercises.map(conLista) : []));
  const [masAbierto, setMasAbierto] = useState<Record<string, boolean>>({});
  const [selector, setSelector] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [sucio, setSucio] = useState(false);

  // Si los datos llegan después de abrir la pantalla, se cargan una sola vez.
  const [cargado, setCargado] = useState(!!original || esNueva);
  useEffect(() => {
    if (cargado || !original) return;
    setCargado(true);
    setNombre(original.title);
    setObjetivo(original.goal ?? 'hip');
    setNivel(original.level ?? 2);
    setEx(original.exercises.map(conLista));
  }, [cargado, original]);

  // Avisa antes de cerrar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (!sucio) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, [sucio]);
  const salir = useConfirmarAtras(sucio);

  const cambiar =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      setSucio(true);
      set(v);
    };
  const editarEx = (id: string, fn: (e: Exercise) => Exercise) => {
    setSucio(true);
    setEx((l) => l.map((e) => (e.id === id ? fn(e) : e)));
  };
  const etiquetas = useMemo(() => etiquetasSuperserie(ex), [ex]);
  const minutos = minutosRutina(ex);
  const series = totalSeries(ex);
  const stats = `${ex.length} ${ex.length === 1 ? 'ejercicio' : 'ejercicios'} · ${series} series · ≈ ${minutos} min`;

  const folderId = original?.folderId ?? (esNueva ? carpetaNueva : undefined);
  const armar = (borrador: boolean): Routine => ({
    id: rutinaId,
    title: nombre.trim(),
    exercises: normalizarSuperseries(ex).map((e) => ({ ...conLista(e), name: e.name.trim() })),
    ...(folderId ? { folderId } : {}),
    // El alumno no tiene borradores ni objetivo/nivel: sus rutinas se guardan como siempre.
    ...(esAlumno ? {} : { draft: borrador, goal: objetivo, level: nivel }),
  });
  const guardarComo = async (borrador: boolean) => {
    const e = borrador ? (nombre.trim() ? null : 'Poné un nombre a la rutina') : errorParaPublicar(nombre, ex);
    if (e) return toast(e, true);
    setGuardando(true);
    const err = await guardar(armar(borrador));
    setGuardando(false);
    if (err) return toast(`No se pudo guardar: ${err}`, true);
    setSucio(false);
    // Al alumno el aviso se lo muestra la lista: este asistente se desmonta al volver.
    if (esAlumno) return salir(() => navigate(fuente.lista, { replace: true, state: { aviso: 'Rutina guardada' } }));
    toast(borrador ? 'Guardada en borradores · todavía no se puede asignar' : 'Rutina publicada');
    salir(() => navigate(borrador && esNueva ? fuente.ruta(rutinaId) : fuente.lista, { replace: true }));
  };
  const eliminar = async () => {
    if (!window.confirm(esAlumno ? `¿Borrar la rutina «${original?.title}»?` : '¿Eliminar la rutina?')) return;
    const err = await borrar(rutinaId);
    if (err) return toast(`No se pudo borrar: ${err}`, true);
    setSucio(false);
    salir(() => navigate(fuente.lista, { replace: true }));
  };
  const volver = () => {
    if (sucio && !window.confirm(AVISO_SIN_GUARDAR)) return;
    salir(() => navigate(fuente.lista));
  };

  // En la app del alumno ya hay un <main> alrededor: acá no se repite.
  const Raiz = esAlumno ? 'div' : 'main';
  if (!esNueva && !original && loading) return <Raiz className="as" />;
  if (!esNueva && !original) {
    return (
      <Raiz className="as">
        <div className="as-vacio">Rutina no encontrada.</div>
      </Raiz>
    );
  }

  const checks = chequeos(nombre, ex);
  const ultimo = paso === 2;
  const siguiente = () => (ultimo ? void guardarComo(false) : setPaso(paso + 1));
  const ayuda = [
    'Completá los datos básicos. Lo podés cambiar después.',
    'Cada ejercicio tiene su lista de series. Sumá series con «+ Serie» y tocá el tipo de cada una para marcarla como calentamiento o descarga.',
    ex.length
      ? esAlumno
        ? 'Todo listo para guardar.'
        : 'Todo listo para que la vean tus alumnos.'
      : 'Agregá al menos un ejercicio para guardar.',
  ][paso];

  return (
    <Raiz className={`as${esAlumno ? ' as--alumno' : ''}`}>
      <header className="as-cab">
        <button type="button" className="as-volver" onClick={volver} title="Volver" aria-label="Volver">
          <IconChevronLeft size={22} sw={2.6} />
        </button>
        <div className="as-tit">
          <span className="as-migas">
            {esAlumno ? 'Mis rutinas' : 'Rutinas'} › {esNueva ? 'Nueva rutina' : 'Editar rutina'}
          </span>
          <h1>{nombre.trim() || 'Nueva rutina'}</h1>
          {sucio && <span className="as-sucio">Cambios sin guardar</span>}
        </div>
        {!esNueva && (
          <button type="button" className="as-btn" onClick={eliminar}>
            <IconTrash size={18} sw={2.2} />
            {esAlumno ? 'Borrar' : 'Eliminar'}
          </button>
        )}
        {!esAlumno && (
          <button type="button" className="as-btn" disabled={guardando} onClick={() => void guardarComo(true)}>
            Guardar y seguir después
          </button>
        )}
      </header>

      <div className="as-pasos" role="tablist" aria-label="Pasos">
        {PASOS.map(([label, sub], i) => {
          // «Ejercicios» no queda tildado mientras esté vacío.
          const hecho = i < paso && (i !== 1 || ex.length > 0);
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={i === paso}
              className={`as-paso${i === paso ? ' is-on' : ''}${hecho ? ' is-hecho' : ''}`}
              onClick={() => setPaso(i)}
            >
              <span className="as-paso-n num">{hecho ? <IconCheck size={18} sw={3} /> : i + 1}</span>
              <span className="as-paso-t">
                <b>{label}</b>
                <small>{esAlumno && i === 0 ? 'Nombre de la rutina' : esAlumno && i === 2 ? 'Ver y guardar' : sub}</small>
              </span>
            </button>
          );
        })}
      </div>

      <div className="as-cuerpo">
        {paso === 0 && (
          <div className="as-datos">
            <div className="as-grupo">
              <label htmlFor="as-nombre">¿Cómo se llama la rutina?</label>
              <input
                id="as-nombre"
                className="as-nombre"
                value={nombre}
                maxLength={80}
                placeholder="Ej: Pierna completa"
                onChange={(e) => cambiar(setNombre)(e.target.value)}
              />
            </div>
            {!esAlumno && (
              <>
                <div className="as-grupo" role="group" aria-label="¿Para qué es?">
                  <span className="as-pregunta">¿Para qué es?</span>
                  <div className="as-objetivos">
                    {OBJETIVOS_TXT.map(([k, label, desc]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={objetivo === k}
                        className={`as-objetivo${objetivo === k ? ' is-on' : ''}`}
                        style={{ '--c': `var(--g-${k})`, '--cs': `var(--g-${k}S)` } as React.CSSProperties}
                        onClick={() => cambiar(setObjetivo)(k)}
                      >
                        <i />
                        <b>{label}</b>
                        <small>{desc}</small>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="as-grupo" role="group" aria-label="¿Para qué nivel?">
                  <span className="as-pregunta">¿Para qué nivel?</span>
                  <div className="as-niveles">
                    {NIVELES_TXT.map(([v, label, desc]) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={nivel === v}
                        className={`as-nivel${nivel === v ? ' is-on' : ''}`}
                        onClick={() => cambiar(setNivel)(v)}
                      >
                        <span className="as-barras" aria-hidden="true">
                          {[1, 2, 3].map((j) => (
                            <i key={j} className={j <= v ? 'on' : ''} style={{ height: 6 + j * 4 }} />
                          ))}
                        </span>
                        <span>
                          <b>{label}</b>
                          <small>{desc}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {paso === 1 && (
          <section className="as-ejercicios" aria-label="Ejercicios">
            <div className="as-ej-cab">
              <h2>Ejercicios</h2>
              <span>{stats}</span>
            </div>
            {ex.map((e, i) => (
              <FilaEjercicio
                key={e.id}
                e={e}
                i={i}
                ultimo={i === ex.length - 1}
                etiqueta={etiquetas[i]}
                unit={unit}
                esAlumno={esAlumno}
                masAbierto={!!masAbierto[e.id]}
                onMas={() => setMasAbierto((m) => ({ ...m, [e.id]: !m[e.id] }))}
                onCambia={(fn) => editarEx(e.id, fn)}
                onMover={(j) => {
                  setSucio(true);
                  setEx((l) => mover(l, i, j));
                }}
                onQuitar={() => {
                  setSucio(true);
                  setEx((l) => normalizarSuperseries(l.filter((x) => x.id !== e.id)));
                  toast(`${e.name} quitado`);
                }}
              />
            ))}
            {!ex.length && <p className="as-sin">Todavía no hay ejercicios en esta rutina.</p>}
            <button type="button" className="as-agregar" onClick={() => setSelector(true)}>
              <IconPlus size={22} sw={3} />
              Agregar ejercicio
            </button>
          </section>
        )}

        {paso === 2 && (
          <section className="as-revisar" aria-label="Revisar">
            <div className="as-checks">
              {checks.map((c) => (
                <span key={c.texto} className={c.ok ? 'is-ok' : 'is-falta'}>
                  <b aria-hidden="true">{c.ok ? '✓' : '!'}</b>
                  {c.texto}
                </span>
              ))}
            </div>
            <div className="as-resumen">
              <div className="as-resumen-cab">
                <h2>{nombre.trim() || 'Sin nombre'}</h2>
                <button type="button" className="as-btn" onClick={() => setPaso(1)}>
                  Editar ejercicios
                </button>
              </div>
              <p>{stats}</p>
              <ul>
                {ex.map((e, i) => (
                  <li key={e.id}>
                    <i className={etiquetas[i] ? 'es-super' : ''} />
                    <div>
                      <span>
                        {e.name || 'Sin nombre'}
                        {etiquetas[i] && <em className="as-etq num">{etiquetas[i]}</em>}
                      </span>
                      <small>{resumenSeries(e, unit)}</small>
                      {e.note?.trim() && <small className="as-nota-rev">«{e.note.trim()}»</small>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>

      <footer className="as-pie">
        {paso > 0 && (
          <button type="button" className="as-btn as-btn--grande" onClick={() => setPaso(paso - 1)}>
            <IconChevronLeft size={18} sw={2.8} />
            Atrás
          </button>
        )}
        <span className="as-ayuda">{ayuda}</span>
        {ultimo && !esAlumno && (
          <button type="button" className="as-btn as-btn--grande" disabled={guardando} onClick={() => void guardarComo(true)}>
            Guardar borrador
          </button>
        )}
        <button type="button" className="as-sig" disabled={guardando} onClick={siguiente}>
          <span>
            {paso === 0
              ? 'Siguiente: ejercicios'
              : paso === 1
                ? 'Siguiente: revisar'
                : guardando
                  ? 'Guardando…'
                  : esAlumno
                    ? 'Guardar rutina'
                    : 'Publicar rutina'}
          </span>
          {ultimo ? <IconCheck size={20} sw={2.8} /> : <IconChevronRight size={20} sw={2.8} />}
        </button>
      </footer>

      {selector && (
        <Selector
          ya={ex.map((e) => e.name)}
          onAgregar={(nombreEj) => {
            setSucio(true);
            setEx((l) => (l.length >= MAX_EXERCISES ? l : [...l, ejercicioNuevo(nombreEj, descansoBase)]));
          }}
          onCerrar={() => setSelector(false)}
        />
      )}
    </Raiz>
  );
}

function FilaEjercicio({
  e,
  i,
  ultimo,
  etiqueta,
  unit,
  esAlumno,
  masAbierto,
  onMas,
  onCambia,
  onMover,
  onQuitar,
}: {
  esAlumno: boolean;
  e: Exercise;
  i: number;
  ultimo: boolean;
  etiqueta: string | undefined;
  unit: Unit;
  masAbierto: boolean;
  onMas: () => void;
  onCambia: (fn: (e: Exercise) => Exercise) => void;
  onMover: (j: number) => void;
  onQuitar: () => void;
}) {
  const cardio = esCardio(e.name);
  const lista = seriesDe(e);
  const musculo = musculoDe(e.name);
  const rest = e.rest ?? DEFAULT_REST;
  return (
    <article className={`as-ej${etiqueta ? ' es-super' : ''}`}>
      <div className="as-ej-cab">
        <span className="as-ej-n num">{i + 1}</span>
        <div className="as-ej-nombre">
          <b>{e.name}</b>
          {musculo && <small>{musculo}</small>}
          {etiqueta && <em className="as-etq num">{etiqueta}</em>}
        </div>
        {!ultimo && (
          <button
            type="button"
            className={`as-super${e.superset ? ' is-on' : ''}`}
            aria-pressed={!!e.superset}
            onClick={() => onCambia((x) => ({ ...x, superset: !x.superset }))}
          >
            {e.superset && <IconCheck size={16} sw={3} />}
            Superserie con el siguiente
          </button>
        )}
        <div className="as-ej-acc">
          <button type="button" title="Subir" aria-label={`Subir ${e.name}`} disabled={i === 0} onClick={() => onMover(i - 1)}>
            <IconArrowUp size={19} sw={2.8} />
          </button>
          <button type="button" title="Bajar" aria-label={`Bajar ${e.name}`} disabled={ultimo} onClick={() => onMover(i + 1)}>
            <IconChevronDown size={19} sw={2.8} />
          </button>
          <button type="button" className="as-quitar" title="Quitar ejercicio" aria-label={`Quitar ${e.name}`} onClick={onQuitar}>
            <IconX size={18} sw={2.6} />
          </button>
        </div>
      </div>

      <div className="as-series">
        {lista.map((s, k) => (
          <div key={k} className="as-serie">
            <span className="as-serie-n num">{k + 1}</span>
            <button
              type="button"
              className={`as-tipo${s.tipo ? ` is-${s.tipo}` : ''}`}
              title="Tocá para cambiar el tipo de serie"
              onClick={() => onCambia((x) => cambiarSerie(x, k, { tipo: siguienteTipo(s.tipo) }))}
            >
              {TIPO_TXT[s.tipo ?? 'normal']}
              <IconChevronDown size={13} sw={2.6} />
            </button>
            <span className="as-flex" />
            <div className="as-conts">
              <Contador
                etiqueta={cardio ? 'MINUTOS' : 'REPS'}
                valor={String(s.reps)}
                onMenos={() => onCambia((x) => cambiarSerie(x, k, { reps: clampReps(s.reps - 1) }))}
                onMas={() => onCambia((x) => cambiarSerie(x, k, { reps: clampReps(s.reps + 1) }))}
              />
              <Contador
                etiqueta={unit.toUpperCase()}
                valor={cardio ? '—' : fmtPeso(s.kg, unit)}
                ancho
                onMenos={() => !cardio && onCambia((x) => cambiarSerie(x, k, { kg: stepPeso(s.kg, -1, unit) }))}
                onMas={() => !cardio && onCambia((x) => cambiarSerie(x, k, { kg: stepPeso(s.kg, 1, unit) }))}
              />
            </div>
            <button
              type="button"
              className="as-serie-x"
              title="Quitar serie"
              aria-label={`Quitar la serie ${k + 1}`}
              disabled={lista.length < 2}
              onClick={() => onCambia((x) => quitarSerie(x, k))}
            >
              <IconX size={16} sw={2.8} />
            </button>
          </div>
        ))}
        <div className="as-mas-fila">
          <button
            type="button"
            className="as-mas-serie"
            disabled={lista.length >= MAX_SETS}
            onClick={() => onCambia((x) => agregarSerie(x, 'normal'))}
          >
            + Serie
          </button>
          <button
            type="button"
            className="as-mas-serie as-mas-serie--sec"
            disabled={lista.length >= MAX_SETS}
            onClick={() => onCambia((x) => agregarSerie(x, 'warm'))}
          >
            + Calentamiento
          </button>
          <button
            type="button"
            className="as-mas-serie as-mas-serie--sec"
            disabled={lista.length >= MAX_SETS}
            onClick={() => onCambia((x) => agregarSerie(x, 'drop'))}
          >
            + Descarga
          </button>
          <button type="button" className="as-mas-opc" aria-expanded={masAbierto} onClick={onMas}>
            {masAbierto ? 'Menos opciones' : 'Descanso y nota'}
          </button>
        </div>
        {masAbierto && (
          <div className="as-opc">
            <span>Descanso entre series</span>
            {[...new Set<number>([...DESCANSOS, rest])]
              .sort((a, b) => a - b)
              .map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={rest === v}
                  className={rest === v ? 'is-on' : ''}
                  onClick={() => onCambia((x) => ({ ...x, rest: v }))}
                >
                  {v} s
                </button>
              ))}
            <input
              value={e.note ?? ''}
              maxLength={MAX_NOTA}
              placeholder={esAlumno ? 'Nota (opcional)' : 'Nota para el alumno (opcional)'}
              aria-label={`Nota para ${e.name}`}
              onChange={(ev) => onCambia((x) => ({ ...x, note: ev.target.value }))}
            />
          </div>
        )}
      </div>
    </article>
  );
}

function Contador({
  etiqueta,
  valor,
  ancho,
  onMenos,
  onMas,
}: {
  etiqueta: string;
  valor: string;
  ancho?: boolean;
  onMenos: () => void;
  onMas: () => void;
}) {
  return (
    <div className="as-cont">
      <span>{etiqueta}</span>
      <div>
        <button type="button" aria-label={`Menos ${etiqueta.toLowerCase()}`} onClick={onMenos}>
          −
        </button>
        <b className={`num${ancho ? ' is-ancho' : ''}`}>{valor}</b>
        <button type="button" aria-label={`Más ${etiqueta.toLowerCase()}`} onClick={onMas}>
          +
        </button>
      </div>
    </div>
  );
}

/** Ventana para elegir ejercicios de la biblioteca (varios a la vez) o sumar uno propio con el nombre que se escribe. */
function Selector({ ya, onAgregar, onCerrar }: { ya: string[]; onAgregar: (nombre: string) => void; onCerrar: () => void }) {
  const [q, setQ] = useState('');
  const [musculo, setMusculo] = useState<string | null>(null);
  const [agregados, setAgregados] = useState(0);
  // En táctil el foco automático abriría el teclado y taparía la lista.
  const conMouse = useFinePointer();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCerrar]);
  const t = q.trim().toLowerCase();
  const lista = BIBLIOTECA.filter((e) => (!musculo || e.musculo === musculo) && (!t || e.nombre.toLowerCase().includes(t)));
  const propio = q.trim().slice(0, MAX_NOMBRE);
  const sumar = (n: string) => {
    onAgregar(n);
    setAgregados((a) => a + 1);
  };
  return (
    <div className="as-fondo" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="as-selector" role="dialog" aria-modal="true" aria-label="Agregar ejercicios">
        <div className="as-sel-cab">
          <div>
            <h2>Agregar ejercicios</h2>
            <p>Podés elegir varios</p>
          </div>
          <button type="button" className="as-listo" onClick={onCerrar}>
            Listo{agregados ? ` · ${agregados} ${agregados === 1 ? 'agregado' : 'agregados'}` : ''}
          </button>
        </div>
        <label className="as-buscar">
          <IconSearch size={22} sw={2.4} />
          <span className="sr-only">Buscar por nombre</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre" autoFocus={conMouse} />
        </label>
        <div className="as-musculos">
          {[null, ...MUSCULOS].map((m) => (
            <button
              key={m ?? 'todos'}
              type="button"
              aria-pressed={musculo === m}
              className={musculo === m ? 'is-on' : ''}
              onClick={() => setMusculo(m)}
            >
              {m ?? 'Todos'}
            </button>
          ))}
        </div>
        <div className="as-lista">
          {propio && !BIBLIOTECA.some((e) => e.nombre.toLowerCase() === propio.toLowerCase()) && (
            <button type="button" className="as-opcion as-opcion--propio" onClick={() => sumar(propio)}>
              <span>
                <b>Agregar «{propio}»</b>
                <small>Ejercicio propio, que no está en la lista</small>
              </span>
              <i>Agregar</i>
            </button>
          )}
          {lista.map((e) => {
            const esta = ya.includes(e.nombre);
            return (
              <button
                key={e.id}
                type="button"
                className={`as-opcion${esta ? ' is-esta' : ''}`}
                disabled={esta}
                onClick={() => sumar(e.nombre)}
              >
                <span>
                  <b>{e.nombre}</b>
                  <small>{e.musculo}</small>
                </span>
                <i>{esta ? '✓ Agregado' : 'Agregar'}</i>
              </button>
            );
          })}
          {!lista.length && !propio && <p className="as-sin">No encontramos ejercicios.</p>}
        </div>
      </div>
    </div>
  );
}
