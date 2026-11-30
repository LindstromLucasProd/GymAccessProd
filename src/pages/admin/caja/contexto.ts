import { useOutletContext } from 'react-router-dom';
import type { DatosCaja } from '../../../data/caja';
import type { Periodo } from '../../../lib/caja';

/** Lo que el encabezado de la Caja comparte con sus pestañas. */
export type CajaCtx = {
  periodo: Periodo;
  datos: DatosCaja | null;
  cargando: boolean;
  /** Monto para mostrar (respeta «ocultar montos»). */
  plata: (n: number) => string;
  /** Nombre de quien cargó algo (id de usuario → nombre). */
  quien: (id: string | null) => string;
  recargar: () => Promise<void>;
  abrirGasto: (tipo?: 'gasto' | 'retiro') => void;
  abrirCierre: (dia: string) => void;
  abrirReapertura: (dia: string) => void;
};

export const useCaja = () => useOutletContext<CajaCtx>();
