import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  IconAlert,
  IconCheck,
  IconCheckCircle,
  IconChevronDown,
  IconChevronLeft,
  IconClock,
  IconCopy,
  IconGrip,
  IconMinus,
  IconPhoneApp,
  IconPlay,
  IconPlus,
  IconSearch,
  IconSend,
  IconTrash,
  IconX,
} from '../../components/Icons';
import { useStore } from '../../data/store';
import { uid, type Routine } from '../../data/types';
import { AVISO_SIN_GUARDAR, useConfirmarAtras } from '../../hooks/useConfirmarAtras';
import { abreviaturaDe, ejercicioDe, filtrarBiblioteca, pasosDe, valoresDe } from '../../lib/biblioteca';
import {
  BLOQUES,
  DIVISIONES,
  EQUIPAMIENTOS,
  GRUPOS_SEMANA,
  MAX_ALTERNATIVAS,
  MAX_DESCANSO,
  MAX_DIAS,
  MAX_FILAS_BLOQUE,
  MAX_SERIES,
  NIVELES,
  OBJETIVOS,
  SERIES_MAX,
  SERIES_MIN,
  TECNICAS,
  TECNICA_IDS,
  alternativasPosibles,
  avisosVolumen,
  copiarDia,
  copiarFila,
  copiarPlan,
  diaNuevo,
  ejerciciosDelPlan,
  etiquetasGrupo,
  filaNueva,
  filasDe,
  minutosDia,
  nombreBloque,
  nombreEjercicio,
  planNuevo,
  planesIguales,
  seriesSemanales,
  totalSeries,
  type BloqueId,
  type Dia,
  type Fila,
  type Objetivo,
  type PlanRutina,
  type Tecnica,
} from '../../lib/planRutina';
import { useAdmin } from './AdminContext';
import './rutinaPlan.css';

type Arrastre = { src: 'fila'; id: string } | { src: 'lib'; key: string } | null;
type Destino = { bloque: BloqueId; idx: number } | null;
type Filtro = 'musculo' | 'patron' | 'equipo';
const FILTROS: [Filtro, string][] = [
  ['musculo', 'Músculo'],
  ['patron', 'Patrón'],
  ['equipo', 'Equipo'],
];

const nombreEj = nombreEjercicio;

/**
 * De dónde sale la rutina y dónde se guarda. El mismo editor lo usan el profe (panel) y el alumno (sus rutinas propias).
 * `guardar` y `borrar` devuelven el error o null.
 */
export type FuenteRutina = {
  quien: 'profe' | 'alumno';
  original: Routine | undefined;
  loading: boolean;
  /** Alumnos que tienen asignada esta rutina (solo profe). */
  alumnos: number;
  guardar: (r: Routine) => Promise<string | null>;
  borrar: (id: string) => Promise<string | null>;
  toast: (msg: string, error?: boolean) => void;
  /** Ruta de la lista de rutinas y de una rutina. */
  lista: string;
  ruta: (id: string) => string;
};

/** Editor de rutinas del panel: datos generales, días con bloques y ejercicios, biblioteca, vista previa en la app y duración / volumen. */
export default function RutinaPlan() {
  const { id: idUrl = '' } = useParams();
  const { db, loading, saveRoutine, deleteRoutine } = useStore();
  const { toast } = useAdmin();
  const fuente: FuenteRutina = {
    quien: 'profe',
    original: db.routines.find((r) => r.id === idUrl),
    loading,
    alumnos: db.members.filter((m) => m.routineId === idUrl).length,
    guardar: saveRoutine,
    borrar: deleteRoutine,
    toast,
    lista: '/admin/rutinas',
    ruta: (id) => `/admin/rutinas/${id}`,
  };
  return <EditorRutina fuente={fuente} />;
}

