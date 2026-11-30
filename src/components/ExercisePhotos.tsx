import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ExercisePhotos } from '../data/types';
import { NOMBRE_LADO, fotosDe, urlFoto } from '../lib/fotos';
import { IconChevronDown, IconChevronUp, IconEye, IconX } from './Icons';

/**
 * "Ver ejercicio" (pantalla de entrenamiento): una opción chica que, al tocarla, muestra las dos fotos
 * (inicio y final del movimiento) una al lado de la otra. Tocar una foto la abre en grande.
 * No aparece si el ejercicio no tiene fotos.
 */
export function ExerciseViewer({ name, photos }: { name: string; photos?: ExercisePhotos }) {
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  // Estable: la pantalla de entrenamiento se redibuja 4 veces por segundo y el visor no tiene que rearmarse.
  const cerrar = useCallback(() => setZoom(false), []);
  const fotos = fotosDe(photos);
  if (!fotos.length) return null;
  return (
    <div className="viewer">
      <button type="button" className="viewer-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <IconEye size={18} sw={2.2} />
        <span>Ver ejercicio</span>
        {open ? <IconChevronUp size={16} sw={2.6} /> : <IconChevronDown size={16} sw={2.6} />}
      </button>
      {open && (
        <div className="viewer-grid">
          {fotos.map((f) => (
            <button
              key={f.lado}
              type="button"
              className="viewer-ph"
              onClick={() => setZoom(true)}
              aria-label={`Ampliar la foto de ${NOMBRE_LADO[f.lado].toLowerCase()} del movimiento`}
            >
              <img
                src={urlFoto(f.ruta)}
                alt={`${name}: ${NOMBRE_LADO[f.lado].toLowerCase()} del movimiento`}
                decoding="async"
                crossOrigin="anonymous"
              />
              <span>{NOMBRE_LADO[f.lado]}</span>
            </button>
          ))}
        </div>
      )}
      {zoom && <Lightbox name={name} fotos={fotos} onClose={cerrar} />}
    </div>
  );
}

/** Foto(s) a pantalla completa: inicio y final del recorrido, una debajo de la otra (o lado a lado si hay lugar). */
function Lightbox({ name, fotos, onClose }: { name: string; fotos: ReturnType<typeof fotosDe>; onClose: () => void }) {
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    boton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      // El único control es "Cerrar": el foco no sale del visor.
      if (e.key === 'Tab') {
        e.preventDefault();
        boton.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      antes?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div className="lb" role="dialog" aria-modal="true" aria-label={`Fotos de ${name}`}>
      <div className="lb-head">
        <h2 className="ellipsis">{name}</h2>
        <button ref={boton} className="lb-close" onClick={onClose} aria-label="Cerrar">
          <IconX size={22} sw={2.4} />
        </button>
      </div>
      <div className="lb-grid" onClick={onClose}>
        {fotos.map((f) => (
          <figure key={f.lado}>
            <img
              src={urlFoto(f.ruta)}
              alt={`${name}: ${NOMBRE_LADO[f.lado].toLowerCase()} del recorrido`}
              crossOrigin="anonymous"
              decoding="async"
            />
            {fotos.length > 1 && <figcaption>{NOMBRE_LADO[f.lado]}</figcaption>}
          </figure>
        ))}
      </div>
    </div>,
    document.body,
  );
}
