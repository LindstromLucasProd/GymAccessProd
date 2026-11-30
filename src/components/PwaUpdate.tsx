import { useRegisterSW } from 'virtual:pwa-register/react';

/** Cada cuánto busca una versión nueva mientras la app está abierta (puede quedar abierta días en el celular). */
const CHECK_EVERY = 60 * 60 * 1000;

/**
 * Registra el service worker y, cuando se publicó una versión nueva, muestra "Actualizar".
 * No se aplica sola para no recargar en medio de algo (el entrenamiento en curso igual se conserva).
 */
export function PwaUpdate() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => reg.update().catch(() => {}), CHECK_EVERY);
    },
  });

  if (!needRefresh) return null;
  return (
    <div className="pwa-update" role="status">
      <span>Hay una versión nueva de la app</span>
      <button className="btn btn-y" onClick={() => updateServiceWorker(true)}>
        Actualizar
      </button>
      <button className="btn btn-s" onClick={() => setNeedRefresh(false)} aria-label="Ahora no">
        Después
      </button>
    </div>
  );
}
