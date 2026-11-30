import { createContext, type RefObject } from 'react';

/** Hay un descanso corriendo: las hojas no usan aria-modal, así la barra del descanso sigue accesible (la provee Workout). */
export const DescansoActivoContext = createContext(false);

/** Quién tenía el foco justo antes de abrir la hoja (Workout lo guarda antes de aplicar `inert`). La hoja lo recupera al cerrar. */
export const FocoPrevioContext = createContext<RefObject<HTMLElement | null> | null>(null);

/** Controles que pueden tomar el foco dentro de una hoja. */
export const FOCUSABLES = 'button:not([disabled]), input:not([disabled]), select, textarea, a[href], [tabindex]:not([tabindex="-1"])';
