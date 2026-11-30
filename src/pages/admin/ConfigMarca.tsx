import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { IconCheck } from '../../components/Icons';
import { Modal } from '../../components/ui';
import {
  MSG_POR_VENCER_DEFECTO,
  MSG_VENCIDA_DEFECTO,
  PAISES,
  PAISES_WA,
  aplicarPlantilla,
  numeroWhatsApp,
  paisDeZona,
  type PaisWa,
} from '../../lib/caja';
import { AMARILLO, derivarAcento, type TemaAcento } from '../../lib/acento';
import { fijarMarcaLocal, leerMarca, marcaActual, refrescarMarca, useMarca, type Marca } from '../../lib/marca';
import { errMsg, supabase } from '../../lib/supabase';
import { TEMAS, temaDe } from '../../lib/temas';
import { useZonaGimnasio } from '../../lib/zonaGimnasio';
import { useAdmin } from './AdminContext';
import './marca.css';

const VARIABLES = ['nombre', 'plan', 'vence', 'gimnasio'] as const;
const EJEMPLO = { nombre: 'Lucía', plan: 'Mensual', vence: '21/11' };
const OSCURO = { '--bg': '#0a0a0a', '--s1': '#141414', '--s2': '#1d1d1d', '--tx': '#f4f4f4', '--tx2': '#8c8c8c' };
const CLARO = { '--bg': '#f6f6f3', '--s1': '#ffffff', '--s2': '#efeeea', '--tx': '#111111', '--tx2': '#6b6b67' };

type Draft = {
  nombre: string;
  nombreCorto: string;
  acento: string;
  pais: PaisWa;
  numero: string;
  direccion: string;
  vencida: string;
  porVencer: string;
};

/** Separa el WhatsApp guardado (código de país + número) en país y número nacional para mostrarlo. */
function partirWhatsApp(wa: string | null, paisPorDefecto: PaisWa): { pais: PaisWa; numero: string } {
  if (!wa) return { pais: paisPorDefecto, numero: '' };
  const pais = [...PAISES_WA]
    .sort((a, b) => PAISES[b].codigo.length - PAISES[a].codigo.length)
    .find((p) => wa.startsWith(PAISES[p].codigo));
  if (!pais) return { pais: paisPorDefecto, numero: wa };
  const resto = wa.slice(PAISES[pais].codigo.length);
  return { pais, numero: pais === 'AR' && resto.length === 11 && resto.startsWith('9') ? resto.slice(1) : resto };
}

function aDraft(m: Marca, paisZona: PaisWa): Draft {
  const wa = partirWhatsApp(m.whatsapp, paisZona);
  return {
    nombre: m.nombre,
    nombreCorto: m.nombreCorto === m.nombre.slice(0, 12) ? '' : m.nombreCorto,
    acento: m.acento ?? '',
    pais: wa.pais,
    numero: wa.numero,
    direccion: m.direccion ?? '',
    vencida: m.mensajes?.vencida ?? MSG_VENCIDA_DEFECTO,
    porVencer: m.mensajes?.porVencer ?? MSG_POR_VENCER_DEFECTO,
  };
}

/** Mensaje inválido: demasiado largo o con una variable que no existe. null si está bien. */
function errorDeMensaje(t: string): string | null {
  if (t.trim() === '') return 'Escribí el mensaje o volvé al texto por defecto.';
  if (t.length > 400) return 'Tiene como máximo 400 caracteres.';
  if (/[{}]/.test(t.replace(/\{(nombre|plan|vence|gimnasio)\}/g, ''))) return 'Solo se pueden usar {nombre}, {plan}, {vence} y {gimnasio}.';
  return null;
}

/** Variables de color de un tema para la vista previa: se aplican solo dentro del contenedor. */
function varsTema(t: TemaAcento, base: Record<string, string>): CSSProperties {
  return { ...base, '--y': t.y, '--yOn': t.yOn, '--yTx': t.yTx, '--yLinea': t.yLinea, '--ySoft': t.ySoft } as CSSProperties;
}

