import { useRef, useState } from 'react';
import { leerNumero } from '../lib/numero';

/**
 * Número que se puede tocar para escribirlo (en vez de apretar + o − muchas veces).
 * `text` es lo que se muestra (ya formateado, ej "42,5"). Al confirmar (Enter o salir del campo)
 * se llama a `onSet` con el número escrito; si queda vacío o no es un número, vuelve al valor anterior.
 * Escape cancela.
 */
export function NumEdit({
  text,
  onSet,
  label,
  decimal = true,
  className,
}: {
  text: string;
  onSet: (n: number) => void;
  label: string;
  decimal?: boolean;
  className?: string;
}) {
  const [edit, setEdit] = useState<string | null>(null);
  // Evita confirmar dos veces (Enter dispara blur) y que Escape confirme al salir.
  const cerrado = useRef(false);
  const extra = className ? ` ${className}` : '';

  const confirmar = (valor: string) => {
    const n = leerNumero(valor);
    if (n !== null) onSet(decimal ? n : Math.round(n));
    setEdit(null);
  };

  if (edit !== null) {
    return (
      <input
        className={`num numedit numedit-in${extra}`}
        autoFocus
        inputMode={decimal ? 'decimal' : 'numeric'}
        enterKeyHint="done"
        aria-label={label}
        value={edit}
        onChange={(e) => setEdit(e.target.value.replace(/[^\d.,]/g, ''))}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => {
          if (cerrado.current) return;
          cerrado.current = true;
          confirmar(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            cerrado.current = true;
            setEdit(null);
          }
        }}
      />
    );
  }

  return (
    <button
      type="button"
      className={`num numedit${extra}`}
      onClick={() => {
        cerrado.current = false;
        setEdit(text);
      }}
      aria-label={`${label}: ${text}. Tocá para escribirlo`}
    >
      {text}
    </button>
  );
}
