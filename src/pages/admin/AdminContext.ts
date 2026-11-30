import { createContext, useContext } from 'react';

/** Acciones del panel. Viven aparte de AdminLayout para que el editor de rutinas del alumno no arrastre el panel a su descarga. */
export type AdminActions = {
  /** «Registrar cobro» con el alumno ya elegido (desde su ficha, una lista o Pendientes). */
  openPayment: (dni?: string) => void;
  /** Cobrar una deuda puntual: abre sin cuota, con esa deuda incluida y su saldo como total. */
  openDeuda: (dni: string, cobroId: string) => void;
  /** «Registrar cobro» general: buscar alumno, venta sin alumno o alumno nuevo. */
  openCobro: () => void;
  /** Alta de un alumno nuevo (con su primer pago): abre el formulario directo, sin preguntar. */
  openAlta: (dni?: string) => void;
  /** `error`: se muestra en rojo (no con el tilde de "listo"). */
  toast: (msg: string, error?: boolean) => void;
  /** Cambia cada vez que se cobra o se da un alta: la Caja y Productos se vuelven a cargar. */
  cambios: number;
  /** Avisa que algo cambió fuera del cobro (por ejemplo un gasto desde el Inicio): vuelve a cargar la Caja y Productos. */
  refrescar: () => void;
  /** Una pantalla con algo que no se puede recuperar (los códigos de activación recién generados) pide confirmar antes de salir. `null` lo libera. */
  protegerSalida: (mensaje: string | null) => void;
  /** Todo lo que saca de la pantalla (menú, cerrar sesión, «volver», alta) pasa por acá: sin protección ejecuta `accion` y listo. */
  pedirSalida: (accion: () => void) => void;
};

export const AdminCtx = createContext<AdminActions | null>(null);
export const useAdmin = () => useContext(AdminCtx)!;
/** Igual que `pedirSalida`, pero también sirve fuera del panel (ahí no hay nada que proteger y ejecuta la acción). */
export const useSalida = () => useContext(AdminCtx)?.pedirSalida ?? ((accion: () => void) => accion());
