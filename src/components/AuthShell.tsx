import type { CSSProperties, ReactNode } from 'react';
import './authshell.css';

type Variant = 'alumno' | 'personal';

/** Tres palabras que se iluminan una por una (header animado, solo en pantallas anchas). */
const WORDS: Record<Variant, [string, string, string]> = {
  alumno: ['Entrená.', 'Registrá.', 'Progresá.'],
  personal: ['Alumnos.', 'Cuotas.', 'Rutinas.'],
};

/**
 * Marco del ingreso (alumno y personal): un solo fondo en toda la pantalla, minimalista y con un movimiento muy suave,
 * un header animado arriba de la tarjeta (solo en PC) y la tarjeta de ingreso centrada.
 */
export function AuthShell({ variant, children }: { variant: Variant; children: ReactNode }) {
  return (
    <main className={`auth auth-${variant}`}>
      <div className="st st-login auth-form">
        <header className="auth-hero" aria-hidden="true">
          <h2 className="auth-words">
            {WORDS[variant].map((w, i) => (
              <span key={w} style={{ '--i': i } as CSSProperties}>
                {w}
              </span>
            ))}
          </h2>
          <svg
            className="auth-pulse"
            viewBox="0 0 200 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path className="auth-pulse-base" d="M2 16h58l9-11 11 22 10-17 7 6h104" />
            <path className="auth-pulse-run" d="M2 16h58l9-11 11 22 10-17 7 6h104" pathLength="100" />
          </svg>
        </header>
        {children}
      </div>
    </main>
  );
}
