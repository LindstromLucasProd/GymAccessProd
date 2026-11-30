import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { StatusKind } from '../data/store';
import type { MethodId } from '../data/types';
import { IconBank, IconCash, IconCheck, IconPhoneApp, IconX } from './Icons';

/** Indicador de estado de la cuota: fondo tenue con el icono en color. */
export function StatusDot({ kind, size = 32 }: { kind: StatusKind | 'unk'; size?: number }) {
  const icon = Math.round(size * 0.5);
  const box = { width: size, height: size };
  if (kind === 'over') {
    return (
      <div className="dot dot-no" style={box}>
        <IconX size={icon} sw={2.6} />
      </div>
    );
  }
  if (kind === 'unk') {
    return (
      <div className="dot" style={{ ...box, background: 'var(--s2)', color: 'var(--tx2)', fontWeight: 700 }}>
        ?
      </div>
    );
  }
  return (
    <div className={`dot ${kind === 'soon' ? 'dot-soon' : 'dot-ok'}`} style={box}>
      <IconCheck size={icon} sw={2.6} />
    </div>
  );
}

export function MethodIcon({ method, size = 20 }: { method: MethodId; size?: number }) {
  if (method === 'transferencia') return <IconBank size={size} sw={2.2} />;
  if (method === 'mercadopago') return <IconPhoneApp size={size} sw={2.2} />;
  return <IconCash size={size} sw={2.2} />;
}

/** Barras verticales simples. `hi` resalta una barra en amarillo. */
export function Bars({
  values,
  labels,
  hi,
  height = 84,
  gap = 5,
}: {
  values: number[];
  labels?: string[];
  hi?: number;
  height?: number | string;
  gap?: number;
}) {
  const max = Math.max(1, ...values);
  return (
    <div className="bars-wrap" style={{ height }}>
      <div className="bars" style={{ gap }}>
        {values.map((v, i) => (
          <div
            key={i}
            title={labels ? `${labels[i]} · ${v}` : String(v)}
            style={{
              height: `${Math.max(v ? 4 : 2, Math.round((v / max) * 100))}%`,
              background: i === hi ? 'var(--yLinea)' : 'var(--s3)',
            }}
          />
        ))}
      </div>
      {labels && (
        <div className="bars-labels" style={{ gap }}>
          {labels.map((l, i) => (
            <span key={i} style={{ color: i === hi ? 'var(--yTx)' : undefined }}>
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Diálogo modal: hoja inferior en celular, tarjeta centrada en pantallas grandes. */
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    // Se salta lo que tiene tabindex -1 (p. ej. las opciones no marcadas de Choice): no son paradas de Tab.
    // Un modal destructivo marca con data-autofocus el botón seguro (p. ej. «Cancelar») para que arranque ahí el foco.
    const first =
      ref.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      ref.current?.querySelector<HTMLElement>(
        'input:not([tabindex="-1"]), select:not([tabindex="-1"]), button:not(.modal-close):not([tabindex="-1"])',
      );
    first?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, []);

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`modal${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Cerrar">
            <IconX size={22} sw={2.4} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Botones tipo píldora para elegir una opción. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; label: ReactNode; sub?: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const base = useId();
  const n = options.length;
  const marcada = options.findIndex((o) => o.id === value);
  // Roving tabindex (WAI-ARIA radio group): solo la marcada es parada de Tab.
  const entrada = marcada >= 0 ? marcada : 0;

  const elegir = (i: number) => {
    onChange(options[i].id);
    refs.current[i]?.focus();
  };

  return (
    <div className="choice" role="radiogroup" aria-label={label} data-n={n} style={{ ['--cols' as string]: n }}>
      {options.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          // El nombre es la etiqueta; el texto secundario queda como descripción.
          aria-labelledby={`${base}-${i}-l`}
          aria-describedby={o.sub ? `${base}-${i}-d` : undefined}
          tabIndex={i === entrada ? 0 : -1}
          className={o.id === value ? 'is-on' : ''}
          onClick={() => onChange(o.id)}
          onKeyDown={(e) => {
            let destino: number;
            switch (e.key) {
              case 'ArrowRight':
              case 'ArrowDown':
                destino = (i + 1) % n;
                break;
              case 'ArrowLeft':
              case 'ArrowUp':
                destino = (i - 1 + n) % n;
                break;
              case 'Home':
                destino = 0;
                break;
              case 'End':
                destino = n - 1;
                break;
              default:
                return;
            }
            e.preventDefault();
            elegir(destino);
          }}
        >
          <span id={`${base}-${i}-l`}>{o.label}</span>
          {o.sub && (
            <span id={`${base}-${i}-d`} className="choice-sub">
              {o.sub}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
