import type { ReactNode } from 'react';

/**
 * Tarjeta de ingreso (alumno y personal): encabezado con título, descripción y un enlace a un costado,
 * contenido (formulario) y pie con los botones. Misma estructura que la tarjeta de inicio de sesión de shadcn/ui,
 * pero con los estilos de la app (sin Tailwind).
 */
export function AuthCard({
  title,
  description,
  action,
  footer,
  className = '',
  children,
}: {
  title: string;
  description: ReactNode;
  /** Enlace chico arriba a la derecha (ej.: "Personal"). */
  action?: ReactNode;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`auth-card ${className}`.trim()}>
      <header className="auth-card-head">
        <h1 className="auth-card-title">{title}</h1>
        <p className="auth-card-desc">{description}</p>
        {action && <div className="auth-card-action">{action}</div>}
      </header>
      <div className="auth-card-body">{children}</div>
      {footer && <footer className="auth-card-foot">{footer}</footer>}
    </section>
  );
}
