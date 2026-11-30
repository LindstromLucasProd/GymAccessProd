import { useUrlFirmada } from '../components/Archivos';
import { Logo } from '../components/Logo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { IconCheckCircle, IconExpand, IconUser, IconXCircle } from '../components/Icons';
import { useAuth } from '../data/auth';
import { Keypad, type Key } from '../components/Keypad';
import { doorCheckIn, type DoorResult } from '../lib/api';
import { fmtShort } from '../lib/dates';
import { fmtDni } from '../lib/format';
import { prepararAudio, sonidoPara, tocar } from '../lib/sonidos';
import { refrescarSonidos, sonidosActuales } from '../lib/sonidosPuerta';
import { fmtClock, useNow } from '../hooks/useNow';
import { refrescarZonaGimnasio } from '../lib/zonaGimnasio';
import './door.css';

const MAX_DIGITS = 8;
/** Segundos que el resultado queda en pantalla antes de volver a "Esperando DNI". */
const RESET_SECONDS = 5;
/** La puerta queda abierta todo el día: cada tanto vuelve a preguntar la zona por si el administrador la cambió. */
const ZONA_CADA_MS = 30 * 60_000;
/** Cada cuánto pregunta si el administrador cambió los sonidos. */
const SONIDOS_CADA_MS = 5 * 60_000;
/** Gestos con los que el navegador deja habilitar el audio. */
const GESTOS = ['pointerup', 'click', 'keydown'] as const;

