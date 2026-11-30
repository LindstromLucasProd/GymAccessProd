import { useParams } from 'react-router-dom';
import { useStore } from '../../data/store';
import { useAdmin } from './AdminContext';
import { AsistenteRutina } from './RutinaAsistente';
import type { FuenteRutina } from './RutinaPlan';

/** El asistente «Crear rutina» dentro del panel: lee y guarda en las rutinas del gimnasio. */
export default function RutinaPanelAsistente() {
  const { id: idUrl = '' } = useParams();
  const { db, loading, saveRoutine, deleteRoutine } = useStore();
  const { toast } = useAdmin();
  const fuente: FuenteRutina = {
    quien: 'profe',
    original: db.routines.find((r) => r.id === idUrl),
    loading,
    alumnos: db.members.filter((m) => m.routineId === idUrl).length,
    guardar: saveRoutine,
    borrar: deleteRoutine,
    toast,
    lista: '/admin/rutinas',
    ruta: (id) => `/admin/rutinas/${id}`,
  };
  return <AsistenteRutina fuente={fuente} />;
}
