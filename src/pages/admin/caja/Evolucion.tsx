import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { IconChart } from '../../../components/Icons';
import { etiquetaPeriodo, type Barra } from '../../../lib/caja';

/** «Hoy», «Miércoles 18/11» o «Noviembre 2026», según la barra sea de un día o de un mes. */
const tituloDe = (clave: string, today: string) =>
  clave.length === 7
    ? etiquetaPeriodo({ tipo: 'mes', desde: `${clave}-01`, hasta: `${clave}-01` }, today)
    : etiquetaPeriodo({ tipo: 'hoy', desde: clave, hasta: clave }, today);

/** Resultado (cobrado − gastos) del período: arriba de la línea se ganó, abajo se gastó más de lo que entró. */
export function Evolucion({ barras, today, plata }: { barras: Barra[]; today: string; plata: (n: number) => string }) {
  const [activo, setActivo] = useState<number | null>(null);
  const botones = useRef<(HTMLButtonElement | null)[]>([]);

  const valores = barras.map((b) => (b.futuro ? 0 : b.resultado));
  const maxArriba = Math.max(0, ...valores);
  const maxAbajo = Math.max(0, ...valores.map((v) => -v));
  const rango = maxArriba + maxAbajo;
  const cero = rango > 0 ? maxArriba / rango : 1;

  const pasadas = barras.flatMap((b, i) => (b.futuro ? [] : [i]));
  const ultima = pasadas.at(-1) ?? -1;
  const ancla = activo ?? ultima;
  const indiceHoy = barras.findIndex((b) => b.clave === today);
  const etiquetaCada = Math.ceil(barras.length / 8);
  const conEtiqueta = (i: number) => {
    if (i === indiceHoy) return true;
    if (etiquetaCada > 1 && indiceHoy >= 0 && Math.abs(i - indiceHoy) === 1) return false;
    return i % etiquetaCada === 0;
  };

  const mover = (e: KeyboardEvent) => {
    const pos = pasadas.indexOf(ancla);
    const destino =
      e.key === 'ArrowRight'
        ? pasadas[Math.min(pasadas.length - 1, pos + 1)]
        : e.key === 'ArrowLeft'
          ? pasadas[Math.max(0, pos - 1)]
          : e.key === 'Home'
            ? pasadas[0]
            : e.key === 'End'
              ? ultima
              : undefined;
    if (destino === undefined) return;
    e.preventDefault();
    setActivo(destino);
    botones.current[destino]?.focus();
  };

  const sel = activo === null ? undefined : barras[activo];
  const aLaDerecha = activo !== null && activo < barras.length / 2;
  const posicionTip =
    activo === null
      ? undefined
      : aLaDerecha
        ? { left: `calc(${((activo + 1) / barras.length) * 100}% + 6px)` }
        : { right: `calc(${(1 - activo / barras.length) * 100}% + 6px)` };

  return (
    <section className="card caja-evolucion">
      <div className="tile-label">
        <IconChart size={18} sw={2.2} />
        <span>Resultado</span>
        <span className="tile-actions">Cobrado − gastos</span>
      </div>
      <div
        className={`evo${activo !== null ? ' has-activo' : ''}`}
        style={{ '--evo-cero': cero } as CSSProperties}
        role="group"
        aria-label="Resultado por período. Usá las flechas para recorrer las barras."
        onKeyDown={mover}
        onMouseLeave={() => setActivo(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setActivo(null);
        }}
      >
        <span className="evo-cero" aria-hidden="true" />
        {barras.map((b, i) => {
          const alto = rango > 0 && b.resultado !== 0 && !b.futuro ? Math.max(1.5, (Math.abs(b.resultado) / rango) * 100) : 0;
          const negativo = b.resultado < 0;
          const barra = alto > 0 && (
            <i
              className={`evo-bar${negativo ? ' is-neg' : ''}`}
              style={negativo ? { top: `${cero * 100}%`, height: `${alto}%` } : { bottom: `${(1 - cero) * 100}%`, height: `${alto}%` }}
            />
          );
          const etiqueta = (
            <span className={`evo-lbl${b.clave === today ? ' is-hoy' : ''}`} aria-hidden="true">
              {conEtiqueta(i) ? (b.clave === today ? 'Hoy' : b.etiqueta) : ''}
            </span>
          );
          if (b.futuro)
            return (
              <div key={b.clave} className="evo-col is-futuro" aria-hidden="true">
                <span className="evo-area" />
                {etiqueta}
              </div>
            );
          return (
            <button
              key={b.clave}
              ref={(el) => {
                botones.current[i] = el;
              }}
              type="button"
              className={`evo-col${activo === i ? ' is-on' : ''}`}
              tabIndex={i === ancla ? 0 : -1}
              aria-label={`${tituloDe(b.clave, today)}: resultado ${plata(b.resultado)}, cobrado ${plata(b.cobrado)}, gastos ${plata(b.gastos)}`}
              onMouseEnter={() => setActivo(i)}
              onFocus={() => setActivo(i)}
              onClick={() => setActivo(i)}
            >
              <span className="evo-area">{barra}</span>
              {etiqueta}
            </button>
          );
        })}
        {sel && !sel.futuro && (
          <div className="evo-tip" style={posicionTip} aria-hidden="true">
            <span className="evo-tip-dia">{tituloDe(sel.clave, today)}</span>
            <span className="num evo-tip-res">{plata(sel.resultado)}</span>
            <span className="evo-tip-fila">
              <span>Cobrado</span>
              <span className="num">{plata(sel.cobrado)}</span>
            </span>
            <span className="evo-tip-fila">
              <span>Gastos</span>
              <span className="num">{plata(sel.gastos)}</span>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
