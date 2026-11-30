import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { IconCheck, IconChevronDown } from './Icons';
import './menuorden.css';

type Item<T extends string> = { id: T; label: string; sub?: string };

/**
 * Menú para elegir una forma de ordenar. Es un botón que abre una lista de opciones (una sola elegida).
 * Teclado: ↑ ↓ Inicio Fin se mueven, Enter elige, Esc cierra y vuelve al botón, Tab cierra.
 */
export function MenuOrden<T extends string>({
  items,
  value,
  onChange,
  titulo = 'Ordenar por',
}: {
  items: Item<T>[];
  value: T;
  onChange: (v: T) => void;
  titulo?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const opciones = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const actual = items.find((i) => i.id === value) ?? items[0];

  // Al abrir, el foco va a la opción elegida.
  useEffect(() => {
    if (!abierto) return;
    opciones.current[
      Math.max(
        0,
        items.findIndex((i) => i.id === value),
      )
    ]?.focus();
  }, [abierto, items, value]);

  // Un clic afuera cierra.
  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('pointerdown', afuera);
    return () => document.removeEventListener('pointerdown', afuera);
  }, [abierto]);

  const cerrar = (volverAlBoton: boolean) => {
    setAbierto(false);
    if (volverAlBoton) boton.current?.focus();
  };

  const teclas = (e: KeyboardEvent) => {
    const i = opciones.current.findIndex((o) => o === document.activeElement);
    const ir = (n: number) => {
      e.preventDefault();
      opciones.current[(n + items.length) % items.length]?.focus();
    };
    if (e.key === 'ArrowDown') ir(i + 1);
    else if (e.key === 'ArrowUp') ir(i - 1);
    else if (e.key === 'Home') ir(0);
    else if (e.key === 'End') ir(items.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      cerrar(true);
    } else if (e.key === 'Tab') cerrar(false);
  };

  return (
    <div className="mo" ref={raiz}>
      <button
        ref={boton}
        type="button"
        className="mo__b"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        onClick={() => setAbierto((a) => !a)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !abierto) {
            e.preventDefault();
            setAbierto(true);
          }
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 4.5v15M3.5 16 7 19.5l3.5-3.5" />
          <path d="M17 19.5v-15M13.5 8 17 4.5 20.5 8" />
        </svg>
        Orden <span>{actual.label}</span>
        <IconChevronDown size={18} sw={1.8} />
      </button>
      {abierto && (
        <div className="mo__menu" id={id} role="menu" aria-label={titulo} onKeyDown={teclas}>
          <div className="mo__t">{titulo}</div>
          {items.map((it, n) => (
            <button
              key={it.id}
              ref={(el) => {
                opciones.current[n] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={it.id === value}
              className={`mo__i${it.id === value ? ' is-on' : ''}`}
              onClick={() => {
                onChange(it.id);
                cerrar(true);
              }}
            >
              <span className="mo__ck">{it.id === value && <IconCheck size={18} sw={2.4} />}</span>
              <span>
                {it.label}
                {it.sub && <em>{it.sub}</em>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