function usePortrait() {
  const q = '(orientation: portrait)';
  const [portrait, setPortrait] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setPortrait(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return portrait;
}

/**
 * Puerta — ingreso con DNI.
 * Horizontal (monitor, variante 1c): teclado + resultado fijo al costado.
 * Vertical (tablet/celular, variante 1d): el resultado tapa la pantalla y vuelve solo.
 */
export default function Door({ embebida = false, alIngresar }: { embebida?: boolean; alIngresar?: () => void }) {
  const now = useNow();
  const portrait = usePortrait();
  const { role, isDoor, checking } = useAuth();

  // Refs + estado: las teclas pueden llegar más rápido que los renders (teclado USB).
  const inputRef = useRef('');
  const resRef = useRef<DoorView | null>(null);
  const busyRef = useRef(false);
  const [input, setInputState] = useState('');
  const [res, setResState] = useState<DoorView | null>(null);
  const [left, setLeft] = useState(0);
  const setInput = (v: string) => {
    inputRef.current = v;
    setInputState(v);
  };
  const setRes = (r: DoorView | null) => {
    resRef.current = r;
    setResState(r);
  };

  useEffect(() => {
    const id = setInterval(() => void refrescarZonaGimnasio(), ZONA_CADA_MS);
    return () => clearInterval(id);
  }, []);

  const conSesion = Boolean(role || isDoor);
  useEffect(() => {
    if (!conSesion) return;
    void refrescarSonidos();
    const id = setInterval(() => void refrescarSonidos(), SONIDOS_CADA_MS);
    return () => clearInterval(id);
  }, [conSesion]);

  // El resultado suena cuando contesta la base, fuera del gesto: el audio se habilita antes, con el primer toque o tecla.
  useEffect(() => {
    const on = () => void prepararAudio();
    GESTOS.forEach((g) => window.addEventListener(g, on, true));
    return () => GESTOS.forEach((g) => window.removeEventListener(g, on, true));
  }, []);

  useEffect(() => {
    if (!res) return;
    if (left <= 0) {
      setRes(null);
      return;
    }
    const id = setTimeout(() => setLeft((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [res, left]);

  const press = useCallback(
    (key: Key) => {
      if (busyRef.current) return; // esperando respuesta de la base
      if (portrait && resRef.current) return; // el resultado tapa el teclado
      const v = inputRef.current;
      if (key === 'del') {
        setRes(null);
        setInput(v.slice(0, -1));
      } else if (key === 'ok') {
        if (!v) return;
        setInput('');
        busyRef.current = true;
        doorCheckIn(v)
          .then((r) => {
            setRes(r);
            tocar(sonidoPara(r.kind, sonidosActuales()));
            alIngresar?.();
          })
          .catch((e: Error) => {
            setRes({ kind: 'err', msg: e.message });
            tocar(sonidoPara('err', sonidosActuales()));
          })
          .finally(() => {
            busyRef.current = false;
            setLeft(RESET_SECONDS);
          });
      } else {
        setRes(null);
        if (v.length < MAX_DIGITS) setInput(v + key);
      }
    },
    [portrait, alIngresar],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && setRes(null);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // La puerta necesita una sesión: la cuenta de la pantalla de puerta o alguien del personal.
  // (Antes la usaba la clave pública: cualquiera podía probar DNIs y ver nombres y vencimientos.)
  if (checking) return <div className="door" />;
  if (!role && !isDoor) return <Navigate to="/acceso" replace />;

  return (
    <div className={`door ${portrait ? 'is-portrait' : 'is-landscape'}${embebida ? ' is-embebida' : ''}`}>
      <div className="door-pad">
        <div className="door-head">
          <div className="door-brand">
            <Logo height={44} />
          </div>
          <div className="door-head-right">
            <span className="num door-clock">{fmtClock(now)}</span>
            {embebida && (
              <button
                className="door-exit"
                onClick={() => window.open('/puerta', 'gymaccess-puerta')}
                aria-label="Abrir en otra ventana (monitor de la puerta)"
                title="Abrir en otra ventana (monitor de la puerta)"
              >
                <IconExpand size={18} sw={2.4} />
              </button>
            )}
          </div>
        </div>

        <h1 className="door-title">Ingresá tu DNI</h1>

        <div className="door-display" aria-live="polite">
          <span className="num" style={{ color: input ? 'var(--tx)' : 'var(--tx2)' }}>
            {input ? fmtDni(input) : '— — —'}
          </span>
        </div>

        <Keypad onKey={press} iconSize={portrait ? 56 : 44} className="door-keys" />
      </div>

      {portrait ? (
        res && (
          <div className={`door-result door-overlay res-bg-${res.kind}`} onClick={() => setRes(null)} role="alert">
            <ResultBody res={res} big />
            <div className="door-timer">
              <div style={{ width: `${(left / RESET_SECONDS) * 100}%` }} />
            </div>
          </div>
        )
      ) : (
        <div className="door-side" role="status">
          {res ? (
            <div className={`door-result res-bg-${res.kind}`}>
              <ResultBody res={res} />
              <div className="door-timer">
                <div style={{ width: `${(left / RESET_SECONDS) * 100}%` }} />
              </div>
            </div>
          ) : (
            <div className="door-idle">
              <IconUser size={120} sw={1.6} />
              <span>Esperando DNI</span>
              <span>Escribí tu número y tocá Entrar</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type DoorView = DoorResult | { kind: 'err'; msg: string };

/** La foto no demora ni el resultado ni el sonido: el lugar queda reservado hasta que llega. */
function FotoPuerta({ ruta, nombre }: { ruta: string; nombre: string }) {
  const url = useUrlFirmada('alumnos', ruta);
  if (url === null) return null;
  return <div className="res-foto">{url && <img src={url} alt={`Foto de ${nombre}`} />}</div>;
}

function ResultBody({ res, big = false }: { res: DoorView; big?: boolean }) {
  const icon = big ? 'clamp(96px, 12vh, 160px)' : 'clamp(64px, 11vh, 88px)';
  if (res.kind === 'err') {
    return (
      <div className="res">
        <IconXCircle style={{ width: icon, height: icon }} sw={2.6} />
        <span className="res-head num">SIN CONEXIÓN</span>
        <span className="res-sub res-sub-strong">No se pudo verificar el DNI. Probá de nuevo o avisá en recepción.</span>
        <span className="res-sub">{res.msg}</span>
      </div>
    );
  }
  if (res.kind === 'unk') {
    return (
      <div className="res">
        <IconUser style={{ width: icon, height: icon }} sw={big ? 2.2 : 2.6} />
        <span className="res-head num">DNI NO REGISTRADO</span>
        <span className="res-dni num">{fmtDni(res.dni)}</span>
        <span className="res-sub res-sub-strong">Primera vez: pasá por recepción para el alta</span>
      </div>
    );
  }
  const pass = res.kind !== 'no';
  const label =
    res.kind === 'ok' ? (res.days === 0 ? 'último día de cuota' : res.days === 1 ? 'día de cuota' : 'días de cuota') : 'días vencida';
  return (
    <div className={`res${res.foto ? ' res-con-foto' : ''}`}>
      <div className="res-title">
        {pass ? (
          <IconCheckCircle style={{ width: icon, height: icon }} sw={big ? 2.6 : 3} />
        ) : (
          <IconXCircle style={{ width: icon, height: icon }} sw={big ? 2.6 : 3} />
        )}
        <span className="res-head num">{pass ? 'ADELANTE' : 'CUOTA VENCIDA'}</span>
      </div>
      <div className="res-quien">
        {res.foto && <FotoPuerta key={res.foto} ruta={res.foto} nombre={res.name} />}
        <span className="res-name">{res.name}</span>
      </div>
      <div className="res-count">
        <span className="res-num num">{res.days}</span>
        <span className="res-num-label">{label}</span>
      </div>
      {res.kind === 'ok' && (
        <span className="res-sub">
          {res.plan} · vence {fmtShort(res.paidUntil)}
          {res.days <= 3 ? ' · renová pronto' : ''}
        </span>
      )}
      {res.kind === 'no' && <div className="res-pill">Pasá por recepción · ya avisamos</div>}
    </div>
  );
}
