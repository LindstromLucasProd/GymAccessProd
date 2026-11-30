import { useEffect, useMemo } from 'react';
import { useAuth } from '../data/auth';
import { useStore } from '../data/store';
import { useDatosCaja } from '../data/caja';
import { periodoDe } from '../lib/caja';
import { fmtMoney } from '../lib/format';
import { crearDatos } from '../lib/widgetDatos';
import { useAdmin } from '../pages/admin/AdminContext';
import { useActividad } from './useActividad';
import { useNow } from './useNow';

/**
 * Los datos reales que muestran los widgets del Inicio (y su vista previa en el editor).
 * `caja` es el estado de lo que viene de Caja: sin permiso (solo el administrador la ve) no se pide nada.
 */
export function useDatosInicio(ocultos: boolean) {
  const { db, today, prices } = useStore();
  const { role } = useAuth();
  const { cambios } = useAdmin();
  const now = useNow(15000);
  const { count: entrenando, people: gente } = useActividad({ ms: 10000, list: true });
  const nowMs = now.getTime();
  const permisoCaja = role === 'admin';
  // Cobros, ventas y gastos de hoy (Caja): se recargan cuando alguien cobra o gasta (`cambios`).
  const periodoHoy = useMemo(() => periodoDe('hoy', today), [today]);
  const { datos: caja, error, cargando, recargar, recargarSilencioso } = useDatosCaja(periodoHoy, today, cambios, permisoCaja);
  // Además, cada 15 s con la pestaña a la vista y sin pasar a «cargando» (no parpadea).
  useEffect(() => {
    if (!permisoCaja) return;
    const t = setInterval(() => {
      if (!document.hidden) void recargarSilencioso();
    }, 15000);
    return () => clearInterval(t);
  }, [permisoCaja, recargarSilencioso]);
  const cajaInicio = useMemo(
    () => (caja ? { cobros: caja.cobros, cobrosAnteriores: caja.cobrosAnteriores, pagos: caja.pagos, gastos: caja.gastos } : null),
    [caja],
  );

  const datos = useMemo(
    () =>
      crearDatos({
        members: db.members,
        bajas: db.bajas,
        entries: db.entries,
        payments: db.payments,
        today,
        nowMs,
        precios: prices,
        entrenando,
        gente,
        workouts: db.workouts,
        caja: cajaInicio,
        plata: (n) => (ocultos ? '$ •••••' : fmtMoney(n)),
      }),
    [db.members, db.bajas, db.entries, db.payments, db.workouts, today, nowMs, prices, entrenando, gente, cajaInicio, ocultos],
  );

  return {
    datos,
    caja: {
      permiso: permisoCaja,
      cargando,
      /** Falló la última carga (si hay datos anteriores se siguen mostrando, con el aviso). */
      error: permisoCaja ? error : null,
      /** Ya llegaron los datos de Caja alguna vez (hasta entonces no se muestran sus cifras). */
      cargada: caja !== null,
      recargar,
      /** Efectivo que debería haber en la caja hoy (lo pide el formulario de gastos). */
      efectivo: caja?.hoy.esperado ?? 0,
    },
  };
}
