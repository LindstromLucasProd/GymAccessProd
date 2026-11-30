import { useRef } from 'react';
import { IconCamera, IconX } from '../../components/Icons';
import { urlFoto } from '../../lib/fotos';

/**
 * Casilla chica para la foto de una máquina (inicio o final del recorrido). Opcional.
 * Sin `capture`: en el celular el sistema ofrece "Sacar foto" o "Fototeca/Galería"; en la compu, elegir un archivo.
 */
export function FotoEjercicio({
  etiqueta,
  ejercicio,
  ruta,
  cargando,
  onElegir,
  onQuitar,
}: {
  etiqueta: string;
  ejercicio: string;
  ruta?: string;
  cargando: boolean;
  onElegir: (file: File) => void;
  onQuitar: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const que = `foto de ${etiqueta.toLowerCase()} del recorrido de ${ejercicio}`;
  return (
    <div className="photo-slot">
      <button
        type="button"
        className="photo-btn"
        onClick={() => input.current?.click()}
        disabled={cargando}
        aria-label={`${ruta ? 'Cambiar' : 'Agregar'} ${que}`}
        title={ruta ? 'Cambiar foto' : 'Sacar o subir foto'}
      >
        {ruta ? <img src={urlFoto(ruta)} alt="" crossOrigin="anonymous" decoding="async" /> : <IconCamera size={18} sw={2} />}
        {cargando && <span className="photo-spin" aria-hidden="true" />}
      </button>
      {ruta && !cargando && (
        <button type="button" className="photo-x" onClick={onQuitar} aria-label={`Quitar ${que}`} title="Quitar foto">
          <IconX size={12} sw={3} />
        </button>
      )}
      <span>{etiqueta}</span>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ''; // permite volver a elegir la misma foto
          if (f) onElegir(f);
        }}
      />
    </div>
  );
}
