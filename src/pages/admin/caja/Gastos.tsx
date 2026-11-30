import { useMemo, useState } from 'react';
import { Comprobante } from '../../../components/Archivos';
import { IconArrowUp, IconBan, IconCamera, IconLayers, IconPlus, IconReceipt, IconTag } from '../../../components/Icons';
import { Modal } from '../../../components/ui';
import { useStore } from '../../../data/store';
import { METHODS } from '../../../data/types';
import { fijarComprobanteGasto } from '../../../lib/archivos';
import { CATEGORIAS, fmtDia, type Anulacion } from '../../../lib/caja';
import { dayKey, fmtTime } from '../../../lib/dates';
import { fmtMoney } from '../../../lib/format';
import { useAdmin } from '../AdminContext';
import { AnularMovimientoModal } from './CajaModals';
import { useCaja } from './contexto';

type Anulando = { tipo: 'gasto' | 'retiro'; id: string; detalle: string; compraProductos: boolean };

/** Motivo de un gasto o retiro anulado. Va fuera del texto tachado para que se pueda leer. */
function MotivoAnulado({ a, quien }: { a: Anulacion; quien: (id: string | null) => string }) {
  return (
    <span className="caja-anulado">
      <span className="tag">Anulado</span>
      <small>
        {a.motivo} · {quien(a.por)}
      </small>
    </span>
  );
}

