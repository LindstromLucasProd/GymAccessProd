import type { ReactNode } from 'react';

/** Tarjeta de número (Estadísticas e Ingresos) mientras llegan los datos: con su título, sin cifras. */
export function TileCargando({ icono, etiqueta }: { icono: ReactNode; etiqueta: string }) {
  return (
    <section className="stat" aria-busy="true">
      <div className="tile-label">
        {icono}
        <span>{etiqueta}</span>
      </div>
      <span className="esq esq-num" />
      <span className="esq esq-sub" />
    </section>
  );
}

/** Lugar de un gráfico mientras llegan los datos. */
export function GraficoCargando({ alto = 220 }: { alto?: number }) {
  return <span className="esq" style={{ width: '100%', height: alto }} role="status" aria-busy="true" aria-label="Cargando gráfico" />;
}

/** Filas de una lista mientras llegan los datos (círculo, dos líneas y un número). */
export function FilasCargando({ n = 6 }: { n?: number }) {
  return (
    <ul className="rows member-list" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: n }, (_, i) => (
        <li className="row" key={i} aria-hidden="true">
          <span className="esq" style={{ width: 32, height: 32, borderRadius: '50%' }} />
          <div className="row-main">
            <span className="esq" style={{ width: 120 + ((i * 37) % 90), height: 14 }} />
            <span className="esq" style={{ width: 84, height: 10, marginTop: 8 }} />
          </div>
          <span className="esq" style={{ width: 48, height: 26 }} />
        </li>
      ))}
    </ul>
  );
}