function Miniaturas({ d, derivado }: { d: Draft; derivado: NonNullable<ReturnType<typeof derivarAcento>> }) {
  const nombre = d.nombre.trim() || 'Tu gimnasio';
  const elegido = temaDe(d.acento || null);
  return (
    <div className="mp-par" role="group" aria-label="Vista previa en tema oscuro y claro">
      {(
        [
          ['Oscuro', derivado.oscuro, OSCURO, elegido.logoOscuro],
          ['Claro', derivado.claro, CLARO, elegido.logoClaro],
        ] as const
      ).map(([titulo, tema, base, logo]) => (
        <div key={titulo} className="mp" style={varsTema(elegido.textoBlanco ? { ...tema, yOn: '#ffffff' } : tema, base)}>
          <span className="mp-tit">{titulo}</span>
          <div className="mp-login">
            {/* Igual que en la app: con nombre propio va el nombre; si no, el logo del tema. */}
            {nombre === 'GymAccess' ? <img src={logo} alt={nombre} style={{ height: 28 }} /> : <span className="mp-nombre">{nombre}</span>}
            <span className="mp-campo">DNI</span>
            <span className="mp-boton">Ingresar</span>
          </div>
          <div className="mp-puerta">
            <span className="mp-punto" aria-hidden="true">
              <IconCheck size={18} sw={3} />
            </span>
            <span className="mp-nombre mp-nombre--chico">{nombre}</span>
            <span className="mp-link">Al día</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ConfigMarca() {
  const { toast } = useAdmin();
  const marca = useMarca();
  const zona = useZonaGimnasio();
  const paisZona = paisDeZona(zona);
  // Los mensajes solo llegan con la sesión del personal: hasta que lleguen, la pantalla está cargando.
  const cargada = marca.mensajes !== null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;
  // El draft con el que se armó la pantalla (o la última vez que se trajo la marca): dice qué campos tocó la persona.
  const baseRef = useRef<Draft | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflicto, setConflicto] = useState(false);
  const [restaurar, setRestaurar] = useState(false);
  const refVencida = useRef<HTMLTextAreaElement>(null);
  const refPorVencer = useRef<HTMLTextAreaElement>(null);

  const [intentado, setIntentado] = useState(false);
  const pedirMarca = () => {
    setIntentado(false);
    void refrescarMarca().then(() => setIntentado(true));
  };

  useEffect(() => {
    pedirMarca();
  }, []);

  // La pantalla arranca con la marca guardada una sola vez; después solo se vuelve a armar al guardar, restaurar o traer cambios.
  useEffect(() => {
    if (cargada && draft === null) {
      const inicial = aDraft(marca, paisZona);
      baseRef.current = inicial;
      setDraft(inicial);
      setVersion(marca.version);
    }
  }, [cargada, draft, marca, paisZona]);

  const cambioReal = draft !== null && JSON.stringify(draft) !== JSON.stringify(aDraft(marca, paisZona));

  // Avisa antes de cerrar o recargar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (!cambioReal) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [cambioReal]);

  const derivado = derivarAcento(draft?.acento || AMARILLO) ?? derivarAcento(AMARILLO)!;

  if (!draft && intentado && !cargada) {
    return (
      <section className="card cfg-card" role="alert">
        <p>No pudimos cargar la marca del gimnasio. Revisá tu conexión e intentá de nuevo.</p>
        <button type="button" className="btn btn-y" onClick={pedirMarca}>
          Reintentar
        </button>
      </section>
    );
  }

  if (!draft) {
    return (
      <section className="card cfg-card" aria-busy="true" aria-label="Cargando la marca">
        <span className="esq" style={{ width: '60%', height: 20 }} />
        <span className="esq" style={{ width: '100%', height: 52 }} />
        <span className="esq" style={{ width: '100%', height: 52 }} />
        <span className="esq" style={{ width: '100%', height: 160 }} />
      </section>
    );
  }

  const cambiar = (c: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...c } : d));
  const errVencida = errorDeMensaje(draft.vencida);
  const errPorVencer = errorDeMensaje(draft.porVencer);
  const waOk = draft.numero.trim() === '' || numeroWhatsApp(draft.numero, draft.pais) !== null;
  const valido = waOk && !errVencida && !errPorVencer;

  const insertar = (ref: RefObject<HTMLTextAreaElement | null>, campo: 'vencida' | 'porVencer', variable: string) => {
    const el = ref.current;
    const texto = draft[campo];
    const ini = el?.selectionStart ?? texto.length;
    const fin = el?.selectionEnd ?? texto.length;
    cambiar({ [campo]: `${texto.slice(0, ini)}{${variable}}${texto.slice(fin)}` });
    requestAnimationFrame(() => {
      el?.focus();
      const pos = ini + variable.length + 2;
      el?.setSelectionRange(pos, pos);
    });
  };

  const enviar = async (p: Record<string, string>) => {
    const { data, error: e } = await supabase.rpc('fijar_marca', { p, p_version: version });
    if (e) {
      if (/cambió en otra pantalla/.test(e.message ?? '')) setConflicto(true);
      else setError(errMsg(e));
      return false;
    }
    const nueva = leerMarca(data);
    if (nueva) {
      // Sin esto una consulta lanzada antes pisaría la marca recién guardada.
      fijarMarcaLocal(nueva);
      const armado = aDraft(nueva, paisZona);
      baseRef.current = armado;
      setDraft(armado);
      setVersion(nueva.version);
    }
    return true;
  };

  const guardar = async () => {
    if (guardando || !valido) return;
    setGuardando(true);
    setError(null);
    setConflicto(false);
    try {
      const wa = draft.numero.trim() === '' ? '' : (numeroWhatsApp(draft.numero, draft.pais) ?? '');
      const ok = await enviar({
        nombre: draft.nombre.trim(),
        nombre_corto: draft.nombreCorto.trim(),
        acento: draft.acento.toLowerCase(),
        // Los logos salen del tema de color: no se guardan logos propios.
        logo_claro: '',
        logo_oscuro: '',
        whatsapp: wa,
        direccion: draft.direccion.trim(),
        msg_vencida: draft.vencida.trim() === MSG_VENCIDA_DEFECTO ? '' : draft.vencida.trim(),
        msg_por_vencer: draft.porVencer.trim() === MSG_POR_VENCER_DEFECTO ? '' : draft.porVencer.trim(),
      });
      if (ok) toast('Marca guardada');
    } finally {
      setGuardando(false);
    }
  };

  const restaurarGymAccess = async () => {
    setRestaurar(false);
    setGuardando(true);
    setError(null);
    try {
      if (await enviar({ nombre: 'GymAccess' })) toast('Marca restaurada a GymAccess');
    } finally {
      setGuardando(false);
    }
  };

  /** Arma el draft desde la marca nueva y reaplica solo lo que la persona tocó respecto del draft base. */
  const traerCambios = async () => {
    await refrescarMarca();
    const nueva = marcaActual();
    const base = baseRef.current;
    // refrescarMarca no avisa si falla: si la versión sigue siendo la nuestra, no se trajo nada.
    if (!base || nueva.version === version) {
      setError('No pudimos traer los cambios de la otra pantalla. Revisá tu conexión e intentá de nuevo.');
      return;
    }
    const nuevoBase = aDraft(nueva, paisZona);
    const mezcla: Draft = { ...nuevoBase };
    const campos = ['acento', 'pais', 'numero', 'direccion', 'vencida', 'porVencer'] as const;
    for (const k of campos) if (draft[k] !== base[k]) Object.assign(mezcla, { [k]: draft[k] });
    baseRef.current = nuevoBase;
    setDraft(mezcla);
    setVersion(nueva.version);
    setConflicto(false);
    setError(null);
    toast('Se trajeron los cambios de la otra pantalla. Revisá lo que escribiste y guardá de nuevo.');
  };
  const ejemplo = (t: string) => aplicarPlantilla(t, { ...EJEMPLO, gimnasio: draft.nombre.trim() || 'Tu gimnasio' });

  return (
    <div className="mc">
      <section className="card cfg-card" aria-label="Color">
        <div className="field">
          <span id="mc-tema-lbl">Color de la app</span>
          <div className="mc-temas" role="radiogroup" aria-labelledby="mc-tema-lbl">
            {TEMAS.map((t) => {
              const elegido = (t.acento ?? '') === draft.acento;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={elegido}
                  className={`mc-tema${elegido ? ' is-on' : ''}`}
                  onClick={() => cambiar({ acento: t.acento ?? '' })}
                >
                  <img src={t.simbolo} alt="" draggable={false} />
                  <span>{t.nombre}</span>
                  {elegido && <IconCheck size={16} sw={3} />}
                </button>
              );
            })}
          </div>
        </div>
        <p className="row-sub">Cambia los colores y el logo en toda la app. La app ajusta los tonos para que los textos se lean bien.</p>
      </section>

      <section className="card cfg-card" aria-label="Contacto">
        <div className="field">
          <span id="mc-wa-lbl">WhatsApp del gimnasio (opcional)</span>
          <div className="mc-wa">
            <select
              className="input mc-pais"
              aria-label="País del WhatsApp"
              value={draft.pais}
              onChange={(e) => cambiar({ pais: e.target.value as PaisWa })}
            >
              {PAISES_WA.map((p) => (
                <option key={p} value={p}>
                  {PAISES[p].nombre} (+{PAISES[p].codigo})
                </option>
              ))}
            </select>
            <input
              className="input"
              type="tel"
              inputMode="tel"
              aria-labelledby="mc-wa-lbl"
              placeholder="Número, con el código de área"
              value={draft.numero}
              onChange={(e) => cambiar({ numero: e.target.value })}
              aria-invalid={!waOk}
            />
          </div>
          {!waOk && (
            <p className="mc-error" role="alert">
              El número no parece válido: poné el código de área y el número completo.
            </p>
          )}
          <span className="mc-ayuda">El país sale de la zona horaria del gimnasio; también se usa para los números de tus alumnos.</span>
        </div>
        <label className="field">
          <span>Dirección (opcional)</span>
          <input className="input" value={draft.direccion} maxLength={120} onChange={(e) => cambiar({ direccion: e.target.value })} />
        </label>
      </section>

      <section className="card cfg-card" aria-label="Mensajes de WhatsApp">
        <p className="row-sub">Los avisos de cuota que mandás desde Alumnos. Tocá una variable para sumarla al mensaje.</p>
        {(
          [
            ['vencida', 'Cuota vencida', refVencida, errVencida, MSG_VENCIDA_DEFECTO],
            ['porVencer', 'Cuota por vencer', refPorVencer, errPorVencer, MSG_POR_VENCER_DEFECTO],
          ] as const
        ).map(([campo, titulo, ref, err, defecto]) => (
          <div key={campo} className="field">
            <label htmlFor={`mc-${campo}`}>{titulo}</label>
            <textarea
              id={`mc-${campo}`}
              ref={ref}
              className="input mc-texto"
              rows={4}
              value={draft[campo]}
              onChange={(e) => cambiar({ [campo]: e.target.value })}
              aria-invalid={err !== null}
            />
            <div className="mc-vars" role="group" aria-label={`Variables para el mensaje de ${titulo.toLowerCase()}`}>
              {VARIABLES.map((v) => (
                <button key={v} type="button" className="mc-var" onClick={() => insertar(ref, campo, v)}>
                  {`{${v}}`}
                </button>
              ))}
              <button
                type="button"
                className="mc-var mc-var--def"
                onClick={() => cambiar({ [campo]: defecto })}
                disabled={draft[campo] === defecto}
              >
                Texto por defecto
              </button>
            </div>
            {err ? (
              <p className="mc-error" role="alert">
                {err}
              </p>
            ) : (
              <p className="mc-prev">
                <b>Vista previa:</b> {ejemplo(draft[campo])}
              </p>
            )}
          </div>
        ))}
      </section>

      <section className="card cfg-card" aria-label="Vista previa">
        <p className="row-sub">Así se ve el login y la puerta con lo que cargaste, todavía sin guardar.</p>
        <Miniaturas d={draft} derivado={derivado} />
      </section>

      {conflicto && (
        <div className="form-error" role="alert">
          La marca cambió en otra pantalla antes de que guardes.
          <div className="mc-acciones">
            <button type="button" className="btn btn-s" onClick={() => void traerCambios()}>
              Traer los cambios y conservar lo que escribí
            </button>
          </div>
        </div>
      )}
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      <div className="mc-pie">
        <button className="btn btn-y" onClick={() => void guardar()} disabled={guardando || !valido || !cambioReal}>
          <IconCheck size={20} sw={3} />
          <span>{guardando ? 'Guardando…' : cambioReal ? 'Guardar' : 'Sin cambios'}</span>
        </button>
        <button className="btn btn-s" onClick={() => setRestaurar(true)} disabled={guardando}>
          Restaurar GymAccess
        </button>
      </div>

      {restaurar && (
        <Modal title="Restaurar GymAccess" onClose={() => setRestaurar(false)}>
          <p className="row-sub">
            Vuelve el nombre «GymAccess», el color amarillo de siempre, sin logos propios, sin WhatsApp ni dirección y con los mensajes por
            defecto.
          </p>
          <div className="mc-acciones">
            <button className="btn btn-y" onClick={() => void restaurarGymAccess()}>
              Sí, restaurar
            </button>
            <button className="btn btn-s" data-autofocus onClick={() => setRestaurar(false)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