export function EditorRutina({ fuente }: { fuente: FuenteRutina }) {
  const { id: idUrl = '' } = useParams();
  const esNueva = idUrl === 'nueva';
  const { original, loading, toast, guardar: saveRoutine, borrar: deleteRoutine, quien } = fuente;
  const esAlumno = quien === 'alumno';
  // «Nueva rutina» desde una carpeta: la rutina nueva se guarda ahí (?carpeta=).
  const carpetaNueva = useSearchParams()[0].get('carpeta') ?? undefined;
  const navigate = useNavigate();

  const [rutinaId] = useState(() => (esNueva ? uid() : idUrl));
  const [titulo, setTitulo] = useState(original?.title ?? '');
  const [plan, setPlan] = useState<PlanRutina>(() => (original?.plan ? copiarPlan(original.plan) : planNuevo()));
  const [diaIdx, setDiaIdx] = useState(0);
  const [cerrados, setCerrados] = useState<Partial<Record<BloqueId, boolean>>>({ cardio: true, calma: true });
  const [tecnicaAbierta, setTecnicaAbierta] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filtros, setFiltros] = useState<Record<Filtro, string | null>>({ musculo: null, patron: null, equipo: null });
  const [filtroAbierto, setFiltroAbierto] = useState<Filtro | null>(null);
  const [detalle, setDetalle] = useState<string | null>(null);
  const [destinoAgregar, setDestinoAgregar] = useState<BloqueId>('principal');
  const [vistaPrevia, setVistaPrevia] = useState(false);
  const [dialogo, setDialogo] = useState(false);
  const [eleccion, setEleccion] = useState<'todos' | 'nuevas'>('todos');
  const [guardando, setGuardando] = useState(false);
  const [arrastre, setArrastre] = useState<Arrastre>(null);
  const [destino, setDestino] = useState<Destino>(null);
  const armado = useRef<string | null>(null);
  const cargado = useRef(!!original || esNueva);

  // Si los datos llegan después de abrir la pantalla, se cargan una sola vez.
  useEffect(() => {
    if (cargado.current || !original) return;
    cargado.current = true;
    setTitulo(original.title);
    if (original.plan) setPlan(copiarPlan(original.plan));
  }, [original]);

  const alumnos = fuente.alumnos;
  const base = original?.plan;
  const sinPublicar = esNueva
    ? !!titulo || filasDe(plan.dias[0]).length > 0 || plan.dias.length > 1
    : !!base && (!planesIguales(plan, base) || titulo !== original?.title);
  const yaPublicada = !!original && original.exercises.length > 0;

  // Avisa antes de cerrar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (!sinPublicar) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, [sinPublicar]);
  const salir = useConfirmarAtras(sinPublicar);

  const dia = plan.dias[Math.min(diaIdx, plan.dias.length - 1)];
  const dIdx = plan.dias.indexOf(dia);
  const etiquetas = useMemo(() => etiquetasGrupo(dia), [dia]);
  const filas = filasDe(dia);
  const minutos = minutosDia(dia);
  const series = totalSeries(dia);
  const pasado = minutos > plan.minutos * 1.1;
  const semana = useMemo(() => seriesSemanales(plan), [plan]);
  const avisos = useMemo(() => avisosVolumen(plan), [plan]);
  const maxSemana = Math.max(SERIES_MAX, ...Object.values(semana));
  const biblioteca = useMemo(() => filtrarBiblioteca({ q, ...filtros }), [q, filtros]);

  // ——— Cambios sobre el plan ———
  const cambiarPlan = (patch: Partial<PlanRutina>) => setPlan((p) => ({ ...p, ...patch }));
  const editarDia = (fn: (d: Dia) => Dia) => setPlan((p) => ({ ...p, dias: p.dias.map((d, i) => (i === dIdx ? fn(d) : d)) }));
  const editarFila = (id: string, patch: Partial<Fila> | ((f: Fila) => Partial<Fila>)) =>
    editarDia((d) => ({
      ...d,
      bloques: Object.fromEntries(
        BLOQUES.map((b) => [
          b.id,
          d.bloques[b.id].map((f) => (f.id === id ? { ...f, ...(typeof patch === 'function' ? patch(f) : patch) } : f)),
        ]),
      ) as Dia['bloques'],
    }));
  const agregarFila = (key: string, bloque: BloqueId, idx?: number) => {
    if (dia.bloques[bloque].length >= MAX_FILAS_BLOQUE)
      return toast(`${nombreBloque(bloque)} ya tiene ${MAX_FILAS_BLOQUE} ejercicios`, true);
    editarDia((d) => {
      const arr = [...d.bloques[bloque]];
      arr.splice(idx === undefined ? arr.length : Math.min(idx, arr.length), 0, filaNueva(key));
      return { ...d, bloques: { ...d.bloques, [bloque]: arr } };
    });
    setCerrados((c) => ({ ...c, [bloque]: false }));
    toast(`${nombreEj(key)} → ${nombreBloque(bloque)}`);
  };
  const quitarFila = (id: string) =>
    editarDia((d) => ({
      ...d,
      bloques: Object.fromEntries(BLOQUES.map((b) => [b.id, d.bloques[b.id].filter((f) => f.id !== id)])) as Dia['bloques'],
    }));
  const duplicarFila = (id: string) =>
    editarDia((d) => ({
      ...d,
      bloques: Object.fromEntries(
        BLOQUES.map((b) => {
          const arr = d.bloques[b.id];
          const i = arr.findIndex((f) => f.id === id);
          if (i < 0 || arr.length >= MAX_FILAS_BLOQUE) return [b.id, arr];
          const n = [...arr];
          n.splice(i + 1, 0, copiarFila(arr[i]));
          return [b.id, n];
        }),
      ) as Dia['bloques'],
    }));

  // ——— Arrastrar y soltar ———
  const terminarArrastre = () => {
    setArrastre(null);
    setDestino(null);
    armado.current = null;
  };
  const soltar = () => {
    if (!arrastre || !destino) return terminarArrastre();
    const { bloque, idx } = destino;
    if (arrastre.src === 'lib') agregarFila(arrastre.key, bloque, idx);
    else {
      const id = arrastre.id;
      editarDia((d) => {
        let fila: Fila | undefined;
        const sin = Object.fromEntries(
          BLOQUES.map((b) => {
            const f = d.bloques[b.id].find((x) => x.id === id);
            if (f) fila = f;
            return [b.id, d.bloques[b.id].filter((x) => x.id !== id)];
          }),
        ) as Dia['bloques'];
        if (!fila) return d;
        const arr = [...sin[bloque]];
        arr.splice(Math.min(idx, arr.length), 0, fila);
        return { ...d, bloques: { ...sin, [bloque]: arr } };
      });
    }
    terminarArrastre();
  };
  const sobreBloque = (e: DragEvent<HTMLElement>, bloque: BloqueId) => {
    if (!arrastre) return;
    e.preventDefault();
    const filasEl = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-fila]')];
    let idx = 0;
    filasEl.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      if (e.clientY > r.top + r.height / 2) idx = i + 1;
    });
    setDestino((d) => (d && d.bloque === bloque && d.idx === idx ? d : { bloque, idx }));
  };
  const sobreEncabezado = (e: DragEvent, bloque: BloqueId) => {
    if (!arrastre) return;
    e.preventDefault();
    setCerrados((c) => ({ ...c, [bloque]: false }));
    setDestino((d) => (d && d.bloque === bloque ? d : { bloque, idx: 0 }));
  };
  const armar = (id: string) => {
    armado.current = id;
    window.addEventListener('mouseup', () => setTimeout(() => (armado.current = null), 0), { once: true });
  };

  // ——— Días ———
  const agregarDia = () => {
    if (plan.dias.length >= MAX_DIAS) return toast(`Una rutina puede tener hasta ${MAX_DIAS} días`, true);
    setPlan((p) => ({ ...p, dias: [...p.dias, diaNuevo('Nuevo')] }));
    setDiaIdx(plan.dias.length);
  };
  const duplicarDia = () => {
    if (plan.dias.length >= MAX_DIAS) return toast(`Una rutina puede tener hasta ${MAX_DIAS} días`, true);
    setPlan((p) => {
      const d = [...p.dias];
      d.splice(dIdx + 1, 0, copiarDia(dia));
      return { ...p, dias: d };
    });
    setDiaIdx(dIdx + 1);
    toast('Día duplicado');
  };
  const eliminarDia = () => {
    if (plan.dias.length < 2) return toast('La rutina necesita al menos un día', true);
    setPlan((p) => ({ ...p, dias: p.dias.filter((_, i) => i !== dIdx) }));
    setDiaIdx(Math.max(0, dIdx - 1));
  };

  // ——— Guardar y publicar ———
  const rutinaCon = (p: PlanRutina, estado: PlanRutina['estado'], ejercicios: Routine['exercises'], id = rutinaId): Routine => ({
    id,
    title: titulo.trim(),
    exercises: ejercicios,
    plan: { ...p, estado },
    ...(original?.folderId || (esNueva && carpetaNueva) ? { folderId: original?.folderId ?? carpetaNueva } : {}),
  });
  const validar = (paraPublicar: boolean): string | null => {
    if (!titulo.trim()) return 'Poné un nombre a la rutina';
    if (titulo.trim().length > 80) return 'El nombre puede tener hasta 80 letras';
    if (paraPublicar && !filasDe(plan.dias[0]).length)
      return esAlumno ? 'El Día 1 necesita al menos un ejercicio' : 'El Día 1 necesita al menos un ejercicio: es el que ven los alumnos';
    return null;
  };
  const resultado = (err: string | null, ok: string) => toast(err ? `No se pudo guardar: ${err}` : ok, !!err);

  const guardarBorrador = async () => {
    const e = validar(false);
    if (e) return toast(e, true);
    setGuardando(true);
    // El borrador no cambia lo que ven los alumnos: conservan la última versión publicada.
    const err = await saveRoutine(rutinaCon(plan, 'borrador', original?.exercises ?? []));
    setGuardando(false);
    resultado(err, 'Borrador guardado · los alumnos todavía no lo ven');
    if (!err) setPlan((p) => ({ ...p, estado: 'borrador' }));
    if (!err && esNueva) salir(() => navigate(fuente.ruta(rutinaId), { replace: true }));
  };
  const publicar = () => {
    const e = validar(true);
    if (e) return toast(e, true);
    if (alumnos > 0 && yaPublicada) setDialogo(true);
    else void confirmarPublicar('todos');
  };
  const confirmarPublicar = async (como: 'todos' | 'nuevas') => {
    setDialogo(false);
    setGuardando(true);
    if (como === 'nuevas') {
      // La versión nueva es otra rutina: los alumnos que ya la tienen siguen con la de antes.
      const nuevoId = uid();
      const err = await saveRoutine(rutinaCon({ ...plan, version: plan.version + 1 }, 'publicada', ejerciciosDelPlan(plan), nuevoId));
      setGuardando(false);
      resultado(err, 'Versión nueva publicada · solo nuevas asignaciones');
      if (!err) salir(() => navigate(fuente.ruta(nuevoId)));
      return;
    }
    const err = await saveRoutine(rutinaCon(plan, 'publicada', ejerciciosDelPlan(plan)));
    setGuardando(false);
    resultado(err, alumnos > 0 ? `Cambios publicados para ${alumnos} ${alumnos === 1 ? 'alumno' : 'alumnos'}` : 'Rutina publicada');
    if (!err) setPlan((p) => ({ ...p, estado: 'publicada' }));
    if (!err && esNueva) salir(() => navigate(fuente.ruta(rutinaId), { replace: true }));
  };
  /** El alumno no tiene borrador ni versiones: guarda y listo (el Día 1 va también como lista simple). */
  const guardarAlumno = async () => {
    const e = validar(true);
    if (e) return toast(e, true);
    setGuardando(true);
    const err = await saveRoutine(rutinaCon(plan, 'publicada', ejerciciosDelPlan(plan)));
    setGuardando(false);
    if (err) return resultado(err, '');
    setPlan((p) => ({ ...p, estado: 'publicada' }));
    // El aviso lo muestra la lista: este editor se desmonta al volver.
    salir(() => navigate(fuente.lista, { replace: true, state: { aviso: 'Rutina guardada' } }));
  };
  const eliminar = async () => {
    const aviso = esAlumno
      ? `¿Borrar la rutina «${original?.title}»?`
      : alumnos > 0
        ? `La tienen ${alumnos} alumnos: van a quedar sin rutina. ¿Eliminarla?`
        : '¿Eliminar la rutina?';
    if (!window.confirm(aviso)) return;
    const err = await deleteRoutine(rutinaId);
    resultado(err, 'Rutina eliminada');
    if (!err) salir(() => navigate(fuente.lista));
  };
  const volver = () => {
    if (sinPublicar && !window.confirm(AVISO_SIN_GUARDAR)) return;
    salir(() => navigate(fuente.lista));
  };

  // En la app del alumno ya hay un <main> alrededor: acá no se repite.
  const Raiz = esAlumno ? 'div' : 'main';
  if (!esNueva && !original && loading) return <Raiz className="rp" />;
  if (!esNueva && !original) {
    return (
      <Raiz className="rp">
        <div className="rp-vacio">Rutina no encontrada.</div>
      </Raiz>
    );
  }

  const publicada = plan.estado === 'publicada';
  const det = detalle ? ejercicioDe(detalle) : undefined;
  const aviso = avisos[0];

  return (
    <Raiz className="rp" onClick={() => tecnicaAbierta && setTecnicaAbierta(null)}>
      <header className="rp-head">
        <button
          type="button"
          className="rp-back"
          onClick={volver}
          title={esAlumno ? 'Volver a Mis rutinas' : 'Volver a Rutinas'}
          aria-label={esAlumno ? 'Volver a Mis rutinas' : 'Volver a Rutinas'}
        >
          <IconChevronLeft size={22} sw={2.6} />
        </button>
        <div className="rp-head-txt">
          <span className="rp-migas">
            {esAlumno ? 'Mis rutinas' : 'Rutinas'} › {esNueva ? 'Nueva' : 'Editar'}
          </span>
          <div className="rp-head-linea">
            <input
              className="rp-titulo"
              value={titulo}
              maxLength={80}
              placeholder="Nombre de la rutina"
              aria-label="Nombre de la rutina"
              onChange={(e) => setTitulo(e.target.value)}
              style={{ width: `${Math.min(460, Math.max(220, (titulo.length || 20) * 14.5))}px` }}
            />
            {!esAlumno && (
              <>
                <span className={`rp-chip ${publicada ? 'is-ok' : ''}`}>
                  <i />
                  {publicada ? 'Publicada' : 'Borrador'}
                </span>
                {plan.version > 1 && <span className="rp-chip">v{plan.version}</span>}
                <span className="rp-chip is-blanco">
                  <b className="num">{alumnos}</b> {alumnos === 1 ? 'alumno' : 'alumnos'}
                </span>
              </>
            )}
            {sinPublicar && <span className="rp-chip is-aviso">{esAlumno ? 'Cambios sin guardar' : 'Cambios sin publicar'}</span>}
          </div>
        </div>
        <button
          type="button"
          className={`rp-btn${vistaPrevia ? ' is-tinta' : ''}`}
          onClick={() => setVistaPrevia((v) => !v)}
          aria-pressed={vistaPrevia}
        >
          <IconPhoneApp size={20} sw={2.2} />
          Vista previa en app
        </button>
        {esAlumno ? (
          <button type="button" className="rp-btn is-y" onClick={guardarAlumno} disabled={guardando}>
            <IconCheck size={18} sw={2.6} />
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        ) : (
          <>
            <button type="button" className="rp-btn" onClick={guardarBorrador} disabled={guardando}>
              Guardar borrador
            </button>
            <button type="button" className="rp-btn is-y" onClick={publicar} disabled={guardando}>
              <IconSend size={18} sw={2.4} />
              {publicada ? 'Publicar cambios' : 'Publicar'}
            </button>
          </>
        )}
      </header>

      <div className="rp-cols">
        {/* ——— Datos generales ——— */}
        <aside className="rp-datos">
          <h2>Datos generales</h2>
          <Campo etiqueta="NOMBRE">
            <input className="rp-input" value={titulo} maxLength={80} onChange={(e) => setTitulo(e.target.value)} />
          </Campo>
          {!esAlumno && (
            <Campo etiqueta="DESCRIPCIÓN">
              <textarea
                className="rp-area"
                rows={3}
                maxLength={400}
                value={plan.descripcion}
                onChange={(e) => cambiarPlan({ descripcion: e.target.value })}
              />
            </Campo>
          )}
          <Campo etiqueta="OBJETIVO">
            <div className="rp-fichas">
              {(Object.keys(OBJETIVOS) as Objetivo[]).map((k) => {
                const on = plan.objetivo === k;
                return (
                  <button
                    key={k}
                    type="button"
                    className="rp-ficha is-obj"
                    aria-pressed={on}
                    onClick={() => cambiarPlan({ objetivo: k })}
                    style={{
                      background: on ? `var(--g-${k}S)` : 'var(--s2)',
                      color: on ? `var(--g-${k})` : 'var(--tx2)',
                      boxShadow: on ? `inset 0 0 0 2px var(--g-${k})` : 'none',
                    }}
                  >
                    <i style={{ background: `var(--g-${k})` }} />
                    {OBJETIVOS[k]}
                  </button>
                );
              })}
            </div>
          </Campo>
          <Campo etiqueta="NIVEL">
            <div className="rp-seg">
              {NIVELES.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  aria-pressed={plan.nivel === n.id}
                  className={plan.nivel === n.id ? 'is-on' : ''}
                  onClick={() => cambiarPlan({ nivel: n.id })}
                >
                  {n.label}
                </button>
              ))}
            </div>
          </Campo>
          <div className="rp-steppers">
            <Contador
              etiqueta="días por semana"
              valor={plan.diasPorSemana}
              min={1}
              max={7}
              paso={1}
              onCambia={(n) => cambiarPlan({ diasPorSemana: n })}
            />
            <Contador
              etiqueta="min por sesión"
              valor={plan.minutos}
              min={15}
              max={150}
              paso={5}
              onCambia={(n) => cambiarPlan({ minutos: n })}
            />
            <Contador etiqueta="semanas" valor={plan.semanas} min={1} max={52} paso={1} onCambia={(n) => cambiarPlan({ semanas: n })} />
          </div>
          <Campo etiqueta="DIVISIÓN">
            <div className="rp-fichas">
              {DIVISIONES.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`rp-ficha${plan.division === d ? ' is-tinta' : ''}`}
                  aria-pressed={plan.division === d}
                  onClick={() => cambiarPlan({ division: d })}
                >
                  {d}
                </button>
              ))}
            </div>
          </Campo>
          <Campo etiqueta="EQUIPAMIENTO">
            <div className="rp-fichas">
              {EQUIPAMIENTOS.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`rp-ficha${plan.equipamiento === d ? ' is-tinta' : ''}`}
                  aria-pressed={plan.equipamiento === d}
                  onClick={() => cambiarPlan({ equipamiento: d })}
                >
                  {d}
                </button>
              ))}
            </div>
          </Campo>
          {!esAlumno && (
            <Campo etiqueta="RECOMENDACIONES">
              <div className="rp-reco is-ok">
                <span>
                  <IconCheckCircle size={16} sw={2.4} />
                  Ideal para
                </span>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={plan.paraQuien}
                  onChange={(e) => cambiarPlan({ paraQuien: e.target.value })}
                  aria-label="Ideal para"
                />
              </div>
              <div className="rp-reco is-no">
                <span>
                  <IconX size={16} sw={2.6} />
                  No se recomienda para
                </span>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={plan.noParaQuien}
                  onChange={(e) => cambiarPlan({ noParaQuien: e.target.value })}
                  aria-label="No se recomienda para"
                />
              </div>
            </Campo>
          )}
          {!esNueva && (
            <button type="button" className="rp-eliminar" onClick={eliminar}>
              <IconTrash size={16} sw={2.4} /> {esAlumno ? 'Borrar rutina' : 'Eliminar rutina'}
            </button>
          )}
        </aside>

        {/* ——— Días, bloques y ejercicios ——— */}
        <section className="rp-centro">
          <div className="rp-tabs" role="tablist" aria-label="Días de la rutina">
            {plan.dias.map((d, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === dIdx}
                className={`rp-tab${i === dIdx ? ' is-on' : ''}`}
                onClick={() => (setDiaIdx(i), terminarArrastre())}
              >
                <span>
                  Día {i + 1} · {d.nombre || 'Sin nombre'}
                </span>
                <b className="num">{filasDe(d).length}</b>
              </button>
            ))}
            <button type="button" className="rp-agregar-dia" onClick={agregarDia}>
              <IconPlus size={18} sw={2.6} /> Agregar día
            </button>
          </div>

          <div className="rp-dia">
            <span className="rp-dia-tag num">Día {dIdx + 1}</span>
            <input
              value={dia.nombre}
              maxLength={40}
              placeholder="Nombre del día"
              aria-label="Nombre del día"
              onChange={(e) => editarDia((d) => ({ ...d, nombre: e.target.value }))}
            />
            <span className="rp-dia-stats">
              ≈ {minutos} min · {filas.length} ejercicios · {series} series
            </span>
            <button type="button" className="rp-mini" onClick={duplicarDia}>
              <IconCopy size={16} sw={2.2} /> Duplicar día
            </button>
            <button type="button" className="rp-mini is-icono" onClick={eliminarDia} title="Eliminar día" aria-label="Eliminar día">
              <IconTrash size={18} sw={2.2} />
            </button>
          </div>

          <div className="rp-bloques">
            {BLOQUES.map((b) => {
              const lista = dia.bloques[b.id];
              const abierto = !cerrados[b.id];
              const sets = lista.reduce((a, f) => a + f.series, 0);
              const idArrastrado = arrastre?.src === 'fila' ? arrastre.id : null;
              const visibles = lista.filter((f) => f.id !== idArrastrado);
              const ph = arrastre && destino?.bloque === b.id ? Math.min(destino.idx, visibles.length) : null;
              const esTarget = destinoAgregar === b.id;
              const items: (Fila | 'ph')[] = [...visibles];
              if (ph !== null) items.splice(ph, 0, 'ph');
              const nombreArr = arrastre
                ? arrastre.src === 'lib'
                  ? nombreEj(arrastre.key)
                  : nombreEj(filas.find((f) => f.id === arrastre.id)?.ex ?? '')
                : '';
              return (
                <div key={b.id} className="rp-bloque">
                  <div
                    className="rp-bloque-head"
                    role="button"
                    tabIndex={0}
                    aria-expanded={abierto}
                    onClick={() => setCerrados((c) => ({ ...c, [b.id]: abierto }))}
                    onKeyDown={(e) =>
                      (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setCerrados((c) => ({ ...c, [b.id]: abierto })))
                    }
                    onDragOver={(e) => sobreEncabezado(e, b.id)}
                    onDrop={(e) => (e.preventDefault(), e.stopPropagation(), soltar())}
                  >
                    <IconChevronDown
                      size={20}
                      sw={2.4}
                      style={{ transform: abierto ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}
                    />
                    <b>{b.label}</b>
                    <span className="rp-bloque-meta">
                      {lista.length ? `${lista.length} ${lista.length === 1 ? 'ejercicio' : 'ejercicios'} · ${sets} series` : 'Vacío'}
                    </span>
                    <button
                      type="button"
                      className={`rp-bloque-add${esTarget ? ' is-target' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDestinoAgregar(b.id);
                        setDetalle(null);
                        setVistaPrevia(false);
                        setCerrados((c) => ({ ...c, [b.id]: false }));
                        toast(`Elegí un ejercicio para ${b.label}`);
                      }}
                    >
                      <IconPlus size={15} sw={2.6} /> Ejercicio
                    </button>
                  </div>
                  {abierto && (
                    <div
                      className="rp-filas"
                      onDragOver={(e) => sobreBloque(e, b.id)}
                      onDrop={(e) => (e.preventDefault(), e.stopPropagation(), soltar())}
                    >
                      {items.map((it) =>
                        it === 'ph' ? (
                          <div key="ph" className="rp-ph">
                            <IconPlus size={18} sw={2.6} /> Soltá acá · {nombreArr}
                          </div>
                        ) : (
                          <FilaView
                            key={it.id}
                            fila={it}
                            esAlumno={esAlumno}
                            etiqueta={etiquetas.get(it.id)}
                            tecnicaAbierta={tecnicaAbierta === it.id}
                            armada={armado.current === it.id}
                            onTecnica={() => setTecnicaAbierta((t) => (t === it.id ? null : it.id))}
                            onCambia={(patch) => editarFila(it.id, patch)}
                            onDuplicar={() => duplicarFila(it.id)}
                            onQuitar={() => quitarFila(it.id)}
                            onDetalle={() => (setDetalle(it.ex), setVistaPrevia(false))}
                            onArmar={() => armar(it.id)}
                            onArrastrar={(e) => {
                              if (armado.current !== it.id) return e.preventDefault();
                              e.dataTransfer.effectAllowed = 'move';
                              try {
                                e.dataTransfer.setData('text/plain', it.id);
                              } catch {
                                /* algunos navegadores no dejan */
                              }
                              const i = visibles.findIndex((x) => x.id === it.id);
                              setTimeout(() => {
                                setArrastre({ src: 'fila', id: it.id });
                                setDestino({ bloque: b.id, idx: i });
                                setTecnicaAbierta(null);
                              }, 0);
                            }}
                            onFinArrastre={terminarArrastre}
                            onSugerirAlt={() => {
                              const pos = alternativasPosibles(it);
                              if (!pos.length)
                                return toast(`No hay otra alternativa para ${ejercicioDe(it.ex)?.musculo ?? 'este ejercicio'}`, true);
                              editarFila(it.id, (f) => ({ alt: [...f.alt, pos[0]] }));
                            }}
                          />
                        ),
                      )}
                      {!visibles.length && ph === null && (
                        <div
                          className="rp-vacio-bloque"
                          onDragOver={(e) => (e.preventDefault(), e.stopPropagation(), setDestino({ bloque: b.id, idx: 0 }))}
                        >
                          Arrastrá ejercicios acá desde la biblioteca
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ——— Biblioteca, detalle o vista previa ——— */}
        <aside className={`rp-lado${vistaPrevia ? ' is-previa' : ''}`}>
          {vistaPrevia ? (
            <>
              <div className="rp-lado-tit">
                <b>Vista previa en app</b>
                <button
                  type="button"
                  className="rp-cerrar"
                  onClick={() => setVistaPrevia(false)}
                  aria-label="Cerrar la vista previa"
                  title="Cerrar"
                >
                  <IconX size={16} sw={2.4} />
                </button>
              </div>
              <span className="rp-sub">
                {esAlumno ? `Así se ve el Día ${dIdx + 1} en tu celular.` : `Así ve el alumno el Día ${dIdx + 1} en su celular.`}
              </span>
              <Telefono titulo={titulo || 'Nueva rutina'} dia={dia} dIdx={dIdx} etiquetas={etiquetas} minutos={minutos} series={series} />
            </>
          ) : det ? (
            <>
              <button type="button" className="rp-atras" onClick={() => setDetalle(null)}>
                <IconChevronLeft size={16} sw={2.6} /> Biblioteca
              </button>
              <div className="rp-video" aria-hidden="true">
                <div>
                  <IconPlay size={22} sw={2.4} />
                </div>
                <span>{abreviaturaDe(det.musculo)}</span>
              </div>
              <h3>{det.nombre}</h3>
              <div className="rp-chips">
                <span>{det.patron}</span>
                <span>{det.equipo}</span>
              </div>
              <span className="rp-etq">MÚSCULOS TRABAJADOS</span>
              <div className="rp-chips">
                <span className="is-y">{det.musculo}</span>
                {det.secundarios &&
                  det.secundarios.split(', ').map((m) => (
                    <span key={m} className="is-ysoft">
                      {m}
                    </span>
                  ))}
              </div>
              <span className="rp-etq">INSTRUCCIONES</span>
              <ol className="rp-pasos">
                {pasosDe(det).map((p, i) => (
                  <li key={i}>
                    <b className="num">{i + 1}</b>
                    <span>{p}</span>
                  </li>
                ))}
              </ol>
              <button type="button" className="rp-btn is-y rp-ancho" onClick={() => agregarFila(det.id, destinoAgregar)}>
                <IconPlus size={18} sw={2.6} /> Agregar a {nombreBloque(destinoAgregar)}
              </button>
            </>
          ) : (
            <>
              <div className="rp-lado-tit">
                <b>Biblioteca de ejercicios</b>
                <span className="num">{biblioteca.length}</span>
              </div>
              <div className="rp-sub rp-sub-linea">
                <span>Se agrega a</span>
                <b>{nombreBloque(destinoAgregar)}</b>
                <span>o arrastralo</span>
              </div>
              <label className="rp-buscar">
                <IconSearch size={18} sw={2.4} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" />
              </label>
              <div className="rp-filtros">
                {FILTROS.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={filtros[k] || filtroAbierto === k ? 'is-on' : ''}
                    aria-expanded={filtroAbierto === k}
                    onClick={() => setFiltroAbierto((f) => (f === k ? null : k))}
                  >
                    <span>{filtros[k] ?? label}</span>
                    <IconChevronDown size={14} sw={2.4} />
                  </button>
                ))}
              </div>
              {filtroAbierto && (
                <div className="rp-opciones">
                  {[null, ...valoresDe(filtroAbierto)].map((v) => (
                    <button
                      key={v ?? 'todos'}
                      type="button"
                      className={filtros[filtroAbierto] === v ? 'is-on' : ''}
                      onClick={() => (setFiltros((f) => ({ ...f, [filtroAbierto]: v })), setFiltroAbierto(null))}
                    >
                      {v ?? 'Todos'}
                    </button>
                  ))}
                </div>
              )}
              <div className="rp-lib">
                {biblioteca.map((e) => {
                  const levantado = arrastre?.src === 'lib' && arrastre.key === e.id;
                  return (
                    <div
                      key={e.id}
                      className={`rp-lib-item${levantado ? ' is-levantado' : ''}`}
                      draggable
                      onDragStart={(ev) => {
                        ev.dataTransfer.effectAllowed = 'copy';
                        try {
                          ev.dataTransfer.setData('text/plain', e.id);
                        } catch {
                          /* ver arriba */
                        }
                        setArrastre({ src: 'lib', key: e.id });
                        setDestino(null);
                      }}
                      onDragEnd={terminarArrastre}
                      onClick={() => setDetalle(e.id)}
                    >
                      <div className="rp-mini-foto">
                        <span>{abreviaturaDe(e.musculo)}</span>
                      </div>
                      <div className="rp-lib-txt">
                        <b>{e.nombre}</b>
                        <span>
                          {e.musculo} · {e.equipo}
                        </span>
                      </div>
                      <button
                        type="button"
                        title="Agregar"
                        aria-label={`Agregar ${e.nombre} a ${nombreBloque(destinoAgregar)}`}
                        onClick={(ev) => (ev.stopPropagation(), agregarFila(e.id, destinoAgregar))}
                      >
                        <IconPlus size={16} sw={2.6} />
                      </button>
                    </div>
                  );
                })}
                {!biblioteca.length && <span className="rp-lib-vacia">Ningún ejercicio coincide.</span>}
              </div>
            </>
          )}
        </aside>
      </div>

      {/* ——— Duración y volumen ——— */}
      <footer className="rp-barra">
        <div className="rp-dur">
          <div className={`rp-dur-ico${pasado ? ' is-aviso' : ''}`}>
            <IconClock size={22} sw={2.2} />
          </div>
          <div>
            <b className="num">≈ {minutos} min</b>
            <span className={pasado ? 'is-aviso' : ''}>
              {pasado ? `${minutos - plan.minutos} min más que lo planificado (${plan.minutos})` : `por sesión · objetivo ${plan.minutos}`}
            </span>
          </div>
        </div>
        <div className="rp-dato">
          <b className="num">{filas.length}</b>
          <span>ejercicios · Día {dIdx + 1}</span>
        </div>
        <div className="rp-dato">
          <b className="num">{series}</b>
          <span>series · Día {dIdx + 1}</span>
        </div>
        <div className="rp-semana">
          <span className="rp-etq">SERIES SEMANALES POR GRUPO</span>
          <div>
            {GRUPOS_SEMANA.map(([m, l]) => {
              const n = semana[m];
              const mal = n < SERIES_MIN ? 'bajo' : n > SERIES_MAX ? 'alto' : '';
              return (
                <div key={m} title={`${m}: ${n} series por semana`}>
                  <span className={mal ? `is-${mal}` : ''}>{n}</span>
                  <i className={mal ? `is-${mal}` : ''} style={{ height: `${Math.max(3, Math.round((n / maxSemana) * 30))}px` }} />
                  <small>{l}</small>
                </div>
              );
            })}
          </div>
        </div>
        {aviso ? (
          <div className="rp-aviso">
            <IconAlert size={20} sw={2.2} />
            <div>
              <b>
                {aviso.grupo}: {aviso.series} series/sem{avisos.length > 1 ? ` y ${avisos.length - 1} más` : ''}
              </b>
              <span>
                Quedó {aviso.tipo === 'bajo' ? 'por debajo' : 'por encima'} del rango recomendado ({SERIES_MIN} a {SERIES_MAX}).
              </span>
            </div>
          </div>
        ) : (
          <div className="rp-equilibrado">
            <IconCheck size={18} sw={2.8} /> Volumen equilibrado
          </div>
        )}
      </footer>

      {dialogo && (
        <div className="rp-fondo" onClick={() => setDialogo(false)}>
          <div className="rp-dialogo" role="dialog" aria-modal="true" aria-label="Publicar cambios" onClick={(e) => e.stopPropagation()}>
            <div className="rp-dialogo-ico">
              <IconSend size={26} sw={2.2} />
            </div>
            <div className="rp-dialogo-txt">
              <h2>Esta rutina la {alumnos === 1 ? 'tiene 1 alumno' : `tienen ${alumnos} alumnos`}</h2>
              <span>¿Actualizar para todos o solo para nuevas asignaciones?</span>
            </div>
            <div className="rp-opcs">
              {(
                [
                  [
                    'todos',
                    alumnos === 1 ? 'Actualizar para el alumno' : `Actualizar para los ${alumnos}`,
                    'Ven los cambios en su próximo entrenamiento. Su historial no cambia.',
                  ],
                  [
                    'nuevas',
                    'Solo nuevas asignaciones',
                    `${alumnos === 1 ? 'El alumno sigue' : `Los ${alumnos} siguen`} con la versión actual. Esta queda como versión nueva.`,
                  ],
                ] as const
              ).map(([k, t, d]) => (
                <button
                  key={k}
                  type="button"
                  className={`rp-opc${eleccion === k ? ' is-on' : ''}`}
                  aria-pressed={eleccion === k}
                  onClick={() => setEleccion(k)}
                >
                  <i>
                    <b />
                  </i>
                  <div>
                    <b>{t}</b>
                    <span>{d}</span>
                  </div>
                </button>
              ))}
            </div>
            <div className="rp-dialogo-pie">
              <button type="button" className="rp-btn" onClick={() => setDialogo(false)}>
                Cancelar
              </button>
              <button type="button" className="rp-btn is-y" onClick={() => void confirmarPublicar(eleccion)}>
                Publicar cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </Raiz>
  );
}

function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="rp-campo">
      <span className="rp-etq">{etiqueta}</span>
      {children}
    </div>
  );
}

function Contador({
  etiqueta,
  valor,
  min,
  max,
  paso,
  onCambia,
}: {
  etiqueta: string;
  valor: number;
  min: number;
  max: number;
  paso: number;
  onCambia: (n: number) => void;
}) {
  return (
    <div className="rp-contador">
      <b className="num">{valor}</b>
      <span>{etiqueta}</span>
      <div>
        <button
          type="button"
          aria-label={`Menos ${etiqueta}`}
          disabled={valor <= min}
          onClick={() => onCambia(Math.max(min, valor - paso))}
        >
          <IconMinus size={16} sw={2.6} />
        </button>
        <button type="button" aria-label={`Más ${etiqueta}`} disabled={valor >= max} onClick={() => onCambia(Math.min(max, valor + paso))}>
          <IconPlus size={16} sw={2.6} />
        </button>
      </div>
    </div>
  );
}

type FilaViewProps = {
  fila: Fila;
  esAlumno: boolean;
  etiqueta?: { label: string; color: string };
  tecnicaAbierta: boolean;
  armada: boolean;
  onTecnica: () => void;
  onCambia: (patch: Partial<Fila> | ((f: Fila) => Partial<Fila>)) => void;
  onDuplicar: () => void;
  onQuitar: () => void;
  onDetalle: () => void;
  onArmar: () => void;
  onArrastrar: (e: DragEvent<HTMLDivElement>) => void;
  onFinArrastre: () => void;
  onSugerirAlt: () => void;
};

function FilaView({
  fila: f,
  esAlumno,
  etiqueta,
  tecnicaAbierta,
  armada,
  onTecnica,
  onCambia,
  onDuplicar,
  onQuitar,
  onDetalle,
  onArmar,
  onArrastrar,
  onFinArrastre,
  onSugerirAlt,
}: FilaViewProps) {
  const e = ejercicioDe(f.ex);
  const t = TECNICAS[f.tecnica];
  const color = etiqueta ? etiqueta.color : f.tecnica === 'drop' ? 'var(--yLinea)' : 'transparent';
  return (
    <div
      className="rp-fila"
      data-fila
      draggable={armada}
      onDragStart={onArrastrar}
      onDragEnd={onFinArrastre}
      style={{ zIndex: tecnicaAbierta ? 20 : 1 }}
    >
      <div className="rp-fila-marca" style={{ background: color }} />
      <div className="rp-fila-grip">
        <div className="rp-grip" onMouseDown={onArmar} title="Arrastrar para mover" aria-hidden="true">
          <IconGrip size={16} sw={2.2} />
        </div>
        {etiqueta && (
          <span className="rp-etiqueta num" style={{ background: color }}>
            {etiqueta.label}
          </span>
        )}
      </div>
      <button
        type="button"
        className="rp-fila-foto"
        onClick={onDetalle}
        title="Ver detalle"
        aria-label={`Ver detalle de ${nombreEj(f.ex)}`}
      >
        <span>{abreviaturaDe(e?.musculo ?? '')}</span>
      </button>
      <div className="rp-fila-cuerpo">
        <div className="rp-fila-linea">
          <button type="button" className="rp-fila-nombre" onClick={onDetalle}>
            {nombreEj(f.ex)}
          </button>
          <span className="rp-fila-musculo">{e?.musculo}</span>
          <span style={{ flex: 1 }} />
          <div className="rp-tecnica">
            <button
              type="button"
              style={{ background: t.bg, color: t.fg }}
              aria-haspopup="listbox"
              aria-expanded={tecnicaAbierta}
              onClick={(ev) => (ev.stopPropagation(), onTecnica())}
            >
              {t.label}
              <IconChevronDown size={14} sw={2.6} />
            </button>
            {tecnicaAbierta && (
              <div className="rp-tecnica-menu" role="listbox" onClick={(ev) => ev.stopPropagation()}>
                {TECNICA_IDS.map((k: Tecnica) => (
                  <button
                    key={k}
                    type="button"
                    role="option"
                    aria-selected={k === f.tecnica}
                    className={k === f.tecnica ? 'is-on' : ''}
                    onClick={() => (onCambia({ tecnica: k }), onTecnica())}
                  >
                    <i style={{ background: TECNICAS[k].marca }} />
                    {TECNICAS[k].label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="rp-icono" onClick={onDuplicar} title="Duplicar" aria-label="Duplicar ejercicio">
            <IconCopy size={16} sw={2.2} />
          </button>
          <button type="button" className="rp-icono is-no" onClick={onQuitar} title="Quitar" aria-label="Quitar ejercicio">
            <IconTrash size={16} sw={2.2} />
          </button>
        </div>
        <div className="rp-fila-datos">
          <div className="rp-dato-celda">
            <span>SERIES</span>
            <div>
              <button type="button" aria-label="Menos series" onClick={() => onCambia((x) => ({ series: Math.max(1, x.series - 1) }))}>
                −
              </button>
              <b className="num">{f.series}</b>
              <button
                type="button"
                aria-label="Más series"
                onClick={() => onCambia((x) => ({ series: Math.min(MAX_SERIES, x.series + 1) }))}
              >
                +
              </button>
            </div>
          </div>
          <label className="rp-dato-celda">
            <span>REPS</span>
            <input value={f.reps} maxLength={40} onChange={(ev) => onCambia({ reps: ev.target.value })} />
          </label>
          <label className="rp-dato-celda">
            <span>CARGA · RIR / RPE</span>
            <input value={f.carga} maxLength={40} onChange={(ev) => onCambia({ carga: ev.target.value })} />
          </label>
          <label className="rp-dato-celda">
            <span>DESCANSO · S</span>
            <input
              inputMode="numeric"
              value={String(f.descanso)}
              onChange={(ev) => onCambia({ descanso: Math.min(MAX_DESCANSO, parseInt(ev.target.value.replace(/\D/g, '') || '0', 10)) })}
            />
          </label>
        </div>
        <div className="rp-fila-pie">
          <input
            className="rp-nota"
            value={f.nota}
            maxLength={400}
            placeholder={esAlumno ? 'Nota (opcional)' : 'Nota del entrenador'}
            aria-label={esAlumno ? 'Nota del ejercicio' : 'Nota del entrenador'}
            onChange={(ev) => onCambia({ nota: ev.target.value })}
          />
          <span className="rp-alt-tit">ALT.</span>
          {f.alt.map((a) => (
            <button
              key={a}
              type="button"
              className="rp-alt"
              title="Quitar alternativa"
              aria-label={`Quitar la alternativa ${nombreEj(a)}`}
              onClick={() => onCambia((x) => ({ alt: x.alt.filter((y) => y !== a) }))}
            >
              <span>{nombreEj(a)}</span>
            </button>
          ))}
          {f.alt.length < MAX_ALTERNATIVAS && (
            <button
              type="button"
              className="rp-alt-mas"
              title="Sugerir alternativa"
              aria-label="Sugerir alternativa"
              onClick={onSugerirAlt}
            >
              <IconPlus size={16} sw={2.4} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Telefono({
  titulo,
  dia,
  dIdx,
  etiquetas,
  minutos,
  series,
}: {
  titulo: string;
  dia: Dia;
  dIdx: number;
  etiquetas: Map<string, { label: string; color: string }>;
  minutos: number;
  series: number;
}) {
  const bloques = BLOQUES.filter((b) => dia.bloques[b.id].length);
  const ejercicios = filasDe(dia).length;
  return (
    <div className="rp-tel" data-mode="dark">
      <div className="rp-tel-barra">
        <span>18:42</span>
        <i />
        <span>100%</span>
      </div>
      <div className="rp-tel-cuerpo">
        <div>
          <span className="rp-tel-kicker">{titulo.toUpperCase()}</span>
          <span className="rp-tel-titulo">
            Día {dIdx + 1} · {dia.nombre || 'Sin nombre'}
          </span>
        </div>
        <div className="rp-tel-stats">
          {[
            [minutos, 'minutos'],
            [ejercicios, 'ejercicios'],
            [series, 'series'],
          ].map(([v, l]) => (
            <div key={l}>
              <b className="num">{v}</b>
              <span>{l}</span>
            </div>
          ))}
        </div>
        <div className="rp-tel-empezar">
          Empezar rutina <IconChevronLeft size={18} sw={2.6} style={{ transform: 'rotate(180deg)' }} />
        </div>
        {bloques.map((b) => (
          <div key={b.id} className="rp-tel-bloque">
            <span>{b.label.toUpperCase()}</span>
            {dia.bloques[b.id].map((f) => {
              const l = etiquetas.get(f.id);
              return (
                <div key={f.id} className="rp-tel-fila">
                  <i style={{ background: l ? l.color : 'transparent' }} />
                  <div>
                    <div>
                      {l && (
                        <b className="num" style={{ background: l.color }}>
                          {l.label}
                        </b>
                      )}
                      <strong>{nombreEj(f.ex)}</strong>
                    </div>
                    <small>
                      {f.series} × {f.reps}
                      {f.carga && f.carga !== '—' ? ` · ${f.carga}` : ''}
                    </small>
                  </div>
                  <span className="num">{f.descanso ? `${f.descanso} s` : ''}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
