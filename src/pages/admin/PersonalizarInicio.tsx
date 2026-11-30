import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconChevronDown,
  IconGrip,
  IconLayout,
  IconMore,
  IconPlus,
  IconRefresh,
  IconResize,
  IconSearch,
  IconTrash,
  IconX,
} from '../../components/Icons';
import { useStore } from '../../data/store';
import { useDatosInicio } from '../../hooks/useDatosInicio';
import { useDisenoInicio } from '../../hooks/useDisenoInicio';
import { useMontosOcultos } from '../../hooks/useMontosOcultos';
import {
  ATAJOS,
  CATALOGO,
  CATEGORIAS,
  COLUMNAS,
  DISENO_POR_DEFECTO,
  MAX_WIDGETS,
  PERIODOS,
  TAMANOS,
  TIPOS,
  agregar,
  cambiar,
  cambiarTamano,
  colocar,
  copiar,
  dimDe,
  enOrden,
  iguales,
  moverCelda,
  nuevoWidget,
  quitar,
  tamanoVisual,
  type Atajo,
  type Categoria,
  type TipoWidget,
  type Widget,
} from '../../lib/widgets';
import { MOVIMIENTOS_MUESTRA } from '../../lib/widgetDatos';
import { useAdmin } from './AdminContext';
import { ATAJO_INFO, Miniatura, WidgetCuerpo, type Acciones } from './widgets/Widgets';
import './widgets/widgets.css';

/** Medidas de la grilla: filas de 160 px y 20 px entre tarjetas (igual que en el Inicio). */
const FILA = 160;
const HUECO = 20;
const PASO_FILA = FILA + HUECO;
const ID_NUEVO = '__nuevo';

/** Lo que se está arrastrando con el agarre ⋮⋮: sigue al puntero mientras la tarjeta se ubica en su casillero. */
type Movida = { id: string; x: number; y: number; dx: number; dy: number; ancho: number; alto: number };

/** Acciones de mentira: en el editor los botones de atajos solo se ven (no hacen nada). */
const ACCIONES_VISTA = Object.fromEntries(ATAJOS.map((k) => [k, { ...ATAJO_INFO[k], run: () => {} }])) as Acciones;

/**
 * Configuración → Personalizar inicio. Cada administrador arma su propio Inicio: elige widgets de la galería,
 * los arrastra, los estira desde la esquina y elige su período, tamaño y botones. Nada cambia hasta «Guardar cambios».
 */
