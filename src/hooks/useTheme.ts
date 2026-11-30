import { useSyncExternalStore } from 'react';

export type Mode = 'dark' | 'light';
const KEY = 'gymaccess.mode';

function read(): Mode {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

// Un solo estado para toda la app: todos los botones de tema muestran lo mismo.
let mode: Mode = read();
const listeners = new Set<() => void>();

function apply(next: Mode, persist: boolean) {
  const root = document.documentElement;
  // Sin transiciones durante el cambio: evita botones "a mitad de color".
  root.classList.add('no-anim');
  root.dataset.mode = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#0B0B0B' : '#F4F4F1');
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-anim')));
  mode = next;
  if (persist) {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* sin almacenamiento: vale solo para esta pestaña */
    }
  }
  listeners.forEach((l) => l());
}

export function initTheme() {
  document.documentElement.dataset.mode = mode;
  // Otra pestaña cambió el tema → seguirla.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) apply(e.newValue === 'light' ? 'light' : 'dark', false);
  });
}

type Origin = { x: number; y: number };

/** Cambia de tema. Con `origin`, el nuevo tono se expande en círculo desde ese punto (si el navegador lo permite). */
export function toggleTheme(origin?: Origin) {
  const next: Mode = mode === 'dark' ? 'light' : 'dark';
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!origin || reduce || !doc.startViewTransition) return apply(next, true);
  const { x, y } = origin;
  // Radio hasta la esquina más lejana: el círculo termina cubriendo toda la pantalla.
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  try {
    const t = doc.startViewTransition(() => apply(next, true));
    t.ready
      .then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 650, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
        ),
      )
      .catch(() => undefined);
  } catch {
    apply(next, true);
  }
}

export function useTheme() {
  const m = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => mode,
  );
  return { mode: m, toggle: toggleTheme };
}
