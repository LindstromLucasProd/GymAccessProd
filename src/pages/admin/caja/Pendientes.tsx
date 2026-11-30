import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IconCash, IconHourglass, IconMessage, IconSearch, IconX } from '../../../components/Icons';
import { useStore } from '../../../data/store';
import { antiguedad, elDia, linkWhatsApp, paisDeZona } from '../../../lib/caja';
import { useZonaGimnasio } from '../../../lib/zonaGimnasio';
import { dayKey } from '../../../lib/dates';
import { fmtDni, fmtMoney, initials, norm } from '../../../lib/format';
import { coincideNombre, primerNombre } from '../../../lib/nombres';
import { useAdmin } from '../AdminContext';
import { useCaja } from './contexto';

/** Lo que alguien dejó debiendo al cobrar (no las cuotas vencidas). No depende del período. */
export default function Pendientes() {
  const { datos, plata } = useCaja();
  const { byDni, today } = useStore();
  const { openDeuda } = useAdmin();
  const pais = paisDeZona(useZonaGimnasio());
  const [q, setQ] = useState('');
  const deudas = datos!.deudas;
  const total = deudas.reduce((s, d) => s + d.saldo, 0);
  const alumnos = new Set(deudas.map((d) => d.dni)).size;
  const texto = norm(q.trim());
  const digitos = q.replace(/\D/g, '');
  const visibles = deudas.filter((d) => {
    if (!texto) return true;
    const m = byDni.get(d.dni);
    return (m && coincideNombre(m.name, q)) || (digitos.length > 0 && d.dni.includes(digitos));
  });
  const vieja = deudas[0];

  return (
    <>
      <section className="card caja-pend-total">
        <div className="tile-label">
          <IconHourglass size={18} sw={2.2} />
          <span>Total adeudado</span>
          <span className="tag tile-actions">A hoy</span>
        </div>
        <div className="caja-pend-cifras">
          <span className={`num caja-cifra-xl${total > 0 ? ' cobro-rojo' : ''}`}>{plata(total)}</span>
          <div className="caja-pend-datos">
            <div>
              <span className="cobro-label">Alumnos</span>
              <span className="num">{alumnos}</span>
            </div>
            <div>
              <span className="cobro-label">Deudas</span>
              <span className="num">{deudas.length}</span>
            </div>
            {vieja && (
              <div>
                <span className="cobro-label">La más vieja</span>
                <span className="num">{antiguedad(vieja.at, today).replace('hace ', '')}</span>
              </div>
            )}
          </div>
          <p className="caja-kpi-nota caja-pend-explica">
            Solo aparece lo que alguien dejó debiendo al cobrar. Una cuota vencida no es deuda: la ves en Alumnos.
          </p>
        </div>
      </section>

      {deudas.length > 0 && (
        <label className="search-box">
          <IconSearch size={20} sw={2.4} />
          <input placeholder="Buscar alumno por nombre o DNI" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar deuda" />
          {q && (
            <button className="icon-btn" onClick={() => setQ('')} aria-label="Borrar búsqueda">
              <IconX size={18} sw={2.4} />
            </button>
          )}
        </label>
      )}

      <div className="caja-lista">
        {deudas.length > 0 && <span className="sort-note">Deudas abiertas · de la más vieja a la más nueva</span>}
        <div className="caja-tabla">
          {deudas.length > 0 && (
            <div className="caja-tabla-head caja-cols-pend" aria-hidden="true">
              <span>Alumno</span>
              <span>Concepto</span>
              <span className="a-der">Original</span>
              <span className="a-der">Saldo</span>
              <span>Antigüedad</span>
              <span />
            </div>
          )}
          {visibles.map((d) => {
            const m = byDni.get(d.dni);
            const wa = m ? linkWhatsApp(m.phone, primerNombre(m), fmtMoney(d.saldo), d.concepto, pais) : null;
            return (
              <div key={d.cobroId} className="caja-tabla-fila caja-cols-pend is-estatica">
                <span className="caja-pend-alumno">
                  <span className="cobro-avatar" aria-hidden="true">
                    {m ? initials(m.name) : '?'}
                  </span>
                  <span className="row-main">
                    {m ? (
                      <Link to={`/admin/alumnos/${m.dni}`} className="row-title ellipsis">
                        {m.name}
                      </Link>
                    ) : (
                      <span className="row-title">DNI {fmtDni(d.dni)}</span>
                    )}
                    <span className="row-sub">DNI {fmtDni(d.dni)}</span>
                  </span>
                </span>
                <span className="row-main">
                  <span className="row-title ellipsis">{d.concepto}</span>
                  <span className="row-sub">Cobrado {elDia(dayKey(d.at), today)}</span>
                </span>
                <span className="num a-der is-suave caja-original">{plata(d.total)}</span>
                <span className="num a-der cobro-rojo caja-monto">{plata(d.saldo)}</span>
                <span className="is-suave caja-antiguedad">{antiguedad(d.at, today)}</span>
                <span className="caja-pend-acciones">
                  <button
                    type="button"
                    className="btn btn-s"
                    onClick={() => openDeuda(d.dni, d.cobroId)}
                    disabled={!m || Boolean(m.baja)}
                    title={m?.baja ? 'Está dado de baja: reactivalo desde su ficha para cobrarle' : undefined}
                  >
                    <IconCash size={18} sw={2.2} />
                    Cobrar
                  </button>
                  {wa ? (
                    <a
                      className="btn btn-ghost"
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Mandar recordatorio por WhatsApp a ${m!.name}`}
                    >
                      <IconMessage size={18} sw={2.2} />
                      WhatsApp
                    </a>
                  ) : (
                    <button type="button" className="btn btn-ghost" disabled title="El alumno no tiene teléfono cargado">
                      <IconMessage size={18} sw={2.2} />
                      WhatsApp
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          {!deudas.length && <div className="empty">Nadie debe nada</div>}
          {deudas.length > 0 && !visibles.length && <div className="empty">Ninguna deuda coincide con «{q.trim()}»</div>}
        </div>
      </div>
    </>
  );
}
