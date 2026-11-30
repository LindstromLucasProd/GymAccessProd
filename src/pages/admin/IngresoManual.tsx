import { useState, type FormEvent } from 'react';
import { IconCheckCircle, IconUser, IconXCircle } from '../../components/Icons';
import { Modal } from '../../components/ui';
import { doorCheckIn, type DoorResult } from '../../lib/api';
import { fmtShort } from '../../lib/dates';
import { fmtDni } from '../../lib/format';

/**
 * Ingreso manual: el personal anota por DNI el ingreso de alguien (por ejemplo, si la pantalla de la puerta no anda).
 * Usa la misma función de la base que la puerta: mismas reglas (cuota al día o vencida) y queda en la lista de ingresos.
 */
export function IngresoManualModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [dni, setDni] = useState('');
  const [res, setRes] = useState<DoorResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    const d = dni.replace(/\D/g, '');
    if (d.length < 7) return setError('El DNI tiene 7 u 8 números');
    setEnviando(true);
    setError(null);
    try {
      setRes(await doorCheckIn(d));
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const otro = () => {
    setRes(null);
    setDni('');
  };

  return (
    <Modal title="Ingreso manual" onClose={onClose}>
      {res ? (
        <div className="dash-manual">
          <Resultado res={res} />
          <div className="dash-manual-btns">
            <button type="button" className="btn btn-s" onClick={otro}>
              Otro ingreso
            </button>
            <button type="button" className="btn btn-y" onClick={onClose}>
              Listo
            </button>
          </div>
        </div>
      ) : (
        <form className="dash-manual" onSubmit={enviar}>
          <label className="field">
            <span>DNI de quien ingresa</span>
            <input
              className="input num"
              inputMode="numeric"
              autoComplete="off"
              maxLength={10}
              value={dni ? fmtDni(dni.replace(/\D/g, '')) : ''}
              onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="30.123.456"
              autoFocus
              required
            />
          </label>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <button className="btn btn-y" disabled={enviando}>
            {enviando ? 'Anotando…' : 'Anotar ingreso'}
          </button>
          <span className="row-sub">Queda anotado como cualquier ingreso por la puerta.</span>
        </form>
      )}
    </Modal>
  );
}

function Resultado({ res }: { res: DoorResult }) {
  if (res.kind === 'unk') {
    return (
      <div className="dash-manual-res is-unk" role="status">
        <IconUser size={36} sw={2.4} />
        <b>DNI NO REGISTRADO</b>
        <span>{fmtDni(res.dni)} · pasá por el alta de alumno nuevo</span>
      </div>
    );
  }
  const ok = res.kind === 'ok';
  return (
    <div className={`dash-manual-res ${ok ? 'is-ok' : 'is-no'}`} role="status">
      {ok ? <IconCheckCircle size={36} sw={2.6} /> : <IconXCircle size={36} sw={2.6} />}
      <b>{ok ? 'ADELANTE' : 'CUOTA VENCIDA'}</b>
      <span className="dash-manual-name">{res.name}</span>
      <span>
        {ok
          ? `${res.plan} · vence ${fmtShort(res.paidUntil)} · ${res.days === 0 ? 'último día' : `${res.days} ${res.days === 1 ? 'día' : 'días'} de cuota`}`
          : `Venció hace ${res.days} ${res.days === 1 ? 'día' : 'días'} · cobrale desde Registrar cobro`}
      </span>
    </div>
  );
}
