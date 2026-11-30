import { useCallback, useEffect, useState } from 'react';
import { IconCheck } from '../../components/Icons';
import { Choice } from '../../components/ui';
import { SONIDOS_ACEPTADO, SONIDOS_RECHAZADO, sonidoPara, tocar, type SonidosPuerta } from '../../lib/sonidos';
import { guardarSonidos, leerSonidos } from '../../lib/sonidosPuerta';
import { useAdmin } from './AdminContext';

/** Configuración › Sonido de la puerta: un sonido para cuando entra y otro para cuando no. */
export default function ConfigSonido() {
  const { toast } = useAdmin();
  const [guardado, setGuardado] = useState<SonidosPuerta | null>(null);
  const [draft, setDraft] = useState<SonidosPuerta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cargar = useCallback(() => {
    setError(null);
    leerSonidos().then(
      (s) => {
        setGuardado(s);
        setDraft(s);
      },
      (e: Error) => setError(e.message),
    );
  }, []);
  useEffect(cargar, [cargar]);

  if (!guardado || !draft) {
    return (
      <section className="card cfg-card" aria-label="Sonido de la puerta">
        {error ? (
          <>
            <span className="form-error">No se pudieron leer los sonidos: {error}</span>
            <button className="btn btn-y" onClick={cargar}>
              Reintentar
            </button>
          </>
        ) : (
          <p className="row-sub">Cargando…</p>
        )}
      </section>
    );
  }

  const cambio = draft.aceptado !== guardado.aceptado || draft.rechazado !== guardado.rechazado;

  // Elegir un sonido (o volver a tocar el elegido) lo reproduce.
  const elegir = (nuevo: SonidosPuerta, resultado: 'ok' | 'no') => {
    setDraft(nuevo);
    tocar(sonidoPara(resultado, nuevo));
  };

  const guardar = async () => {
    if (!cambio || saving) return;
    setSaving(true);
    try {
      await guardarSonidos(draft);
      setGuardado(draft);
      toast('Sonidos guardados');
    } catch (e) {
      toast(`No se pudo guardar: ${(e as Error).message}`, true);
    }
    setSaving(false);
  };

  return (
    <section className="card cfg-card" aria-label="Sonido de la puerta">
      <p className="row-sub">Tocá un sonido para escucharlo. Vale para todas las pantallas de la puerta.</p>
      <div className="cfg-sonidos">
        <h2 className="cfg-sonidos-titulo">Entra</h2>
        <Choice
          label="Sonido cuando entra"
          options={SONIDOS_ACEPTADO.map((s) => ({ id: s.id, label: s.nombre }))}
          value={draft.aceptado}
          onChange={(aceptado) => elegir({ ...draft, aceptado }, 'ok')}
        />
      </div>
      <div className="cfg-sonidos">
        <h2 className="cfg-sonidos-titulo">No entra</h2>
        <p className="row-sub">Cuota vencida, DNI no registrado o sin conexión.</p>
        <Choice
          label="Sonido cuando no entra"
          options={SONIDOS_RECHAZADO.map((s) => ({ id: s.id, label: s.nombre }))}
          value={draft.rechazado}
          onChange={(rechazado) => elegir({ ...draft, rechazado }, 'no')}
        />
      </div>
      <button className="btn btn-y" onClick={() => void guardar()} disabled={!cambio || saving}>
        <IconCheck size={20} sw={3} />
        <span>{saving ? 'Guardando…' : cambio ? 'Guardar' : 'Sin cambios'}</span>
      </button>
    </section>
  );
}
