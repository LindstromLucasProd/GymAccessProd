import { useStore } from '../../data/store';
import Door from '../Door';

/** Puerta: ingreso con DNI como una sección más del panel (con el teclado y el resultado de siempre). */
export default function Puerta() {
  const { refreshEntries } = useStore();
  return (
    <div className="puerta-seccion">
      <Door embebida alIngresar={() => void refreshEntries()} />
    </div>
  );
}
