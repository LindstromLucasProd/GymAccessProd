// Instalación de la app (PWA). Se importa en main.tsx para escuchar el evento de instalación desde el
// primer momento: Chrome/Edge lo disparan una sola vez, apenas carga la página, antes de que exista la pantalla.
import { useEffect, useState } from 'react';

/** Evento de Chrome/Edge/Android que permite mostrar el diálogo "Instalar app" desde un botón propio. */
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // sin esto el navegador muestra su propio cartel en un momento cualquiera
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

/** true si ya se está usando como app instalada (no en una pestaña del navegador). */
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone/iPad: no hay botón de instalar, se agrega desde Compartir → "Agregar a inicio" (en Safari). */
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export type InstallMode = 'prompt' | 'ios' | null;

/** Cómo se puede instalar en este dispositivo: con botón ('prompt'), con instrucciones ('ios') o no se puede/ya está (null). */
export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  const mode: InstallMode = isStandalone() ? null : deferred ? 'prompt' : isIOS() ? 'ios' : null;

  const install = async () => {
    if (!deferred) return;
    const e = deferred;
    deferred = null; // el evento sirve una sola vez
    await e.prompt();
    await e.userChoice.catch(() => null);
    notify();
  };

  return { mode, install };
}
