import { Navigate, useParams } from 'react-router-dom';
import { MAX_OWN_ROUTINES } from '../../lib/ejercicios';
import RutinaPlanAlumno from './RutinaPlanAlumno';
import { useStudent } from './StudentApp';

/**
 * Crear o editar una rutina propia. Siempre es de un solo día: se arma con el asistente de 3 pasos (Datos, Ejercicios y Revisar),
 * igual que el del profe. Las que ya se habían armado por días y bloques siguen abriéndose en ese editor para no perder nada.
 */
export default function RutinaPropia() {
  const { id = '' } = useParams();
  const { member } = useStudent();
  const original = member.myRoutines.find((r) => r.id === id);
  const isNew = id === 'nueva';
  const full = member.myRoutines.length >= MAX_OWN_ROUTINES;
  // Si se abre un id que no existe (se borró desde otro celular), vuelve a la lista.
  if (!isNew && !original) return <Navigate to="/rutinas" replace />;
  if (isNew && full) return <Navigate to="/rutinas" replace />;
  return <RutinaPlanAlumno key={id} original={original} vista={original?.plan ? 'plan' : 'asistente'} />;
}
