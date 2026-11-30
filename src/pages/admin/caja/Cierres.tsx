import { IconAlert, IconCheck, IconLock, IconPlus, IconUnlock } from '../../../components/Icons';
import { useStore } from '../../../data/store';
import type { Cierre } from '../../../data/caja';
import { delDia, diferencia, elDia, fmtDia, plural } from '../../../lib/caja';
import { dayKey, diaSemana, fmtTime } from '../../../lib/dates';
import { useCaja } from './contexto';

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
/** Día sin fila en `cajas`: hoy sin abrir, o un día anterior con movimientos de efectivo y sin cierre. */
const sinFila = (dia: string): Cierre => ({
  dia,
  fondo: 0,
  abierta: false,
  cerradaEn: null,
  cerradaPor: null,
  esperado: null,
  contado: null,
  observacion: null,
  reaperturas: [],
});

/** Historial de cierres diarios del período: esperado, contado, diferencia, quién cerró y observación. */
export default function Cierres() {
  const { periodo, datos, plata, quien, abrirCierre, abrirReapertura } = useCaja();
  const { today } = useStore();
  const d = datos!;
  const enPeriodo = d.cierres.filter((c) => c.dia >= periodo.desde && c.dia <= periodo.hasta);
  const cerrados = enPeriodo.filter((c) => c.cerradaEn && c.esperado !== null && c.contado !== null);
  const difs = cerrados.map((c) => diferencia(c.esperado!, c.contado!));
  const faltante = difs.filter((x) => x.tipo === 'falta').reduce((s, x) => s + x.monto, 0);
  const sobrante = difs.filter((x) => x.tipo === 'sobra').reduce((s, x) => s + x.monto, 0);
  const cuadran = difs.filter((x) => x.tipo === 'cuadra').length;
  const conFila = new Set(enPeriodo.map((c) => c.dia));
  // Hoy aunque no se haya abierto (es la que se va a cerrar) y los días con efectivo que nunca tuvieron caja.
  const faltantes = [today, ...d.diasSinCerrar.map((x) => x.dia)].filter(
    (dia) => dia >= periodo.desde && dia <= periodo.hasta && !conFila.has(dia),
  );
  const filas = [...enPeriodo, ...faltantes.map(sinFila)].sort((a, b) => b.dia.localeCompare(a.dia));
  const esperadoPendiente = new Map(d.diasSinCerrar.map((x) => [x.dia, x.esperado]));

  return (
    <>
      <div className="caja-kpis caja-kpis-3">
        <section className="card caja-kpi">
          <div className="tile-label">
            <IconCheck size={18} sw={2.4} />
            <span>Cierres que cuadraron</span>
          </div>
          <span className="num caja-cifra">
            {cuadran} de {cerrados.length}
          </span>
          <span className="caja-kpi-nota">Cajas cerradas en el período</span>
        </section>
        <section className="card caja-kpi">
          <div className="tile-label">
            <IconAlert size={18} sw={2.2} />
            <span>Faltante</span>
          </div>
          <span className={`num caja-cifra${faltante ? ' cobro-rojo' : ''}`}>{plata(faltante)}</span>
          <span className="caja-kpi-nota">{plural(difs.filter((x) => x.tipo === 'falta').length, 'cierre', 'cierres')} con faltante</span>
        </section>
        <section className="card caja-kpi">
          <div className="tile-label">
            <IconPlus size={18} sw={2.4} />
            <span>Sobrante</span>
          </div>
          <span className="num caja-cifra">{plata(sobrante)}</span>
          <span className="caja-kpi-nota">{plural(difs.filter((x) => x.tipo === 'sobra').length, 'cierre', 'cierres')} con sobrante</span>
        </section>
      </div>

      <div className="caja-tabla">
        <div className="caja-tabla-head caja-cols-cierres" aria-hidden="true">
          <span>Fecha</span>
          <span className="a-der">Efectivo esperado</span>
          <span className="a-der">Contado</span>
          <span>Diferencia</span>
          <span>Cerró</span>
          <span>Observación</span>
        </div>
        {filas.map((c) => {
          const cerrada = Boolean(c.cerradaEn) && c.esperado !== null && c.contado !== null;
          const dif = cerrada ? diferencia(c.esperado!, c.contado!) : null;
          const esHoy = c.dia === today;
          const esperado = c.esperado ?? (esHoy ? d.hoy.esperado : esperadoPendiente.get(c.dia));
          return (
            <div key={c.dia} className="caja-tabla-fila caja-cols-cierres is-estatica">
              <span className="caja-fecha">
                <span className="row-title">{fmtDia(c.dia, today)}</span>
                <small>
                  {DIAS[diaSemana(c.dia)]} {c.dia.slice(8, 10)}/{c.dia.slice(5, 7)}
                </small>
              </span>
              <span className="num a-der caja-monto" data-label="Esperado">
                {esperado !== undefined ? plata(esperado) : '—'}
              </span>
              <span className="num a-der caja-monto" data-label="Contado">
                {c.contado !== null ? plata(c.contado) : '—'}
              </span>
              <span>
                {dif ? (
                  dif.tipo === 'cuadra' ? (
                    <span className="tag tag-ok">
                      <IconCheck size={14} sw={2.8} />
                      Cuadra
                    </span>
                  ) : dif.tipo === 'falta' ? (
                    <span className="tag tag-no">Falta {plata(dif.monto)}</span>
                  ) : (
                    <span className="tag">Sobra {plata(dif.monto)}</span>
                  )
                ) : esHoy ? (
                  <span className={`tag${c.abierta ? ' tag-ok' : ''}`}>
                    {c.abierta ? <IconUnlock size={14} sw={2.6} /> : null}
                    {c.abierta ? 'Abierta' : 'Sin abrir'}
                  </span>
                ) : (
                  <span className="tag tag-y">Sin cerrar</span>
                )}
              </span>
              <span className="is-suave ellipsis">{cerrada ? quien(c.cerradaPor) : '—'}</span>
              <span className="caja-obs">
                {cerrada ? (
                  <>
                    <span className={c.observacion ? '' : 'is-suave'}>{c.observacion ?? 'Sin observación'}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-chico"
                      onClick={() => abrirReapertura(c.dia)}
                      aria-label={`Reabrir la caja ${delDia(c.dia, today)}`}
                    >
                      <IconUnlock size={16} sw={2.4} />
                      Reabrir
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn btn-s btn-chico" onClick={() => abrirCierre(c.dia)}>
                    <IconLock size={16} sw={2.4} />
                    {esHoy ? 'Cerrar caja' : 'Cerrar ahora'}
                  </button>
                )}
                {c.reaperturas.map((r) => (
                  <small key={r.at} className="caja-reapertura">
                    <b>
                      Reabierta {elDia(dayKey(r.at), today)} a las {fmtTime(r.at)} · {quien(r.por)}
                    </b>
                    <span>{r.motivo}</span>
                    {r.esperado !== null && r.contado !== null && (
                      <span>
                        Cierre anterior: esperado {plata(r.esperado)}, contado {plata(r.contado)}
                      </span>
                    )}
                  </small>
                ))}
              </span>
            </div>
          );
        })}
        {!filas.length && <div className="empty">No hay cajas en este período</div>}
      </div>
    </>
  );
}
