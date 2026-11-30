import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { IconChevronLeft, IconSend, IconSparkle } from '../../components/Icons';
import { ThemeToggle } from '../../components/ThemeToggle';
import { memberStatus } from '../../data/store';
import { fmtShort, dayKey } from '../../lib/dates';
import { useActividad } from '../../hooks/useActividad';
import { studentToken } from '../../lib/api';
import { useSession } from './session';
import { useStudent } from './StudentApp';

type Msg = { role: 'user' | 'assistant'; content: string };

/** `apagado`: el servidor no tiene la clave de la IA cargada todavía (la pantalla lo avisa y no gasta nada). */
type Estado = 'ok' | 'apagado';

const MAX = 600;
const ESPERA_MS = 25_000;
const clave = (dni: string) => `gymaccess.asistente.${dni}`;

/** El modelo a veces usa **negrita** o # títulos: acá se muestran como texto simple. */
const limpio = (t: string) => t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '');

/** Asistente virtual: chat corto para preguntar por la cuota, el entrenamiento y las rutinas. */
export default function Asistente() {
  const { member: m, logout, refresh } = useStudent();
  const { session } = useSession();
  const { count: activos } = useActividad({ ms: 30000 });
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(clave(m.dni)) ?? '[]');
      return Array.isArray(v) ? v.filter((x) => x && (x.role === 'user' || x.role === 'assistant') && typeof x.content === 'string') : [];
    } catch {
      return [];
    }
  });
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [estado, setEstado] = useState<Estado>('ok');
  const [aviso, setAviso] = useState<string | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(clave(m.dni), JSON.stringify(msgs.slice(-20)));
    } catch {
      /* ignorar */
    }
    fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, loading, estado, m.dni]);

  /** Respuestas que no necesitan IA (no gastan nada y salen al instante). */
  const local = (id: 'cuota' | 'gente'): string => {
    if (id === 'gente') {
      if (activos === null) return 'No pude consultarlo ahora. Probá de nuevo en un momento.';
      return activos === 0
        ? 'Ahora no hay nadie entrenando.'
        : activos === 1
          ? 'Ahora hay 1 persona entrenando.'
          : `Ahora hay ${activos} personas entrenando.`;
    }
    const s = memberStatus(m, dayKey());
    if (s.kind === 'over')
      return `Tu cuota venció hace ${s.days} ${s.days === 1 ? 'día' : 'días'} (el ${fmtShort(m.paidUntil)}). Pasá por recepción para renovar.`;
    if (s.days === 0) return `Hoy es el último día de tu cuota (${m.planLabel}). Renová en recepción para seguir entrenando.`;
    return `Tu cuota ${m.planLabel} vence el ${fmtShort(m.paidUntil)}: te ${s.days === 1 ? 'queda 1 día' : `quedan ${s.days} días`}.`;
  };

  const preguntarLocal = (pregunta: string, id: 'cuota' | 'gente') => {
    if (loading) return;
    setAviso(null);
    setMsgs((x) => [...x, { role: 'user', content: pregunta }, { role: 'assistant', content: local(id) }]);
  };

  const enviar = async (contenido: string) => {
    const q = contenido.trim().slice(0, MAX);
    if (!q || loading || estado === 'apagado') return;
    const nuevo: Msg[] = [...msgs, { role: 'user', content: q }];
    setMsgs(nuevo);
    setText('');
    setAviso(null);
    setLoading(true);
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
    try {
      const r = await fetch('/api/asistente', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: studentToken(), mensajes: nuevo }),
        signal: corte.signal,
      });
      const d = (await r.json().catch(() => ({}))) as { respuesta?: string; mensaje?: string; error?: string };
      if (r.ok && d.respuesta) {
        setMsgs((x) => [...x, { role: 'assistant', content: d.respuesta! }]);
      } else if (r.status === 401) {
        // Sesión vencida. `logout` borra el entrenamiento del teléfono: si hay uno sin guardar, solo se recarga
        // (la base ya no reconoce el token y vuelve al ingreso sin perderlo).
        if (session && !session.finished?.saved) await refresh();
        else logout();
      } else if (d.error === 'no_configurado' || r.status === 404 || r.status === 503) {
        setEstado('apagado');
        setMsgs(nuevo.slice(0, -1));
        setText(q);
      } else {
        setAviso(d.mensaje ?? 'No pude responder ahora. Probá de nuevo.');
        setMsgs(nuevo.slice(0, -1));
        setText(q);
      }
    } catch {
      setAviso(corte.signal.aborted ? 'La respuesta tardó demasiado. Probá de nuevo.' : 'No hay conexión. Probá de nuevo en un momento.');
      setMsgs(nuevo.slice(0, -1));
      setText(q);
    } finally {
      clearTimeout(reloj);
      setLoading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    enviar(text);
  };

  const vacio = msgs.length === 0;

  return (
    <div className="st st-propias as-page">
      <div className="st-top">
        <Link to="/" className="wk-round" aria-label="Volver al inicio">
          <IconChevronLeft size={24} sw={2.4} />
        </Link>
        <h1 className="hs-title">Asistente</h1>
        <ThemeToggle className="wk-theme" />
      </div>

      <div className="as-chat" aria-live="polite">
        {vacio && (
          <div className="as-hello">
            <IconSparkle size={30} sw={2} />
            <b>Hola, {m.name.split(' ')[0]}</b>
            <span>Preguntame por tu entrenamiento, tu cuota o pedime ideas de rutina.</span>
          </div>
        )}
        {msgs.map((x, i) => (
          <div key={i} className={`as-msg as-${x.role}`}>
            {limpio(x.content)}
          </div>
        ))}
        {loading && (
          <div className="as-msg as-assistant as-typing" aria-label="Escribiendo">
            <i />
            <i />
            <i />
          </div>
        )}
        {estado === 'apagado' && (
          <div className="as-msg as-assistant">
            <b>El asistente todavía no está disponible.</b> Igual podés consultar tu cuota y cuánta gente está entrenando.
          </div>
        )}
        <div ref={fin} />
      </div>

      {aviso && (
        <div className="as-aviso" role="alert">
          {aviso}
        </div>
      )}

      {/* Las preguntas rápidas quedan siempre a mano: se pueden mandar una tras otra. */}
      <div className={`as-chips${vacio ? '' : ' as-chips-row'}`}>
        <button className="as-chip" disabled={loading} onClick={() => preguntarLocal('¿Cuándo vence mi cuota?', 'cuota')}>
          ¿Cuándo vence mi cuota?
        </button>
        <button className="as-chip" disabled={loading} onClick={() => preguntarLocal('¿Cuánta gente está entrenando?', 'gente')}>
          ¿Cuánta gente está entrenando?
        </button>
        <button
          className="as-chip"
          disabled={loading || estado === 'apagado'}
          onClick={() => enviar('Armame una rutina para hoy según mi historial.')}
        >
          Armame una rutina
        </button>
        <button
          className="as-chip"
          disabled={loading || estado === 'apagado'}
          onClick={() => enviar('Dame un consejo para mi entrenamiento de hoy.')}
        >
          Consejo para hoy
        </button>
      </div>

      <form className="as-bar" onSubmit={onSubmit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX}
          placeholder="Escribí tu pregunta"
          aria-label="Tu pregunta"
          disabled={estado === 'apagado'}
          enterKeyHint="send"
          autoComplete="off"
        />
        <button className="as-send" type="submit" disabled={!text.trim() || loading || estado === 'apagado'} aria-label="Enviar">
          <IconSend size={22} sw={2.4} />
        </button>
      </form>
      <p className="as-nota">
        {text.length >= MAX - 100 ? `${text.length}/${MAX} caracteres` : 'Asistente automático: no reemplaza a tu profe ni a un médico.'}
      </p>
    </div>
  );
}
