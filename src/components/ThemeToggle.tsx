import { useTheme } from '../hooks/useTheme';
import { IconMoon, IconSun } from './Icons';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { mode, toggle } = useTheme();
  const label = mode === 'dark' ? 'Pasar a modo claro' : 'Pasar a modo oscuro';
  return (
    <button
      className={`theme-toggle ${className}`}
      // La animación circular nace desde el centro del botón.
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
      aria-label={label}
      title={label}
    >
      <span key={mode} className="theme-icon">
        {mode === 'dark' ? <IconSun size={24} /> : <IconMoon size={24} />}
      </span>
    </button>
  );
}
