import { useEffect, useState } from 'react';
import { IconCheck, IconX } from '../../components/Icons';
import type { Routine } from '../../data/types';
import { studentDeleteRoutine, studentSaveRoutine } from '../../lib/api';
import { AsistenteRutina } from '../admin/RutinaAsistente';
import { EditorRutina, type FuenteRutina } from '../admin/RutinaPlan';
import { useStudent } from './StudentApp';

/**
 * El alumno arma o edita una rutina propia con los mismos editores del profe (sin fotos): el asistente de un día para las rutinas
 * nuevas y las de lista simple, y el editor por días y bloques para las que ya se armaron así.
 */
export default function RutinaPlanAlumno({ original, vista }: { original: Routine | undefined; vista: 'asistente' | 'plan' }) {
  const { refresh, member } = useStudent();
  const [aviso, setAviso] = useState<{ msg: string; error: boolean } | null>(null);
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), aviso.error ? 6000 : 3200);
    return () => clearTimeout(id);
  }, [aviso]);

  const conError = async (fn: () => Promise<void>): Promise<string | null> => {
    try {
      await fn();
      await refresh();
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
  const fuente: FuenteRutina = {
    quien: 'alumno',
    original,
    loading: false,
    alumnos: 0,
    guardar: (r) => conError(() => studentSaveRoutine(r)),
    borrar: (id) => conError(() => studentDeleteRoutine(id)),
    toast: (msg, error = false) => setAviso({ msg, error }),
    lista: '/rutinas',
    ruta: (id) => `/rutinas/${id}`,
  };

  return (
    <>
      {vista === 'plan' ? (
        <EditorRutina fuente={fuente} />
      ) : (
        <AsistenteRutina fuente={fuente} unit={member.settings.unit} descansoBase={member.settings.rest ?? undefined} />
      )}
      {aviso && (
        <div className="toast" role={aviso.error ? 'alert' : 'status'}>
          {aviso.error ? (
            <IconX size={20} sw={3} style={{ color: 'var(--noTx)' }} />
          ) : (
            <IconCheck size={20} sw={3} style={{ color: 'var(--ok)' }} />
          )}
          <span>{aviso.msg}</span>
        </div>
      )}
    </>
  );
}
