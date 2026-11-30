import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  IconCash,
  IconChevronRight,
  IconHistory,
  IconHourglass,
  IconLayers,
  IconLock,
  IconPackage,
  IconReceipt,
  IconTrend,
  IconUnlock,
} from '../../../components/Icons';
import { useStore } from '../../../data/store';
import { METHODS, PLANS, type MethodId } from '../../../data/types';
import { sinDni } from '../../../lib/pagos';
import { evolucion, filasDeCobros, fmtCorta, resumenPeriodo } from '../../../lib/caja';
import { dayKey, fmtTime, startOfDayMs } from '../../../lib/dates';
import { useCaja } from './contexto';
import { Evolucion } from './Evolucion';

const COLOR_MEDIO: Record<MethodId, string> = { efectivo: 'var(--yLinea)', transferencia: 'var(--tx2)', mercadopago: 'var(--caja-seg3)' };

export default function Resumen() {
  const { periodo, datos, plata, abrirCierre } = useCaja();
  const { byDni, today } = useStore();
  const d = datos!;
  const desdeMs = startOfDayMs(periodo.desde);

  const r = useMemo(() => resumenPeriodo(d.cobros, d.pagos, d.gastos, desdeMs), [d, desdeMs]);
  const barras = useMemo(() => evolucion(periodo, d.pagos, d.gastos, today), [periodo, d, today]);
  const pendiente = d.deudas.reduce((s, x) => s + x.saldo, 0);
  const alumnosQueDeben = new Set(d.deudas.map((x) => x.dni)).size;
  const pct = r.generado > 0 ? Math.round((r.cobrado / r.generado) * 100) : 0;
  const gastosVivos = useMemo(() => d.gastos.filter((g) => !g.anulado), [d.gastos]);
  const mayorGasto = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of gastosVivos) m.set(g.categoria, (m.get(g.categoria) ?? 0) + g.monto);
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  }, [gastosVivos]);

  // Últimos movimientos: cobros (por su último pago del período) y gastos, del más nuevo al más viejo.
  const ultimos = useMemo(() => {
    const cobros = filasDeCobros(d.cobros, d.pagos, (p) => PLANS[p].short, d.cobrosAnteriores)
      .filter((f) => f.estado !== 'anulado')
      .map((f) => ({ tipo: 'cobro' as const, at: f.ultimoAt, f }));
    const gastos = gastosVivos.map((g) => ({ tipo: 'gasto' as const, at: g.creado, g }));
    return [...cobros, ...gastos].sort((a, b) => b.at - a.at).slice(0, 5);
  }, [d, gastosVivos]);

  const hoy = d.hoy;
  const abierta = Boolean(hoy.abiertaEn) && !hoy.cerradaEn;

  return (
    <>
      <div className="caja-kpis">
        <section className="card caja-kpi">
          <div className="tile-label">
            <IconCash size={18} sw={2.2} />
            <span>Cobrado</span>
          </div>
          <span className="num caja-cifra">{plata(r.cobrado)}</span>
          <div className="caja-kpi-sub">
            <span>de {plata(r.generado)} generado</span>
            <span className="num">{pct} %</span>
          </div>
          <div className="meter" aria-hidden="true">
            <div style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
          {r.deudasAnteriores > 0 && <span className="caja-kpi-nota">Incluye {plata(r.deudasAnteriores)} de deudas anteriores</span>}
        </section>

        <Link
          to="/admin/caja/pendientes"
          className="card caja-kpi caja-kpi-link"
          aria-label={`Pendiente: ${plata(pendiente)}. Ver pendientes`}
        >
          <div className="tile-label">
            <IconHourglass size={18} sw={2.2} />
            <span>Pendiente</span>
            <IconChevronRight size={18} sw={2.4} className="caja-kpi-flecha" />
          </div>
          <span className={`num caja-cifra${pendiente > 0 ? ' cobro-rojo' : ''}`}>{plata(pendiente)}</span>
          <span className="caja-kpi-fuerte">
            {alumnosQueDeben === 0 ? 'Nadie debe' : alumnosQueDeben === 1 ? '1 alumno debe' : `${alumnosQueDeben} alumnos deben`}
          </span>
          <span className="caja-kpi-nota">Todo lo adeudado a hoy, sin importar el período</span>
        </Link>

        <section className="card caja-kpi">
          <div className="tile-label">
            <IconReceipt size={18} sw={2.2} />
            <span>Gastos</span>
          </div>
          <span className="num caja-cifra">{plata(r.gastos)}</span>
          <span className="caja-kpi-fuerte">{gastosVivos.length === 1 ? '1 gasto' : `${gastosVivos.length} gastos`}</span>
          {mayorGasto && (
            <span className="caja-kpi-nota">
              El mayor: {mayorGasto[0]}, {plata(mayorGasto[1])}
            </span>
          )}
        </section>

        <section className="card caja-kpi">
          <div className="tile-label">
            <IconTrend size={18} sw={2.2} />
            <span>Resultado</span>
          </div>
          <span className="num caja-cifra">{plata(r.resultado)}</span>
          <span className="caja-kpi-fuerte">Cobrado − Gastos</span>
        </section>
      </div>

      <div className="caja-fila">
        <section className="card caja-medios">
          <div className="tile-label">
            <IconLayers size={18} sw={2.2} />
            <span>Medios de pago</span>
            <span className="tile-actions">{r.pagos === 1 ? '1 pago' : `${r.pagos} pagos`}</span>
          </div>
          {r.cobrado > 0 ? (
            <>
              <div
                className="caja-apilada"
                role="img"
                aria-label={r.medios.map((m) => `${METHODS[m.method].label} ${Math.round((m.amount / r.cobrado) * 100)} %`).join(', ')}
              >
                {r.medios
                  .filter((m) => m.amount > 0)
                  .map((m) => (
                    <div key={m.method} style={{ flexGrow: m.amount, background: COLOR_MEDIO[m.method] }} />
                  ))}
              </div>
              <ul className="caja-leyenda">
                {r.medios.map((m) => (
                  <li key={m.method}>
                    <span className="caja-cuadrito" style={{ background: COLOR_MEDIO[m.method] }} aria-hidden="true" />
                    <span className="row-main">
                      <span className="row-title">{METHODS[m.method].label}</span>
                      <span className="row-sub">
                        {m.count === 1 ? '1 pago' : `${m.count} pagos`} · {Math.round((m.amount / r.cobrado) * 100)} %
                      </span>
                    </span>
                    <span className="num">{plata(m.amount)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="empty">No entró plata en este período</div>
          )}
        </section>

        <Evolucion key={`${periodo.desde}-${periodo.hasta}`} barras={barras} today={today} plata={plata} />
      </div>

      <div className="caja-fila">
        <section className="card caja-ultimos">
          <div className="tile-label">
            <IconHistory size={18} sw={2.2} />
            <span>Últimos movimientos</span>
            <Link to="/admin/caja/cobros" className="tile-actions link-btn">
              Ver cobros
              <IconChevronRight size={16} sw={2.6} />
            </Link>
          </div>
          <ul className="rows">
            {ultimos.map((u) =>
              u.tipo === 'cobro' ? (
                <li key={u.f.id} className="row caja-mov">
                  <span className="num caja-hora">{fmtTime(u.at)}</span>
                  <span className="dot" style={{ width: 36, height: 36, background: 'var(--s2)', color: 'var(--tx2)' }}>
                    {u.f.dni ? <IconCash size={17} sw={2.2} /> : <IconPackage size={17} sw={2.2} />}
                  </span>
                  <span className="row-main">
                    <span className="row-title ellipsis">{u.f.dni ? (byDni.get(u.f.dni)?.name ?? u.f.dni) : sinDni(u.f.esMembresia)}</span>
                    <span className="row-sub ellipsis">
                      {u.f.deudaAnterior && `Deuda del ${fmtCorta(dayKey(u.f.at))} · `}
                      {u.f.concepto} · {u.f.medios.map((m) => METHODS[m].short).join(' + ') || 'sin pago'}
                    </span>
                  </span>
                  {u.f.debe > 0 && <span className="tag tag-no">Debe {plata(u.f.debe)}</span>}
                  <span className="num caja-monto">{plata(u.f.pagadoPeriodo)}</span>
                </li>
              ) : (
                <li key={u.g.id} className="row caja-mov">
                  <span className="num caja-hora">{fmtTime(u.at)}</span>
                  <span className="dot" style={{ width: 36, height: 36, background: 'var(--s2)', color: 'var(--tx2)' }}>
                    <IconReceipt size={17} sw={2.2} />
                  </span>
                  <span className="row-main">
                    <span className="row-title ellipsis">{u.g.descripcion}</span>
                    <span className="row-sub">Gasto · {METHODS[u.g.method].short}</span>
                  </span>
                  <span className="tag">Gasto</span>
                  <span className="num caja-monto">−{plata(u.g.monto)}</span>
                </li>
              ),
            )}
            {!ultimos.length && <li className="empty">Todavía no hay movimientos en este período</li>}
          </ul>
        </section>

        <section className="card caja-hoy">
          <div className="tile-label">
            {abierta ? <IconUnlock size={18} sw={2.2} /> : <IconLock size={18} sw={2.2} />}
            <span>Caja de hoy</span>
            <span className={`tag tile-actions${abierta ? ' tag-ok' : ''}`}>
              {abierta ? 'Abierta' : hoy.cerradaEn ? 'Cerrada' : 'Sin abrir'}
            </span>
          </div>
          <span className="caja-kpi-nota">Efectivo esperado</span>
          <span className="num caja-cifra">{plata(hoy.esperado)}</span>
          <dl className="caja-desglose">
            <div>
              <dt>Fondo inicial</dt>
              <dd className="num">{plata(hoy.fondo)}</dd>
            </div>
            <div>
              <dt>Cobros en efectivo</dt>
              <dd className="num">{hoy.efCobros ? `+${plata(hoy.efCobros)}` : plata(0)}</dd>
            </div>
            <div>
              <dt>Gastos en efectivo</dt>
              <dd className="num">{hoy.efGastos ? `−${plata(hoy.efGastos)}` : plata(0)}</dd>
            </div>
            <div>
              <dt>Retiros</dt>
              <dd className="num">{hoy.retiros ? `−${plata(hoy.retiros)}` : plata(0)}</dd>
            </div>
          </dl>
          {hoy.abiertaEn && (
            <span className="caja-kpi-nota">
              Abierta a las {fmtTime(hoy.abiertaEn)}
              {hoy.abiertaPor ? ` por ${hoy.abiertaPor}` : ''}
            </span>
          )}
          {!hoy.cerradaEn && (
            <button type="button" className="btn btn-s" onClick={() => abrirCierre(today)}>
              <IconLock size={18} sw={2.2} />
              Cerrar caja
            </button>
          )}
        </section>
      </div>
    </>
  );
}
