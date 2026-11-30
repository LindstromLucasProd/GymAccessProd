import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../data/auth';

/** Solo el administrador ve lo que envuelve; el personal del gimnasio vuelve al inicio del panel. */
export default function AdminOnly({ children }: { children: ReactNode }) {
  const { role } = useAuth();
  return role === 'admin' ? <>{children}</> : <Navigate to="/admin" replace />;
}
