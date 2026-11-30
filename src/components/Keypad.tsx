import { useEffect } from 'react';
import { IconBackspace, IconCheck } from './Icons';
import './keypad.css';

export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'] as const;
export type Key = (typeof KEYS)[number];

/** Teclado numérico táctil + soporte de teclado físico (números, Backspace, Enter). */
export function Keypad({
  onKey,
  okLabel = 'Entrar',
  iconSize = 44,
  className = '',
  physical = true,
}: {
  onKey: (k: Key) => void;
  okLabel?: string;
  iconSize?: number;
  className?: string;
  physical?: boolean;
}) {
  useEffect(() => {
    if (!physical) return;
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      // Enter sobre otro botón o link (navegando con Tab) es para ese control, no para "Entrar".
      const onOtherControl = !!t?.closest?.('button, a') && !t.closest('.keypad');
      if (/^\d$/.test(e.key)) onKey(e.key as Key);
      else if (e.key === 'Backspace') onKey('del');
      else if (e.key === 'Enter' && !onOtherControl) onKey('ok');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onKey, physical]);

  return (
    <div className={`keypad ${className}`}>
      {KEYS.map((k) =>
        k === 'del' ? (
          <button key={k} className="key key-del" onClick={() => onKey(k)} aria-label="Borrar">
            <IconBackspace size={iconSize} />
          </button>
        ) : k === 'ok' ? (
          <button key={k} className="key key-ok" onClick={() => onKey(k)}>
            <IconCheck size={Math.round(iconSize * 0.82)} sw={3} />
            <span>{okLabel}</span>
          </button>
        ) : (
          <button key={k} className="key key-num num" onClick={() => onKey(k)}>
            {k}
          </button>
        ),
      )}
    </div>
  );
}
