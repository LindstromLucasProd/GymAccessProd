import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { urlFirmada, type Deposito } from '../lib/archivos';
import { initials } from '../lib/format';
import { IconCamera, IconPlus, IconTrash, IconX } from './Icons';
import './archivos.css';

/** Dirección de un archivo privado: undefined mientras se pide, null si no se pudo. */
export function useUrlFirmada(deposito: Deposito, ruta: string | undefined) {
  const [r, setR] = useState<{ ruta: string; url: string | null }>();
  useEffect(() => {
    if (!ruta) return;
    let vivo = true;
    void urlFirmada(deposito, ruta).then((url) => vivo && setR({ ruta, url }));
    return () => {
      vivo = false;
    };
  }, [deposito, ruta]);
  return r && r.ruta === ruta ? r.url : undefined;
}

/** Botón que abre la cámara o la galería. */
function ElegirImagen({
  className,
  label,
  disabled,
  onFile,
  children,
}: {
  className: string;
  label?: string;
  disabled?: boolean;
  onFile: (f: File) => void;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} aria-label={label} disabled={disabled} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ''; // permite volver a elegir el mismo archivo
          if (f) onFile(f);
        }}
      />
    </>
  );
}

/** Imagen en grande, con sus acciones abajo. Va por encima de un modal y Escape la cierra solo a ella. */
function Visor({
  titulo,
  url,
  onClose,
  children,
}: {
  titulo: string;
  url: string | null | undefined;
  onClose: () => void;
  children?: ReactNode;
}) {
  const cerrar = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    cerrar.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      antes?.focus?.();
    };
  }, []);
  return createPortal(
    <div className="visor" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="visor-head">
        <h2 className="ellipsis">{titulo}</h2>
        <button ref={cerrar} type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
          <IconX size={22} sw={2.4} />
        </button>
      </div>
      {url ? <img src={url} alt={titulo} /> : <p className="visor-nota">{url === null ? 'No se pudo cargar la foto' : 'Cargando…'}</p>}
      {children && <div className="visor-acciones">{children}</div>}
    </div>,
    document.body,
  );
}

type Cambios = {
  ocupado: boolean;
  onElegir: (f: File) => void;
  /** Sin esto no se puede quitar. */
  onQuitar?: () => void;
};

function Acciones({ ocupado, onElegir, onQuitar }: Cambios) {
  const [confirmar, setConfirmar] = useState(false);
  return (
    <>
      <ElegirImagen className="btn btn-s" disabled={ocupado} onFile={onElegir}>
        <IconCamera size={18} sw={2.2} />
        {ocupado ? 'Guardando…' : 'Cambiar'}
      </ElegirImagen>
      {onQuitar && (
        <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={() => (confirmar ? onQuitar() : setConfirmar(true))}>
          <IconTrash size={18} sw={2.2} />
          {confirmar ? 'Sí, quitar' : 'Quitar'}
        </button>
      )}
    </>
  );
}

/**
 * Foto del alumno en la ficha. Sin foto muestra las iniciales y al tocar se elige una;
 * con foto, al tocar se ve en grande con «Cambiar» y «Quitar».
 */
export function FotoAlumno({ nombre, ruta, ...cambios }: { nombre: string; ruta: string | undefined } & Cambios) {
  const url = useUrlFirmada('alumnos', ruta);
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    if (!ruta) setAbierta(false);
  }, [ruta]);
  const cara = (
    <>
      {url ? <img src={url} alt="" /> : <span>{initials(nombre)}</span>}
      <i aria-hidden="true">{ruta ? null : <IconCamera size={14} sw={2.4} />}</i>
    </>
  );
  if (!ruta)
    return (
      <ElegirImagen className="foto-alumno" label={`Agregar la foto de ${nombre}`} disabled={cambios.ocupado} onFile={cambios.onElegir}>
        {cara}
      </ElegirImagen>
    );
  return (
    <>
      <button type="button" className="foto-alumno" aria-label={`Ver la foto de ${nombre}`} onClick={() => setAbierta(true)}>
        {cara}
      </button>
      {abierta && (
        <Visor titulo={nombre} url={url} onClose={() => setAbierta(false)}>
          <Acciones {...cambios} />
        </Visor>
      )}
    </>
  );
}

/** Comprobante ya guardado (o el botón para agregarlo). */
export function Comprobante({ ruta, ...cambios }: { ruta: string | undefined } & Cambios) {
  const url = useUrlFirmada('comprobantes', ruta);
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    if (!ruta) setAbierto(false);
  }, [ruta]);
  if (!ruta)
    return (
      <ElegirImagen className="btn btn-s comprobante-agregar" disabled={cambios.ocupado} onFile={cambios.onElegir}>
        <IconPlus size={18} sw={2.4} />
        {cambios.ocupado ? 'Guardando…' : 'Agregar foto'}
      </ElegirImagen>
    );
  return (
    <>
      <button type="button" className="comprobante-mini" onClick={() => setAbierto(true)}>
        {url ? <img src={url} alt="" /> : <span aria-hidden="true" />}
        <span>Ver comprobante</span>
      </button>
      {abierto && (
        <Visor titulo="Comprobante" url={url} onClose={() => setAbierto(false)}>
          <Acciones {...cambios} />
        </Visor>
      )}
    </>
  );
}

/** Al cobrar o cargar un gasto: elegir (opcional) la foto que se va a subir cuando la operación quede hecha. */
export function ElegirComprobante({
  file,
  onChange,
  disabled = false,
}: {
  file: File | null;
  onChange: (f: File | null) => void;
  disabled?: boolean;
}) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file) return setUrl(undefined);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  if (!file)
    return (
      <ElegirImagen className="comprobante-elegir" disabled={disabled} onFile={onChange}>
        <IconCamera size={20} sw={2.2} />
        <span>Adjuntar comprobante</span>
        <small>opcional</small>
      </ElegirImagen>
    );
  return (
    <div className="comprobante-elegido">
      {url && <img src={url} alt="" />}
      <span className="ellipsis">Comprobante listo</span>
      <button type="button" className="icon-btn" disabled={disabled} onClick={() => onChange(null)} aria-label="Quitar el comprobante">
        <IconX size={18} sw={2.4} />
      </button>
    </div>
  );
}
