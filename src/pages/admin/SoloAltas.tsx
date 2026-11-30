import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../data/auth';

/** Solo ve lo que envuelve quien puede dar altas (el administrador y los entrenadores con ese permiso); el resto vuelve a Alumnos. */
export default function SoloAltas({ children }: { children: ReactNode }) {
  const { canCreate } = useAuth();
  return canCreate ? <>{children}</> : <Navigate to="/admin/alumnos" replace />;
}