export default function Gastos() {
  const { datos, plata, quien, abrirGasto, recargar } = useCaja();
  const { today } = useStore();
  const { toast } = useAdmin();
  const d = datos!;
  const [cat, setCat] = useState<string | null>(null);
  const [anulando, setAnulando] = useState<Anulando | null>(null);
  // Gasto con la ventana de su comprobante abierta.
  const [conFoto, setConFoto] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const gastoConFoto = d.gastos.find((g) => g.id === conFoto);
  const cambiarFoto = async (id: string, file: File | null) => {
    if (subiendo) return;
    setSubiendo(true);
    try {
      await fijarComprobanteGasto(id, file);
      await recargar();
      toast(file ? 'Comprobante guardado' : 'Comprobante quitado');
    } catch (e) {
      toast(`No se pudo guardar el comprobante: ${(e as Error).message}`, true);
    }
    setSubiendo(false);
  };

  // Los anulados se ven tachados en las listas, pero no cuentan en ningún total.
  const vivos = useMemo(() => d.gastos.filter((g) => !g.anulado), [d.gastos]);
  const porCat = useMemo(() => {
    const m = new Map<string, { n: number; monto: number }>();
    for (const g of vivos) {
      const x = m.get(g.categoria) ?? { n: 0, monto: 0 };
      x.n += 1;
      x.monto += g.monto;
      m.set(g.categoria, x);
    }
    return m;
  }, [vivos]);
  // Las categorías de siempre y las nuevas que se usaron en el período.
  const categorias = [...new Set([...CATEGORIAS, ...d.gastos.map((g) => g.categoria)])];
  const total = vivos.reduce((s, g) => s + g.monto, 0);
  const mayor = [...porCat.entries()].sort((a, b) => b[1].monto - a[1].monto)[0];
  const visibles = cat ? d.gastos.filter((g) => g.categoria === cat) : d.gastos;
  const retirado = d.retiros.filter((r) => !r.anulado).reduce((s, r) => s + r.monto, 0);

  return (
    <>
      <div className="caja-kpis caja-kpis-3">
        <section className="card caja-kpi">
          <div className="tile-label">
            <IconReceipt size={18} sw={2.2} />
            <span>Total gastado</span>
          </div>
          <span className="num caja-cifra">{plata(total)}</span>
          <span className="caja-kpi-nota">Sin contar los retiros de efectivo</span>
        </section>
        <section className="card caja-kpi">
          <div className="tile-label">
            <IconLayers size={18} sw={2.2} />
            <span>Cantidad</span>
          </div>
          <span className="num caja-cifra">{vivos.length}</span>
          {vivos.length > 0 && <span className="caja-kpi-nota">Promedio {plata(Math.round(total / vivos.length))} por gasto</span>}
        </section>
        <section className="card caja-kpi">
          <div className="tile-label">
            <IconTag size={18} sw={2.2} />
            <span>Mayor categoría</span>
          </div>
          <span className="num caja-cifra caja-cifra-texto">{mayor ? mayor[0] : '—'}</span>
          {mayor && (
            <>
              <div className="caja-kpi-sub">
                <span>{plata(mayor[1].monto)}</span>
                <span className="num">{Math.round((mayor[1].monto / total) * 100)} %</span>
              </div>
              <div className="meter meter-gris" aria-hidden="true">
                <div style={{ width: `${(mayor[1].monto / total) * 100}%` }} />
              </div>
            </>
          )}
        </section>
      </div>

      <div className="caja-lista-y-detalle">
        <div className="caja-lista">
          <div className="chips caja-chips" role="group" aria-label="Categoría">
            <button
              type="button"
              className={`chip${cat === null ? ' is-on' : ''}`}
              aria-pressed={cat === null}
              onClick={() => setCat(null)}
            >
              <span className="num">{vivos.length}</span>
              <span>Todas</span>
            </button>
            {categorias.map((c) => (
              <button
                key={c}
                type="button"
                className={`chip${cat === c ? ' is-on' : ''}`}
                aria-pressed={cat === c}
                onClick={() => setCat(cat === c ? null : c)}
              >
                <span className="num">{porCat.get(c)?.n ?? 0}</span>
                <span>{c}</span>
              </button>
            ))}
          </div>
          <div className="caja-tabla">
            <div className="caja-tabla-head caja-cols-gastos" aria-hidden="true">
              <span>Fecha</span>
              <span>Descripción</span>
              <span>Categoría</span>
              <span>Medio</span>
              <span>Cargado por</span>
              <span className="a-der">Monto</span>
              <span />
            </div>
            {visibles.map((g) => (
              <div key={g.id} className={`caja-tabla-fila caja-cols-gastos is-estatica${g.anulado ? ' is-anulado' : ''}`}>
                <span className="caja-fecha">
                  <small>{fmtDia(g.fecha, today)}</small>
                  <span className="num">{dayKey(g.creado) === g.fecha ? fmtTime(g.creado) : ''}</span>
                </span>
                <span className="caja-desc">
                  <span className="row-title">{g.descripcion}</span>
                  <button
                    type="button"
                    className={`icon-btn caja-foto${g.comprobante ? ' is-on' : ''}`}
                    aria-label={`${g.comprobante ? 'Ver' : 'Agregar'} comprobante: ${g.descripcion}`}
                    title={g.comprobante ? 'Ver comprobante' : 'Agregar comprobante'}
                    onClick={() => setConFoto(g.id)}
                  >
                    {g.comprobante ? <IconReceipt size={18} sw={2.4} /> : <IconCamera size={18} sw={2.2} />}
                  </button>
                </span>
                <span>
                  <span className="tag">{g.categoria}</span>
                </span>
                <span className="is-suave">{METHODS[g.method].short}</span>
                <span className="is-suave ellipsis">{quien(g.por)}</span>
                <span className="num a-der caja-monto">{plata(g.monto)}</span>
                <span className="caja-anular">
                  {g.anulado ? (
                    <MotivoAnulado a={g.anulado} quien={quien} />
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-chico"
                      aria-label={`Anular gasto: ${g.descripcion}`}
                      onClick={() =>
                        setAnulando({
                          tipo: 'gasto',
                          id: g.id,
                          detalle: `${g.descripcion} · ${g.categoria} · ${fmtMoney(g.monto)}`,
                          compraProductos: g.categoria === 'Compra de productos',
                        })
                      }
                    >
                      <IconBan size={16} sw={2.2} />
                      Anular
                    </button>
                  )}
                </span>
              </div>
            ))}
            {!visibles.length && (
              <div className="empty">{cat ? `No hay gastos de ${cat} en este período` : 'No hay gastos en este período'}</div>
            )}
          </div>
          <button type="button" className="btn btn-ghost caja-mas" onClick={() => abrirGasto('gasto')}>
            <IconPlus size={18} sw={2.4} />
            Registrar gasto
          </button>
        </div>

        <aside className="card caja-retiros" aria-label="Retiros de efectivo">
          <div className="tile-label">
            <IconArrowUp size={18} sw={2.2} />
            <span>Retiros de efectivo</span>
            <span className="num tile-actions">{plata(retirado)}</span>
          </div>
          <span className="caja-kpi-nota">No son gastos: solo bajan el efectivo de la caja.</span>
          <ul className="rows">
            {d.retiros.map((r) => (
              <li key={r.id} className="row caja-mov">
                <span className="caja-fecha">
                  <small>{fmtDia(dayKey(r.at), today)}</small>
                  <span className="num">{fmtTime(r.at)}</span>
                </span>
                <span className="row-main">
                  <span className={`row-title ellipsis${r.anulado ? ' is-tachado' : ''}`}>{r.motivo}</span>
                  <span className="row-sub">Retiró {r.quien}</span>
                  {r.anulado && <MotivoAnulado a={r.anulado} quien={quien} />}
                </span>
                <span className={`num caja-monto${r.anulado ? ' is-tachado' : ''}`}>−{plata(r.monto)}</span>
                {!r.anulado && (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Anular retiro: ${r.motivo}`}
                    title="Anular retiro"
                    onClick={() =>
                      setAnulando({
                        tipo: 'retiro',
                        id: r.id,
                        detalle: `${r.motivo} · retiró ${r.quien} · ${fmtMoney(r.monto)}`,
                        compraProductos: false,
                      })
                    }
                  >
                    <IconBan size={18} sw={2.2} />
                  </button>
                )}
              </li>
            ))}
            {!d.retiros.length && <li className="empty">Sin retiros en este período</li>}
          </ul>
          <button type="button" className="btn btn-s" onClick={() => abrirGasto('retiro')}>
            <IconArrowUp size={18} sw={2.2} />
            Registrar retiro
          </button>
        </aside>
      </div>

      {gastoConFoto && (
        <Modal title="Comprobante del gasto" onClose={() => setConFoto(null)}>
          <div className="modal-form">
            <span className="row-sub">
              {gastoConFoto.descripcion} · {fmtMoney(gastoConFoto.monto)}
            </span>
            <Comprobante
              ruta={gastoConFoto.comprobante}
              ocupado={subiendo}
              onElegir={(f) => void cambiarFoto(gastoConFoto.id, f)}
              onQuitar={() => void cambiarFoto(gastoConFoto.id, null)}
            />
          </div>
        </Modal>
      )}

      {anulando && (
        <AnularMovimientoModal
          tipo={anulando.tipo}
          id={anulando.id}
          detalle={anulando.detalle}
          compraProductos={anulando.compraProductos}
          onClose={() => setAnulando(null)}
          onDone={(msg) => {
            setAnulando(null);
            toast(msg);
            void recargar();
          }}
        />
      )}
    </>
  );
}
