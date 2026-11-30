import { IconMinus, IconPlus } from '../../components/Icons';
import { NumEdit } from '../../components/NumEdit';

/** Contador chico con − y + (mismo estilo en el editor de rutinas y en Configuración). */
export function Step({
  label,
  value,
  onChange,
  step = 1,
  bump,
  fmt = String,
  className = '',
  onSet,
  decimal = true,
}: {
  label: string;
  value: number;
  onChange?: (v: number) => void;
  step?: number;
  /** Alternativa a onChange/step: avisa la dirección (para pesos, que suben distinto en kg y lb). */
  bump?: (dir: 1 | -1) => void;
  fmt?: (n: number) => string;
  className?: string;
  /** Si viene, el número se puede tocar para escribirlo y se llama con el valor escrito. */
  onSet?: (v: number) => void;
  /** Con onSet: acepta decimales (false redondea al entero). */
  decimal?: boolean;
}) {
  return (
    <div className={`pe-step ${className}`.trim()}>
      <button type="button" onClick={() => (bump ? bump(-1) : onChange?.(value - step))} aria-label={`Menos ${label}`}>
        <IconMinus size={18} sw={3} />
      </button>
      <div>
        {onSet ? <NumEdit text={fmt(value)} onSet={onSet} label={label} decimal={decimal} /> : <span className="num">{fmt(value)}</span>}
        <span>{label}</span>
      </div>
      <button type="button" onClick={() => (bump ? bump(1) : onChange?.(value + step))} aria-label={`Más ${label}`}>
        <IconPlus size={18} sw={3} />
      </button>
    </div>
  );
}