export default function PersonalizarInicio() {
  const { toast } = useAdmin();
  const { diseno, cargando, guardar } = useDisenoInicio();
  const [ocultos] = useMontosOcultos();
  const { datos } = useDatosInicio(ocultos);
  const { loading: cargandoDatos } = useStore();

  const [borrador, setBorrador] = useState<Widget[]>([]);
  const [guardado, setGuardado] = useState<Widget[]>([]);
  const [listo, setListo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [previa, setPrevia] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  /** Tarjeta que se está estirando. */
  const [rz, setRz] = useState<string | null>(null);
  /** Tarjeta que se está moviendo con el agarre. */
  const [mov, setMov] = useState<Movida | null>(null);
  /** Widget de la galería que se está arrastrando, y cómo quedaría el panel si se soltara ahora. */
  const [deGaleria, setDeGaleria] = useState<TipoWidget | null>(null);
  const [vistaGaleria, setVistaGaleria] = useState<Widget[] | null>(null);
  const [cat, setCat] = useState<Categoria | 'Todos'>('Todos');
  const [q, setQ] = useState('');
  const grilla = useRef<HTMLDivElement>(null);

  // El borrador arranca con lo guardado, una sola vez cuando termina de cargar.
  useEffect(() => {
    if (cargando || listo) return;
    setBorrador(copiar(diseno));
    setGuardado(copiar(diseno));
    setListo(true);
  }, [cargando, listo, diseno]);

  const sinGuardar = listo && !iguales(borrador, guardado);

  // Avisa antes de cerrar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (!sinGuardar) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [sinGuardar]);

  // Si se sale de la pantalla en medio de un arrastre, se sueltan los eventos.
  const limpiarSesion = useRef<(() => void) | null>(null);
  useEffect(() => () => limpiarSesion.current?.(), []);

  const edicion = !previa;
  const cambiarW = (id: string, patch: Partial<Pick<Widget, 'period' | 'btns'>>) => setBorrador((l) => cambiar(l, id, patch));
  const agregados = useMemo(() => new Set(borrador.map((w) => w.type)), [borrador]);
  /** Con el tope de widgets alcanzado no se puede agregar ninguno más (ni con + ni arrastrando). */
  const lleno = borrador.length >= MAX_WIDGETS;
  /** Los movimientos del editor son siempre de muestra: no dependen de que la Caja real haya cargado. */
  const datosVista = (tipo: TipoWidget, periodo: Parameters<typeof datos>[1]) => {
    const d = datos(tipo, periodo);
    return tipo === 'movimientos' ? { ...d, movs: MOVIMIENTOS_MUESTRA } : d;
  };

  const galeria = useMemo(() => {
    const t = q.trim().toLowerCase();
    return TIPOS.filter(
      (k) => (cat === 'Todos' || CATALOGO[k].cat === cat) && (!t || `${CATALOGO[k].nombre} ${CATALOGO[k].desc}`.toLowerCase().includes(t)),
    );
  }, [cat, q]);

  /** Lo que se dibuja: el panel, o cómo quedaría si se soltara el widget de la galería que se está arrastrando. */
  const lista = vistaGaleria ?? borrador;
  const filas = lista.reduce((m, w) => Math.max(m, w.y + w.h), 0);
  // En edición siempre sobra una fila vacía abajo, para poder soltar ahí.
  const filasGrilla = edicion ? filas + 1 : filas;

  /** El casillero (columna y fila) que corresponde a un punto de la pantalla, contado desde la esquina de la grilla. */
  const celdaEn = (px: number, py: number) => {
    const r = grilla.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    const pasoX = (r.width + HUECO) / COLUMNAS;
    return { x: Math.round((px - r.left) / pasoX), y: Math.round((py - r.top) / PASO_FILA) };
  };
  const pasoColumna = () => ((grilla.current?.getBoundingClientRect().width ?? 1200) + HUECO) / COLUMNAS;

  /** Arranca una acción con el puntero (mover o estirar): sigue al puntero hasta soltar; Esc la cancela. */
  const sesionPuntero = (alMover: (ev: globalThis.PointerEvent) => void, alTerminar: () => void, alCancelar: () => void) => {
    const mover = (ev: globalThis.PointerEvent) => {
      alMover(ev);
      // Cerca de los bordes de la ventana, la página acompaña.
      if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 24);
      else if (ev.clientY < 70) window.scrollBy(0, -24);
    };
    const fin = () => {
      quitarEventos();
      alTerminar();
    };
    const esc = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      quitarEventos();
      alCancelar();
    };
    function quitarEventos() {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', fin);
      window.removeEventListener('pointercancel', fin);
      window.removeEventListener('keydown', esc);
      limpiarSesion.current = null;
    }
    limpiarSesion.current = quitarEventos;
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', fin);
    window.addEventListener('pointercancel', fin);
    window.addEventListener('keydown', esc);
  };

  // ——— Mover con el agarre ⋮⋮: la tarjeta se ubica en el casillero más cercano y las demás se acomodan ———
  const empezarMover = (e: PointerEvent, w: Widget) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const card = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-wid]');
    if (!card) return;
    const caja = card.getBoundingClientRect();
    const dx = e.clientX - caja.left;
    const dy = e.clientY - caja.top;
    const inicio = copiar(borrador);
    setMenu(null);
    setHover(null);
    setMov({ id: w.id, x: e.clientX, y: e.clientY, dx, dy, ancho: caja.width, alto: caja.height });
    sesionPuntero(
      (ev) => {
        setMov((m) => m && { ...m, x: ev.clientX, y: ev.clientY });
        const c = celdaEn(ev.clientX - dx, ev.clientY - dy);
        setBorrador(colocar(inicio, w.id, { x: c.x, y: c.y, w: w.w, h: w.h }));
      },
      () => setMov(null),
      () => (setBorrador(inicio), setMov(null)),
    );
  };

  // ——— Estirar desde la esquina: ancho y alto libres, y las demás se acomodan ———
  const empezarEstirar = (e: PointerEvent, w: Widget) => {
    e.preventDefault();
    e.stopPropagation();
    const inicio = copiar(borrador);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const pasoX = pasoColumna();
    setRz(w.id);
    setMenu(null);
    sesionPuntero(
      (ev) => {
        const nuevoW = w.w + Math.round((ev.clientX - x0) / pasoX);
        const nuevoH = w.h + Math.round((ev.clientY - y0) / PASO_FILA);
        setBorrador(cambiarTamano(inicio, w.id, { w: nuevoW, h: nuevoH }));
      },
      () => setRz(null),
      () => (setBorrador(inicio), setRz(null)),
    );
  };

  // ——— Arrastrar desde la galería: se ve cómo quedaría el panel antes de soltar ———
  const alEmpezarGaleria = (e: DragEvent, tipo: TipoWidget) => {
    if (agregados.has(tipo) || lleno) return e.preventDefault();
    e.dataTransfer.effectAllowed = 'copy';
    try {
      e.dataTransfer.setData('text/plain', tipo);
    } catch {
      /* algunos navegadores no dejan */
    }
    setDeGaleria(tipo);
    setVistaGaleria(null);
    setMenu(null);
  };
  const terminarGaleria = () => {
    setDeGaleria(null);
    setVistaGaleria(null);
  };
  const lugarDeGaleria = (e: DragEvent, tipo: TipoWidget) => {
    const n = nuevoWidget(tipo, ID_NUEVO);
    const c = celdaEn(e.clientX - (n.w * pasoColumna()) / 2 + pasoColumna() / 2, e.clientY - FILA / 2);
    return { n, c };
  };
  const sobreGrilla = (e: DragEvent) => {
    if (!deGaleria || lleno) return;
    e.preventDefault();
    const { n, c } = lugarDeGaleria(e, deGaleria);
    setVistaGaleria(agregar(borrador, n, c));
  };
  const soltarEnGrilla = (e: DragEvent) => {
    e.preventDefault();
    if (!deGaleria || lleno) return terminarGaleria();
    const { c } = lugarDeGaleria(e, deGaleria);
    setBorrador((l) => (l.length >= MAX_WIDGETS ? l : agregar(l, nuevoWidget(deGaleria), c)));
    terminarGaleria();
  };

  // ——— Guardar, descartar, restablecer ———
  const alGuardar = async () => {
    if (guardando) return;
    setGuardando(true);
    const donde = await guardar(borrador);
    setGuardando(false);
    setGuardado(copiar(borrador));
    setMenu(null);
    toast(
      donde === 'base'
        ? 'Guardado · tu inicio ya se ve así'
        : 'Guardado solo en este navegador: falta actualizar la base de datos (schema.sql)',
      donde !== 'base',
    );
  };

  if (!listo) return <main className="pi">Cargando…</main>;

  return (
    <main className="pi" onClick={() => menu && setMenu(null)}>
      <header className="pi-head">
        <div className="pi-titulo">
          <nav className="pi-migas" aria-label="Dónde estás">
            <Link to="/admin/configuracion">Configuración</Link>
            <IconChevronRight size={14} sw={2.4} />
            <span>Personalizar inicio</span>
          </nav>
          <div className="pi-h1">
            <h1>Personalizar inicio</h1>
            {sinGuardar && (
              <span className="pi-singuardar" role="status">
                <i /> Cambios sin guardar
              </span>
            )}
          </div>
          <span className="pi-sub">Tu inicio es solo tuyo: cada administrador arma el suyo.</span>
        </div>
        <button
          type="button"
          className="pi-btn"
          aria-pressed={previa}
          onClick={() => (setPrevia((p) => !p), setMenu(null), setHover(null))}
        >
          <span className="pi-switch" aria-hidden="true">
            <i />
          </span>
          Vista previa
        </button>
        <button
          type="button"
          className="pi-btn is-ghost"
          onClick={() => {
            setBorrador(copiar(DISENO_POR_DEFECTO));
            setMenu(null);
          }}
        >
          <IconRefresh size={18} sw={2.4} />
          Restablecer diseño por defecto
        </button>
        <button
          type="button"
          className="pi-btn"
          disabled={!sinGuardar}
          onClick={() => {
            setBorrador(copiar(guardado));
            setMenu(null);
          }}
        >
          Descartar
        </button>
        <button type="button" className="pi-btn is-y" disabled={!sinGuardar || guardando} onClick={alGuardar}>
          <IconCheck size={18} sw={3} />
          {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </header>

      <div className="pi-cuerpo">
        {edicion && (
          <aside className="pi-gal" aria-label="Galería de widgets">
            <div className="pi-gal-in">
              <div className="pi-gal-tit">
                <b>Galería de widgets</b>
                <span>{galeria.length}</span>
              </div>
              <label className="pi-buscar">
                <IconSearch size={18} sw={2.4} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar widget" aria-label="Buscar widget" />
              </label>
              <div className="pi-cats" role="tablist" aria-label="Categorías">
                {(['Todos', ...CATEGORIAS] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="tab"
                    aria-selected={c === cat}
                    className={`pi-cat${c === cat ? ' is-on' : ''}`}
                    onClick={() => setCat(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              {lleno && (
                <p className="pi-tope" role="status">
                  Llegaste al máximo de {MAX_WIDGETS} widgets
                </p>
              )}
              <div className="pi-gal-lista">
                {galeria.map((k) => {
                  const c = CATALOGO[k];
                  const agregado = agregados.has(k);
                  const levantado = deGaleria === k;
                  return (
                    <div
                      key={k}
                      className={`pi-gal-item${agregado ? ' is-agregado' : ''}${levantado ? ' is-levantado' : ''}`}
                      draggable={!agregado && !lleno}
                      onDragStart={(e) => alEmpezarGaleria(e, k)}
                      onDragEnd={terminarGaleria}
                    >
                      <Miniatura tipo={k} />
                      <div className="pi-gal-txt">
                        <div className="pi-gal-nombre">
                          <b>{c.nombre}</b>
                          {agregado ? (
                            <span className="pi-agregado">
                              <IconCheck size={12} sw={3} /> Agregado
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="pi-mas"
                              title={lleno ? `Llegaste al máximo de ${MAX_WIDGETS} widgets` : 'Agregar al panel'}
                              aria-label={`Agregar ${c.nombre} al panel`}
                              aria-disabled={lleno || undefined}
                              onClick={() => lleno || setBorrador((l) => (l.length >= MAX_WIDGETS ? l : agregar(l, nuevoWidget(k))))}
                            >
                              <IconPlus size={16} sw={2.6} />
                            </button>
                          )}
                        </div>
                        <span className="pi-gal-desc">{c.desc}</span>
                        <div className="pi-tams">
                          {c.tamanos.map((z) => (
                            <span key={z}>{dimDe(TAMANOS[z].w, TAMANOS[z].h)}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!galeria.length && <div className="pi-gal-vacia">Ningún widget coincide con la búsqueda.</div>}
              </div>
            </div>
          </aside>
        )}

        <div className="pi-main">
          <div className="pi-main-tit">
            <b>Mi panel</b>
            <span className="pi-cuenta">
              {borrador.length} {borrador.length === 1 ? 'widget' : 'widgets'}
              {edicion ? ' · grilla de 12 columnas' : ' · así lo vas a ver en Inicio'}
            </span>
            {edicion && (
              <div className="pi-ayuda">
                <span>
                  <IconGrip size={14} sw={2.2} /> mover
                </span>
                <span>
                  <IconResize size={14} sw={2.2} /> tamaño
                </span>
                <span>Ancho y alto libres · Esc cancela</span>
              </div>
            )}
          </div>
          <div className={`pi-panel${previa ? ' is-previa' : ''}`}>
            <div
              ref={grilla}
              className={`wg-grid pi-grid${borrador.length === 0 && !vistaGaleria ? ' is-vacia' : ''}`}
              style={{ gridTemplateRows: `repeat(${Math.max(filasGrilla, 1)}, ${FILA}px)` }}
              onDragOver={sobreGrilla}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setVistaGaleria(null);
              }}
              onDrop={soltarEnGrilla}
            >
              {edicion && (
                <div className="pi-guias" aria-hidden="true" style={{ gridTemplateRows: `repeat(${Math.max(filasGrilla, 1)}, ${FILA}px)` }}>
                  {Array.from({ length: COLUMNAS * Math.max(filasGrilla, 1) }, (_, i) => (
                    <i key={i} />
                  ))}
                </div>
              )}

              {enOrden(lista).map((w) => {
                const lugar = {
                  gridColumn: `${w.x + 1} / span ${w.w}`,
                  gridRow: `${w.y + 1} / span ${w.h}`,
                };
                if (w.id === ID_NUEVO) {
                  return (
                    <div key={w.id} className="pi-marcador" style={lugar}>
                      <IconPlus size={18} sw={2.6} />
                      <span>Soltá acá · {dimDe(w.w, w.h)}</span>
                    </div>
                  );
                }
                const info = CATALOGO[w.type];
                const moviendo = mov?.id === w.id;
                const conHover = edicion && (hover === w.id || rz === w.id) && !mov;
                const abierto = edicion && menu === w.id;
                return (
                  <div
                    key={w.id}
                    data-wid={w.id}
                    className={`wg wg-${tamanoVisual(w.w, w.h)}${edicion ? ' is-edit' : ''}${conHover ? ' is-hover' : ''}${abierto ? ' is-menu' : ''}${moviendo ? ' is-destino' : ''}`}
                    style={lugar}
                    onMouseEnter={() => !rz && !mov && setHover(w.id)}
                    onMouseLeave={() => !rz && !mov && setHover((h) => (h === w.id ? null : h))}
                  >
                    {edicion && (
                      <div className="pi-ctrl">
                        <span className="pi-grip" title="Mover (mantené apretado y arrastrá)" onPointerDown={(e) => empezarMover(e, w)}>
                          <IconGrip size={16} sw={2.2} />
                        </span>
                        <span className="pi-ctrl-espacio" />
                        <button
                          type="button"
                          className={abierto ? 'is-on' : ''}
                          title="Opciones"
                          aria-label={`Opciones de ${info.nombre}`}
                          aria-expanded={abierto}
                          onClick={(e) => (e.stopPropagation(), setMenu(abierto ? null : w.id))}
                        >
                          <IconMore size={18} sw={2.4} />
                        </button>
                        <button
                          type="button"
                          className="pi-quitar"
                          title="Quitar"
                          aria-label={`Quitar ${info.nombre}`}
                          onClick={(e) => (e.stopPropagation(), setBorrador((l) => quitar(l, w.id)), setMenu(null))}
                        >
                          <IconX size={16} sw={2.4} />
                        </button>
                      </div>
                    )}

                    <div className="wg-cuerpo">
                      <WidgetCuerpo
                        widget={w}
                        datos={datosVista(w.type, w.period ?? 'hoy')}
                        acciones={ACCIONES_VISTA}
                        interactivo={false}
                        cargando={cargandoDatos}
                      />
                    </div>

                    {(conHover || rz === w.id) && (
                      <>
                        <div className="pi-tam-badge">
                          {dimDe(w.w, w.h)} · {w.w} col × {w.h} {w.h === 1 ? 'fila' : 'filas'}
                        </div>
                        <div
                          className="pi-resize"
                          title="Arrastrá para cambiar el ancho y el alto"
                          onPointerDown={(e) => empezarEstirar(e, w)}
                        >
                          <IconResize size={16} sw={2.6} />
                        </div>
                      </>
                    )}

                    {abierto && (
                      <div
                        className="pi-menu"
                        role="dialog"
                        aria-label={`Opciones de ${info.nombre}`}
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        <b>{info.nombre}</b>
                        {info.periodos && (
                          <div className="pi-menu-sec">
                            <small>Período</small>
                            <div className="pi-periodos">
                              {PERIODOS.map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  className={w.period === p.id ? 'is-on' : ''}
                                  onClick={() => cambiarW(w.id, { period: p.id })}
                                >
                                  {p.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="pi-menu-sec">
                          <small>Tamaño · {dimDe(w.w, w.h)} (también arrastrando la esquina)</small>
                          <div className="pi-tamanos">
                            {info.tamanos.map((k) => {
                              const t = TAMANOS[k];
                              return (
                                <button
                                  key={k}
                                  type="button"
                                  className={t.w === w.w && t.h === w.h ? 'is-on' : ''}
                                  onClick={() => setBorrador((l) => cambiarTamano(l, w.id, { w: t.w, h: t.h }))}
                                >
                                  <b>{dimDe(t.w, t.h)}</b>
                                  <span>{t.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        {w.type === 'atajos' && (
                          <div className="pi-menu-sec">
                            <small>Botones</small>
                            <div className="pi-botones">
                              {ATAJOS.map((k: Atajo) => {
                                const on = (w.btns ?? []).includes(k);
                                return (
                                  <button
                                    key={k}
                                    type="button"
                                    className={on ? 'is-on' : ''}
                                    aria-pressed={on}
                                    onClick={() =>
                                      cambiarW(w.id, { btns: on ? (w.btns ?? []).filter((b) => b !== k) : [...(w.btns ?? []), k] })
                                    }
                                  >
                                    <span className="pi-check">{on && <IconCheck size={13} sw={3.4} />}</span>
                                    {ATAJO_INFO[k].label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="pi-menu-sec">
                          <small>Mover un casillero</small>
                          <div className="pi-flechas">
                            <button
                              type="button"
                              aria-label="Mover a la izquierda"
                              disabled={w.x === 0}
                              onClick={() => setBorrador((l) => moverCelda(l, w.id, -1, 0))}
                            >
                              <IconChevronLeft size={16} sw={2.6} />
                            </button>
                            <button
                              type="button"
                              aria-label="Mover hacia arriba"
                              disabled={w.y === 0}
                              onClick={() => setBorrador((l) => moverCelda(l, w.id, 0, -1))}
                            >
                              <IconChevronUp size={16} sw={2.6} />
                            </button>
                            <button
                              type="button"
                              aria-label="Mover hacia abajo"
                              onClick={() => setBorrador((l) => moverCelda(l, w.id, 0, 1))}
                            >
                              <IconChevronDown size={16} sw={2.6} />
                            </button>
                            <button
                              type="button"
                              aria-label="Mover a la derecha"
                              disabled={w.x + w.w >= COLUMNAS}
                              onClick={() => setBorrador((l) => moverCelda(l, w.id, 1, 0))}
                            >
                              <IconChevronRight size={16} sw={2.6} />
                            </button>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="pi-menu-quitar"
                          onClick={() => (setBorrador((l) => quitar(l, w.id)), setMenu(null))}
                        >
                          <IconTrash size={16} sw={2.4} /> Quitar del panel
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {borrador.length === 0 && !vistaGaleria && (
                <div className="pi-vacio">
                  <div className="pi-vacio-ico">
                    <IconLayout size={44} sw={1.8} />
                  </div>
                  <b>Arrastrá widgets acá para armar tu panel</b>
                  <span>O tocá + en la galería para sumarlos.</span>
                  <button type="button" onClick={() => setBorrador(copiar(DISENO_POR_DEFECTO))}>
                    Usar el diseño por defecto
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {mov && (
        <div
          className="pi-flotante"
          style={{ left: mov.x - mov.dx, top: mov.y - mov.dy, width: mov.ancho, height: mov.alto }}
          aria-hidden="true"
        >
          {(() => {
            const w = borrador.find((x) => x.id === mov.id);
            return w ? CATALOGO[w.type].nombre : '';
          })()}
        </div>
      )}
    </main>
  );
}
