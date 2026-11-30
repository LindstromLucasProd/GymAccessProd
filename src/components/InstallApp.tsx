import { useEffect, useRef, useState } from 'react';
import { useInstall } from '../lib/pwa';
import { IconX } from './Icons';

const KEY = 'gymaccess.instalar.oculto';
const hidden = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

const marcarVista = () => {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* ignorar */
  }
};

/** Invitación a instalar la app: solo la primera vez, y nunca si ya está instalada o el navegador no lo permite. */
export function InstallApp() {
  const { mode, install } = useInstall();
  // Se lee una sola vez: si ya se mostró antes, no vuelve a aparecer.
  const [closed, setClosed] = useState(hidden);
  // Se da por vista recién cuando aparece en pantalla (está al final de Inicio) o al cerrarla.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const obs = new IntersectionObserver(
      (entradas) => {
        if (!entradas.some((e) => e.isIntersecting)) return;
        marcarVista();
        obs.disconnect();
      },
      { threshold: 0.6 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [mode, closed]);
  if (!mode || closed) return null;

  const close = () => {
    setClosed(true);
    marcarVista();
  };

  return (
    <section className="st-install" ref={ref}>
      <img src="/icon-192.png" alt="" width={44} height={44} />
      <div className="st-install-text">
        <b>Instalá la app</b>
        {mode === 'ios' ? (
          <span>
            En Safari tocá <ShareIcon /> <b>Compartir</b> y después <b>Agregar a inicio</b>.
          </span>
        ) : (
          <span>Abrila desde tu pantalla de inicio, como cualquier app.</span>
        )}
      </div>
      {mode === 'prompt' && (
        <button className="btn btn-y" onClick={install}>
          Instalar
        </button>
      )}
      <button className="st-install-close" onClick={close} aria-label="No mostrar más">
        <IconX size={18} sw={2.6} />
      </button>
    </section>
  );
}

/** Ícono de "Compartir" de iOS (cuadrado con flecha hacia arriba). */
export function ShareIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ verticalAlign: '-2px' }}
    >
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}
