import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  IconCalendar,
  IconChevronLeft,
  IconCopy,
  IconMore,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUsers,
  IconX,
} from '../../components/Icons';
import { Modal } from '../../components/ui';
import { useStore } from '../../data/store';
import { FOLDER_COLORS, FOLDER_COLOR_NAME, MAX_FOLDER_NAME, uid, type Folder, type FolderColor, type Routine } from '../../data/types';
import { buscarRutinas, musculosDe, nombreCarpetaRepetido, resumenRutina, rutinasDe, vistaPreviaCarpeta } from '../../lib/carpetas';
import { useAdmin } from './AdminContext';
import './rutinasCarpetas.css';

const colorDe = (c: FolderColor) => `var(--g-${c})`;
const suaveDe = (c: FolderColor) => `var(--g-${c}S)`;

function IconCarpeta({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
  );
}

/** Rutinas del gimnasio ordenadas en carpetas: abrir una carpeta, buscar en todas, crear carpetas y mover rutinas con el menú ⋯. */
export default function Rutinas() {
  const { db, loading, saveRoutine, deleteRoutine, saveFolder, deleteFolder, moveRoutine } = useStore();
  const { toast } = useAdmin();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [moviendo, setMoviendo] = useState<Routine | null>(null);
  const [nuevaCarpeta, setNuevaCarpeta] = useState(false);

  const assigned = useMemo(() => {
    const c = new Map<string, number>();
    for (const m of db.members) if (m.routineId) c.set(m.routineId, (c.get(m.routineId) ?? 0) + 1);
    return c;
  }, [db.members]);

  const folders = db.folders;
  const porId = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  // La carpeta abierta va en la dirección (?carpeta=): el botón «atrás» del navegador vuelve a las carpetas.
  const idAbierta = params.get('carpeta');
  const cur = idAbierta ? (porId.get(idAbierta) ?? null) : null;
  const buscando = q.trim() !== '';

  const lista = useMemo(() => {
    if (buscando) return buscarRutinas(db.routines, q);
    return rutinasDe(db.routines, folders, cur ? cur.id : null);
  }, [db.routines, folders, cur, q, buscando]);

  // Cierra el menú ⋯ al tocar afuera o con Escape.
  useEffect(() => {
    if (!menuId) return;
    const fuera = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[data-rc-menu]')) setMenuId(null);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenuId(null);
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', esc);
    };
  }, [menuId]);

  const abrir = (id: string | null) => {
    setMenuId(null);
    setQ('');
    setParams(id ? { carpeta: id } : {}, { replace: false });
  };
  const resultado = (err: string | null, ok: string) => toast(err ? `No se pudo guardar: ${err}` : ok, !!err);

  const nuevaRutina = () => navigate(`/admin/rutinas/nueva${cur ? `?carpeta=${cur.id}` : ''}`);
  const duplicar = async (r: Routine) => {
    setMenuId(null);
    const err = await saveRoutine({ ...r, id: uid(), title: `${r.title} (copia)`.slice(0, 80) });
    resultado(err, 'Copia creada en la misma carpeta');
  };
  const eliminar = async (r: Routine) => {
    setMenuId(null);
    const n = assigned.get(r.id) ?? 0;
    const aviso =
      n > 0
        ? `La tienen ${n} ${n === 1 ? 'alumno' : 'alumnos'}: van a quedar sin rutina. ¿Eliminar «${r.title}»?`
        : `¿Eliminar «${r.title}»?`;
    if (!window.confirm(aviso)) return;
    resultado(await deleteRoutine(r.id), `${r.title} eliminada`);
  };
  const mover = async (r: Routine, f: Folder | null) => {
    setMoviendo(null);
    const err = await moveRoutine(r.id, f ? f.id : null);
    resultado(err, `${r.title} → ${f ? f.name : 'Sin carpeta'}`);
  };
  const eliminarCarpeta = async (f: Folder) => {
    const n = rutinasDe(db.routines, folders, f.id).length;
    const aviso =
      n > 0
        ? `«${f.name}» tiene ${n} ${n === 1 ? 'rutina' : 'rutinas'}. No se borran: quedan sin carpeta. ¿Eliminar la carpeta?`
        : `¿Eliminar la carpeta «${f.name}»?`;
    if (!window.confirm(aviso)) return;
    const err = await deleteFolder(f.id);
    resultado(err, `Carpeta «${f.name}» eliminada`);
    if (!err) abrir(null);
  };

  const sinNada = !loading && !db.routines.length && !folders.length;
  const sueltas = !cur && !buscando ? lista : [];

  return (
    <main className="page rc" onClick={() => menuId && setMenuId(null)}>
      <header className="rc-cab">
        {cur && !buscando && (
          <button type="button" className="rc-volver" onClick={() => abrir(null)} title="Volver a carpetas" aria-label="Volver a carpetas">
            <IconChevronLeft size={22} sw={2.6} />
          </button>
        )}
        <div className="rc-tit">
          <nav className="rc-migas" aria-label="Ubicación">
            <button type="button" onClick={() => abrir(null)}>
              Rutinas
            </button>
            {cur && !buscando && (
              <>
                <span aria-hidden="true">›</span>
                <span className="rc-migas-act">{cur.name}</span>
              </>
            )}
          </nav>
          <div className="rc-h1">
            {cur && !buscando && <i style={{ background: colorDe(cur.color) }} aria-hidden="true" />}
            <h1>{buscando ? 'Resultados' : cur ? cur.name : 'Rutinas'}</h1>
            <span className="num">{buscando || cur ? lista.length : db.routines.length}</span>
          </div>
        </div>
        <label className="rc-buscar">
          <IconSearch size={20} sw={2.4} />
          <span className="sr-only">Buscar en todas las rutinas</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en todas las rutinas" />
          {q && (
            <button type="button" aria-label="Borrar búsqueda" onClick={() => setQ('')}>
              <IconX size={18} sw={2.4} />
            </button>
          )}
        </label>
        <div className="rc-acc">
          <button type="button" className="btn" onClick={() => navigate('/admin/rutinas/plan')}>
            <IconCalendar size={20} sw={2.4} />
            <span>Plan semanal</span>
          </button>
          {!cur && !buscando && (
            <button type="button" className="btn" onClick={() => setNuevaCarpeta(true)}>
              <IconCarpeta size={20} />
              <span>Nueva carpeta</span>
            </button>
          )}
          {cur && !buscando && (
            <button type="button" className="btn" onClick={() => void eliminarCarpeta(cur)}>
              <IconTrash size={20} sw={2.2} />
              <span>Eliminar carpeta</span>
            </button>
          )}
          <button type="button" className="btn btn-y" onClick={nuevaRutina}>
            <IconPlus size={20} sw={2.6} />
            <span>{cur && !buscando ? `Nueva rutina en ${cur.name}` : 'Nueva rutina'}</span>
          </button>
        </div>
      </header>

      {sinNada && <div className="empty">Todavía no hay rutinas. Creá la primera con «Nueva rutina».</div>}

      {!cur && !buscando && !sinNada && (
        <section className="rc-sec" aria-label="Carpetas">
          <h2 className="rc-etq">CARPETAS</h2>
          <div className="rc-carpetas">
            {folders.map((f) => {
              const rs = rutinasDe(db.routines, folders, f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  className="rc-carpeta"
                  style={{ '--c': colorDe(f.color), '--cs': suaveDe(f.color) } as React.CSSProperties}
                  onClick={() => abrir(f.id)}
                >
                  <span className="rc-carpeta-fila">
                    <span className="rc-carpeta-ico">
                      <IconCarpeta size={30} />
                    </span>
                    <span className="num rc-carpeta-n">{rs.length}</span>
                  </span>
                  <span className="rc-carpeta-nombre">{f.name}</span>
                  <span className="rc-carpeta-prev">{vistaPreviaCarpeta(rs)}</span>
                </button>
              );
            })}
            <button type="button" className="rc-carpeta rc-carpeta--nueva" onClick={() => setNuevaCarpeta(true)}>
              <IconPlus size={30} sw={2.4} />
              Nueva carpeta
            </button>
          </div>
        </section>
      )}

      {sueltas.length > 0 && <h2 className="rc-etq">SIN CARPETA</h2>}
      {buscando && (
        <p className="rc-resultado">
          {lista.length ? `${lista.length} ${lista.length === 1 ? 'rutina' : 'rutinas'} con «${q.trim()}»` : ''}
        </p>
      )}

      <div className="rc-rutinas">
        {lista.map((r) => {
          const res = resumenRutina(r);
          const mus = musculosDe(r);
          const f = r.folderId ? porId.get(r.folderId) : undefined;
          const abierto = menuId === r.id;
          const n = assigned.get(r.id) ?? 0;
          return (
            <article key={r.id} className={`rc-card${abierto ? ' is-menu' : ''}`}>
              <div className="rc-card-cab">
                <div className="rc-card-tit">
                  {buscando && f && (
                    <span className="rc-card-carpeta" style={{ color: colorDe(f.color) }}>
                      <i style={{ background: colorDe(f.color) }} aria-hidden="true" />
                      {f.name}
                    </span>
                  )}
                  <h3>
                    <Link to={`/admin/rutinas/${r.id}`} className="rc-nombre">
                      {r.title}
                    </Link>
                    {r.plan ? (
                      <span className={`routine-estado${r.plan.estado === 'publicada' ? ' is-pub' : ''}`}>
                        {r.plan.estado === 'publicada' ? 'Publicada' : 'Borrador'}
                        {r.plan.version > 1 ? ` · v${r.plan.version}` : ''}
                      </span>
                    ) : (
                      r.draft && <span className="routine-estado">Borrador</span>
                    )}
                  </h3>
                </div>
                <div className="rc-mas" data-rc-menu>
                  <button
                    type="button"
                    className="rc-mas-btn"
                    title="Más opciones"
                    aria-label={`Más opciones de ${r.title}`}
                    aria-haspopup="menu"
                    aria-expanded={abierto}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuId(abierto ? null : r.id);
                    }}
                  >
                    <IconMore size={20} />
                  </button>
                  {abierto && (
                    <div className="rc-menu" role="menu" onClick={(e) => e.stopPropagation()}>
                      <button type="button" role="menuitem" onClick={() => navigate(`/admin/rutinas/${r.id}`)}>
                        <IconPencil size={19} sw={2.2} /> Editar
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuId(null);
                          setMoviendo(r);
                        }}
                      >
                        <IconCarpeta size={19} /> Mover a otra carpeta
                      </button>
                      <button type="button" role="menuitem" onClick={() => void duplicar(r)}>
                        <IconCopy size={19} sw={2.2} /> Duplicar
                      </button>
                      <button type="button" role="menuitem" className="is-peligro" onClick={() => void eliminar(r)}>
                        <IconTrash size={19} sw={2.2} /> Eliminar
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {mus.length > 0 && (
                <div className="rc-musculos">
                  {mus.map((m) => (
                    <span key={m}>{m}</span>
                  ))}
                </div>
              )}
              <div className="rc-nums">
                <span className="num">
                  {res.ejercicios}
                  <small> {res.ejercicios === 1 ? 'ejercicio' : 'ejercicios'}</small>
                </span>
                <span className="num">
                  {res.series}
                  <small> series</small>
                </span>
                {res.minutos !== null && (
                  <span className="num">
                    {res.minutos}
                    <small> min</small>
                  </span>
                )}
                {res.dias > 1 && (
                  <span className="num">
                    {res.dias}
                    <small> días</small>
                  </span>
                )}
              </div>
              <div className="rc-pie">
                <IconUsers size={15} sw={2.4} />
                <span>
                  {n} {n === 1 ? 'alumno la usa' : 'alumnos la usan'}
                </span>
              </div>
            </article>
          );
        })}
        {(cur || buscando) && !lista.length && !loading && (
          <div className="rc-vacia">
            <h2>{buscando ? 'No encontramos rutinas' : 'Esta carpeta está vacía'}</h2>
            <p>{buscando ? 'Probá con otro nombre o músculo.' : 'Creá una rutina acá o mové una desde otra carpeta.'}</p>
            {!buscando && (
              <button type="button" className="btn btn-y" onClick={nuevaRutina}>
                <IconPlus size={20} sw={2.6} />
                <span>Nueva rutina en {cur?.name}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {nuevaCarpeta && (
        <NuevaCarpeta
          folders={folders}
          onClose={() => setNuevaCarpeta(false)}
          onCrear={async (f) => {
            const err = await saveFolder(f);
            resultado(err, `Carpeta «${f.name}» creada`);
            if (!err) setNuevaCarpeta(false);
          }}
        />
      )}
      {moviendo && (
        <Modal title="Mover a otra carpeta" onClose={() => setMoviendo(null)}>
          <div className="rc-modal">
            <p className="rc-modal-sub">{moviendo.title}</p>
            <div className="rc-opciones">
              {[...folders, null].map((f) => {
                const aca = (moviendo.folderId && porId.has(moviendo.folderId) ? moviendo.folderId : null) === (f ? f.id : null);
                return (
                  <button
                    key={f ? f.id : 'sin'}
                    type="button"
                    className={`rc-opcion${aca ? ' is-aca' : ''}`}
                    disabled={aca}
                    style={f ? ({ '--c': colorDe(f.color), '--cs': suaveDe(f.color) } as React.CSSProperties) : undefined}
                    onClick={() => void mover(moviendo, f)}
                  >
                    <span className="rc-opcion-ico">
                      <IconCarpeta size={20} />
                    </span>
                    <span className="rc-opcion-nombre">{f ? f.name : 'Sin carpeta'}</span>
                    <span className="rc-opcion-nota">
                      {aca ? 'Está acá' : f ? `${rutinasDe(db.routines, folders, f.id).length} rutinas` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}

function NuevaCarpeta({ folders, onClose, onCrear }: { folders: Folder[]; onClose: () => void; onCrear: (f: Folder) => Promise<void> }) {
  const [nombre, setNombre] = useState('');
  const [color, setColor] = useState<FolderColor>(FOLDER_COLORS[folders.length % FOLDER_COLORS.length]);
  const [guardando, setGuardando] = useState(false);
  const limpio = nombre.trim();
  const repetido = nombreCarpetaRepetido(folders, limpio);
  const ok = limpio.length > 0 && !repetido && !guardando;
  const crear = async () => {
    if (!ok) return;
    setGuardando(true);
    await onCrear({ id: uid(), name: limpio, color });
    setGuardando(false);
  };
  return (
    <Modal title="Nueva carpeta" onClose={onClose}>
      <form
        className="rc-modal"
        onSubmit={(e) => {
          e.preventDefault();
          void crear();
        }}
      >
        <label className="rc-campo">
          <span>Nombre</span>
          <input
            value={nombre}
            maxLength={MAX_FOLDER_NAME}
            placeholder="Ej: Pierna, Principiantes, Turno mañana"
            onChange={(e) => setNombre(e.target.value)}
            aria-invalid={repetido}
          />
          {repetido && <small className="rc-error">Ya hay una carpeta con ese nombre.</small>}
        </label>
        <div className="rc-campo" role="group" aria-label="Color">
          <span>Color</span>
          <div className="rc-colores">
            {FOLDER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                title={FOLDER_COLOR_NAME[c]}
                aria-label={FOLDER_COLOR_NAME[c]}
                aria-pressed={color === c}
                className={color === c ? 'is-on' : ''}
                style={{ '--c': colorDe(c), '--cs': suaveDe(c) } as React.CSSProperties}
                onClick={() => setColor(c)}
              >
                <i />
              </button>
            ))}
          </div>
        </div>
        <div className="rc-modal-pie">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-y" disabled={!ok}>
            Crear carpeta
          </button>
        </div>
      </form>
    </Modal>
  );
}
