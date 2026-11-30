import { useEffect, useRef, useState } from 'react';
import { IconBell } from '../../../components/Icons';
import { studentSaveSettings, type StudentSettings } from '../../../lib/api';
import { prepararAudio, pitido, vibrar } from '../../../lib/entreno/aviso';
import type { Accion, WorkoutSession } from '../../../lib/entreno/sesion';
import { useStudent } from '../StudentApp';
import { useSession } from '../session';
import Hoja from './Hoja';

type Props = {
  s: WorkoutSession;
  dispatch: (a: Accion) => void;
  onCerrar: () => void;
};

const MODOS: { v: StudentSettings['restMode']; l: string }[] = [
  { v: 'completa', l: 'Pantalla completa' },
  { v: 'barra', l: 'Barra arriba' },
];

/**
 * Menú del entrenamiento: avisos, pantalla, cómo ver el descanso y las acciones de la rutina.
 * Los ajustes se guardan al tocarlos. Si falla, vuelve a como estaba y avisa.
 */
export default function MenuEntreno({ s, dispatch, onCerrar }: Props) {
  const { member, refresh } = useStudent();
  const { discard } = useSession();
  // Cambios hechos en esta hoja que todavía no se ven en member.settings.
  const [pendientes, setPendientes] = useState<Partial<StudentSettings>>({});
  const pendRef = useRef<Partial<StudentSettings>>({});
  // Último valor que la base confirmó para cada ajuste: a eso vuelve si un guardado falla.
  const confirmados = useRef<Partial<StudentSettings>>({});
  // Ajustes del alumno del último refresh, leídos en el momento de guardar.
  const delAlumno = useRef<StudentSettings>(member.settings);
  useEffect(() => {
    delAlumno.current = member.settings;
  }, [member.settings]);
  // Cada guardado espera al anterior: la base reemplaza la fila completa.
  const cadena = useRef<Promise<void>>(Promise.resolve());
  const ajustes: StudentSettings = { ...member.settings, ...pendientes };
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const hayHechas = s.done.some((d) => d.length > 0);

  const cambiar = (cambio: Partial<StudentSettings>) => {
    const claves = Object.keys(cambio) as (keyof StudentSettings)[];
    const nuevos: Partial<StudentSettings> = { ...pendRef.current, ...cambio };
    pendRef.current = nuevos;
    setPendientes(nuevos);
    setError(null);
    cadena.current = cadena.current
      .then(() => studentSaveSettings({ ...delAlumno.current, ...pendRef.current }))
      .then(async () => {
        confirmados.current = { ...confirmados.current, ...cambio };
        await refresh();
      })
      .catch((e: unknown) => {
        // Revierte solo las claves de este toque, y solo si ningún toque posterior las cambió.
        const revertidos: Partial<StudentSettings> = { ...pendRef.current };
        for (const k of claves) {
          if (revertidos[k] !== cambio[k]) continue;
          Object.assign(revertidos, { [k]: confirmados.current[k] ?? delAlumno.current[k] });
        }
        pendRef.current = revertidos;
        setPendientes(revertidos);
        setError(`No se guardó el cambio: ${e instanceof Error ? e.message : 'revisá la conexión'}`);
      });
  };

  const interruptor = (valor: boolean, titulo: string, nota: string, onToggle: () => void) => (
    <div className="en-sw-fila">
      <div className="en-sw-texto">
        <b>{titulo}</b>
        <span className="en-nota-c">{nota}</span>
      </div>
      <button type="button" role="switch" aria-checked={valor} aria-label={titulo} className="en-toggle" onClick={onToggle} />
    </div>
  );

  return (
    <Hoja titulo="Entrenamiento" onCerrar={onCerrar}>
      <div className="en-card en-card-lista">
        {interruptor(ajustes.sound, 'Sonido', 'Un pitido corto al terminar el descanso. Se oye si la app está abierta.', () =>
          cambiar({ sound: !ajustes.sound }),
        )}
        {interruptor(ajustes.vibration, 'Vibración', 'Dos toques cortos al terminar el descanso.', () =>
          cambiar({ vibration: !ajustes.vibration }),
        )}
        {interruptor(ajustes.screen, 'Pantalla siempre encendida', 'Mientras entrenás, el celular no se bloquea.', () =>
          cambiar({ screen: !ajustes.screen }),
        )}
      </div>

      <div className="en-card en-card-col">
        <b>Cómo ver el descanso</b>
        <div className="en-sel" role="group" aria-label="Cómo ver el descanso">
          {MODOS.map((m) => (
            <button
              key={m.v}
              type="button"
              aria-pressed={ajustes.restMode === m.v}
              className={ajustes.restMode === m.v ? 'on' : undefined}
              onClick={() => cambiar({ restMode: m.v })}
            >
              {m.l}
            </button>
          ))}
        </div>
        <span className="en-nota-c">En pantalla completa podés achicarlo a la barra en cualquier momento.</span>
      </div>

      {error && (
        <p className="en-error" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className="en-btn-l"
        onClick={() => {
          // Dentro del gesto del toque: así el navegador deja sonar el pitido.
          prepararAudio();
          pitido();
          vibrar();
        }}
      >
        <IconBell size={20} sw={2.2} />
        Probar el aviso
      </button>

      <button
        type="button"
        className="en-btn-l"
        disabled={!hayHechas}
        onClick={() => {
          onCerrar();
          dispatch({ t: 'terminar' });
        }}
      >
        Terminar ahora y guardar
      </button>

      {confirmar ? (
        <div className="en-card en-card-col" role="group" aria-label="Confirmar descartar">
          <p className="en-confirm-texto">¿Descartar? Este entrenamiento no queda en tu historial.</p>
          <div className="en-row-2">
            <button type="button" className="en-btn-l en-btn-peligro" onClick={() => discard()}>
              Descartar
            </button>
            <button type="button" className="en-btn-l" onClick={() => setConfirmar(false)}>
              No
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="en-btn-l en-btn-texto-peligro" onClick={() => setConfirmar(true)}>
          Descartar el entrenamiento
        </button>
      )}
    </Hoja>
  );
}
