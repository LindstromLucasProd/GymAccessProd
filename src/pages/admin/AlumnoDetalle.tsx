import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { IconCalendar, IconCash, IconDumbbell, IconFlame, IconPhone } from '../../components/Icons';
import { FotoAlumno } from '../../components/Archivos';
import { Bars, MethodIcon } from '../../components/ui';
import { useAuth } from '../../data/auth';
import { memberStatus, statusColor, statusLabel, useStore } from '../../data/store';
import { METHODS, PLANS, type Member, type WorkoutLog } from '../../data/types';
import { DAY, dayKey, diffDays, fmtFull, fmtShort, fmtWhen } from '../../lib/dates';
import { fmtDni, fmtInt, fmtMoney } from '../../lib/format';
import { fijarFotoAlumno } from '../../lib/archivos';
import { paisDeZona } from '../../lib/caja';
import { activo, codigoPendiente, DIAS_CODIGO, fmtCodigo, linkWhatsApp, urlDeLaApp, type FilaAcceso } from '../../lib/credenciales';
import { enviarCodigoPorWhatsApp } from '../../lib/enviarCodigo';
import { useMarca } from '../../lib/marca';
import { capitalizarNombre, partirNombre, primerNombre } from '../../lib/nombres';
import { useZonaGimnasio } from '../../lib/zonaGimnasio';
import { staffAcceso, staffDesbloquear, staffGetProfile, staffNewCode, staffResetAccess, type StudentSettings } from '../../lib/api';
import { fmtAltura, fmtPesoU } from '../../lib/unidades';
import { operaciones } from '../../lib/pagos';
import { useAdmin } from './AdminContext';
import { useImpresionCodigos } from './HojaCodigos';
import { EntryRow, PageHead } from './shared';

const WEEKS = 8;
const INACTIVE_DAYS = 10;

export default function AlumnoDetalle() {
  const { dni = '' } = useParams();
  const { canMoney, canCreate } = useAuth();
  const { db, byDni, today, loading, updateMember, workoutsDe, darDeBaja, reactivar, borrarAlumno, refreshMembers } = useStore();
  const navigate = useNavigate();
  const { openPayment, toast } = useAdmin();
  const m = byDni.get(dni);
  const [editing, setEditing] = useState(false);
  /** Datos personales que cargó el alumno en su Configuración (si los cargó). */
  const [perfil, setPerfil] = useState<StudentSettings | null>(null);
  useEffect(() => {
    let vivo = true;
    setPerfil(null);
    staffGetProfile(dni)
      .then((p) => vivo && setPerfil(p))
      .catch(() => undefined); // si la base todavía no tiene la función, la ficha sigue igual
    return () => {
      vivo = false;
    };
  }, [dni]);
  /**
   * Historial de entrenamientos de este alumno: la carga del panel solo trae los de ayer y hoy, así que se pide acá, al abrir la
   * ficha. `null` = todavía cargando (no se puede decir «nunca entrenó» hasta saberlo).
   */
  const [historial, setHistorial] = useState<WorkoutLog[] | null>(null);
  // El último entrenamiento de este alumno que ya llegó con la carga del panel: si cambia, se vuelve a pedir el historial.
  const ultimoVisto = useMemo(() => db.workouts.reduce((mx, w) => (w.dni === dni && w.at > mx ? w.at : mx), 0), [db.workouts, dni]);
  useEffect(() => setHistorial(null), [dni]);
  useEffect(() => {
    let vivo = true;
    workoutsDe(dni)
      .then((l) => vivo && setHistorial(l))
      // Sin conexión: se muestra lo que ya hay de los últimos días (queda parcial hasta que vuelva).
      .catch(() => vivo && setHistorial((h) => h ?? []));
    return () => {
      vivo = false;
    };
  }, [dni, ultimoVisto, workoutsDe]);
  /** Rutina elegida mientras se guarda (el select la muestra ya, y no se puede cambiar dos veces a la vez). */
  const [routineSaving, setRoutineSaving] = useState<string | null>(null);

  const d = useMemo(() => {
    const now = Date.now();
    const entries = db.entries.filter((e) => e.dni === dni).sort((a, b) => b.at - a.at);
    const payments = operaciones(db.payments.filter((p) => p.dni === dni)).sort((a, b) => b.at - a.at);
    // El historial pedido más lo que ya llegó de hoy y ayer (sin repetir): se ve al instante lo último que hizo.
    const porId = new Map<string, WorkoutLog>();
    for (const w of [...(historial ?? []), ...db.workouts.filter((w) => w.dni === dni)]) porId.set(w.id, w);
    const workouts = [...porId.values()].sort((a, b) => b.at - a.at);
    const w30 = workouts.filter((w) => w.at >= now - 30 * DAY);
    return {
      entries,
      payments,
      workouts,
      sessions30: w30.length,
      tons30: w30.reduce((s, w) => s + w.volume, 0) / 1000,
      since: workouts[0] ? diffDays(today, dayKey(workouts[0].at)) : null,
      // Sesiones por semana, de la más vieja a la actual.
      weeks: Array.from({ length: WEEKS }, (_, i) => {
        const k = WEEKS - 1 - i;
        return workouts.filter((w) => w.at < now - k * 7 * DAY && w.at >= now - (k + 1) * 7 * DAY).length;
      }),
    };
  }, [db, dni, today, historial]);
  const cargandoHistorial = historial === null;
  const [guardandoFoto, setGuardandoFoto] = useState(false);

  if (!m && loading) return <main className="page" />;
  if (!m) {
    return (
      <main className="page">
        <PageHead title="Alumno no encontrado" back={{ to: '/admin/alumnos', label: 'Alumnos' }} />
        <div className="empty">No hay ningún alumno con DNI {fmtDni(dni)}.</div>
      </main>
    );
  }

  const s = memberStatus(m, today);
  const routine = db.routines.find((r) => r.id === m.routineId);
  const statusBg = s.kind === 'over' ? 'var(--noSoft)' : s.kind === 'soon' ? 'var(--ySoft)' : 'var(--s1)';
  const inactive = !cargandoHistorial && (d.since === null || d.since >= INACTIVE_DAYS);

  const cambiarFoto = async (file: File | null) => {
    if (guardandoFoto) return;
    setGuardandoFoto(true);
    try {
      await fijarFotoAlumno(m.dni, file);
      await refreshMembers();
      toast(file ? 'Foto guardada' : 'Foto quitada');
    } catch (e) {
      toast(`No se pudo guardar la foto: ${(e as Error).message}`, true);
    }
    setGuardandoFoto(false);
  };

  // La navegación y los avisos viven acá: al borrar, la tarjeta que lo pidió ya no está en pantalla.
  const gestionar = async (accion: Accion) => {
    let err: string | null;
    let quedaronArchivos = false;
    if (accion === 'borrar') ({ error: err, quedaronArchivos } = await borrarAlumno(m.dni));
    else err = await (accion === 'baja' ? darDeBaja : reactivar)(m.dni);
    if (err) return toast(`No se pudo ${ACCIONES[accion].verbo}: ${err}`, true);
    toast(
      `${m.name} ${ACCIONES[accion].hecho}${quedaronArchivos ? ' · No se pudieron eliminar sus fotos del almacenamiento' : ''}`,
      quedaronArchivos,
    );
    if (accion === 'borrar') navigate('/admin/alumnos', { replace: true });
  };

  return (
    <main className="page">
      <PageHead
        title={m.name}
        back={{ to: '/admin/alumnos', label: 'Alumnos' }}
        antes={
          <FotoAlumno
            key={m.dni}
            nombre={m.name}
            ruta={m.foto}
            ocupado={guardandoFoto}
            onElegir={(f) => void cambiarFoto(f)}
            onQuitar={() => void cambiarFoto(null)}
          />
        }
      >
        {canCreate && !m.baja && (
          <button className="btn btn-y" onClick={() => openPayment(m.dni)}>
            <IconCash size={20} sw={2.4} />
            <span>Registrar cobro</span>
          </button>
        )}
      </PageHead>

      <div className="detail-grid">
        {/* Cuota (o la baja: ahí la cuota ya no corre) */}
        {m.baja ? (
          <section className="card status-card">
            <div className="tile-label">
              <IconCalendar size={20} sw={2.2} />
              <span>
                {PLANS[m.plan].short} · cubierto hasta {fmtShort(m.paidUntil)}
              </span>
            </div>
            <div className="status-big">
              <span>Dado de baja el {fmtFull(dayKey(new Date(m.baja).getTime()))}</span>
            </div>
          </section>
        ) : (
          <section className="card status-card" style={{ background: statusBg }}>
            <div className="tile-label">
              <IconCalendar size={20} sw={2.2} />
              <span>
                {PLANS[m.plan].short} · vence {fmtShort(m.paidUntil)}
              </span>
            </div>
            <div className="status-big">
              <span className="num" style={{ color: statusColor(s.kind) }}>
                {s.days}
              </span>
              <span>{statusLabel(s)}</span>
            </div>
          </section>
        )}

        {/* Entrenamiento (lo que antes era "Seguimiento") */}
        <section className="card">
          <h2>Entrenamiento</h2>
          <div className="mini-stats">
            <div>
              <IconFlame size={18} sw={2.2} />
              <span className="num">{cargandoHistorial ? '…' : d.sessions30}</span>
              <span>sesiones · 30 d</span>
            </div>
            <div>
              <IconCalendar size={18} sw={2.2} />
              <span className="num" style={{ color: inactive ? 'var(--noTx)' : undefined }}>
                {cargandoHistorial || d.since === null ? '—' : d.since}
              </span>
              <span>
                {cargandoHistorial
                  ? 'cargando…'
                  : d.since === null
                    ? 'nunca entrenó'
                    : d.since === 1
                      ? 'día sin entrenar'
                      : 'días sin entrenar'}
              </span>
            </div>
            <div>
              <IconDumbbell size={18} sw={2.2} />
              <span className="num">{cargandoHistorial ? '…' : fmtInt(d.tons30)}</span>
              <span>toneladas · 30 d</span>
            </div>
          </div>
          <Bars
            values={d.weeks}
            labels={d.weeks.map((_, i) => (i === WEEKS - 1 ? 'esta' : `-${WEEKS - 1 - i}`))}
            hi={WEEKS - 1}
            height={88}
            gap={6}
          />
          <span className="row-sub">Sesiones por semana</span>
          <select
            className="input"
            value={routineSaving ?? m.routineId ?? ''}
            disabled={routineSaving !== null || Boolean(m.baja)}
            onChange={async (e) => {
              const v = e.target.value;
              setRoutineSaving(v);
              const err = await updateMember(m.dni, { routineId: v || undefined });
              setRoutineSaving(null);
              toast(err ? `No se pudo guardar: ${err}` : v ? 'Rutina enviada al alumno' : 'Rutina quitada', !!err);
            }}
            aria-label="Rutina asignada"
          >
            <option value="">Sin rutina</option>
            {db.routines
              // Una rutina todavía sin publicar (borrador) no se puede asignar, a menos que el alumno ya la tenga.
              .filter((r) => r.id === m.routineId || (r.plan ? r.plan.estado !== 'borrador' || r.exercises.length > 0 : !r.draft))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} · {r.exercises.length} ejercicios
                </option>
              ))}
          </select>
          {routine && (
            <Link to={`/admin/rutinas/${routine.id}`} className="link-btn" style={{ alignSelf: 'flex-start' }}>
              Editar «{routine.title}»
            </Link>
          )}
          {d.workouts.length > 0 && (
            <ul className="rows">
              {d.workouts.slice(0, 4).map((w) => (
                <li key={w.id} className="row">
                  <div className="row-main">
                    <span className="row-title">{fmtWhen(w.at, today)}</span>
                    <span className="row-sub">
                      {w.title} · {w.minutes} min
                    </span>
                  </div>
                  <div className="row-num">
                    <span className="num" style={{ fontSize: 22 }}>
                      {fmtInt(w.volume)}
                    </span>
                    <span>kg</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Ingresos por la puerta: solo administrador */}
        {canMoney && (
          <section className="card">
            <h2>Ingresos</h2>
            <ul className="rows">
              {d.entries.slice(0, 5).map((e) => (
                <EntryRow key={e.id} e={e} compact />
              ))}
              {!d.entries.length && <li className="empty">No vino en el último mes</li>}
            </ul>
          </section>
        )}

        {/* Pagos: solo administrador */}
        {canMoney && (
          <section className="card">
            <h2>Pagos</h2>
            <ul className="rows">
              {d.payments.slice(0, 5).map((p) => (
                <li key={p.id} className="row">
                  <div className="dot dot-mix" style={{ width: 34, height: 34, background: 'var(--s3)' }}>
                    <MethodIcon method={p.parts[0].method} size={18} />
                    {p.parts.length > 1 && (
                      <i className="mix-badge" title="Pago mixto">
                        2
                      </i>
                    )}
                  </div>
                  <div className="row-main">
                    <span className="row-title">{p.plan ? PLANS[p.plan].short : 'Productos'}</span>
                    <span className="row-sub">
                      {fmtWhen(p.at, today)} · {p.parts.map((x) => METHODS[x.method].label).join(' + ')}
                    </span>
                  </div>
                  <span className="num" style={{ fontSize: 22 }}>
                    {fmtMoney(p.total)}
                  </span>
                </li>
              ))}
              {!d.payments.length && <li className="empty">Sin pagos en el último mes</li>}
            </ul>
          </section>
        )}

        {/* Datos personales que cargó el alumno */}
        {perfil && (perfil.age !== null || perfil.weightKg !== null || perfil.heightCm !== null || perfil.sex !== null) && (
          <section className="card">
            <h2>Datos personales</h2>
            <div className="info-list">
              {perfil.age !== null && (
                <div>
                  <span>Edad</span>
                  <span className="num">{perfil.age} años</span>
                </div>
              )}
              {perfil.sex !== null && (
                <div>
                  <span>Sexo</span>
                  <span>{{ masculino: 'Masculino', femenino: 'Femenino', otro: 'Otro', no_dice: 'Prefiere no decir' }[perfil.sex]}</span>
                </div>
              )}
              {perfil.weightKg !== null && (
                <div>
                  <span>Peso</span>
                  <span className="num">{fmtPesoU(perfil.weightKg, perfil.unit)}</span>
                </div>
              )}
              {perfil.heightCm !== null && (
                <div>
                  <span>Altura</span>
                  <span className="num">{fmtAltura(perfil.heightCm, perfil.unit)}</span>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Datos */}
        <section className="card">
          {editing ? (
            <EditForm
              // Un alumno viejo todavía sin apellido: se propone la separación habitual («Nombre Apellido») para que la confirmen.
              lastName={m.lastName ?? partirNombre(m.firstName ?? m.name).apellido}
              firstName={m.lastName ? (m.firstName ?? '') : partirNombre(m.firstName ?? m.name).nombre}
              phone={m.phone ?? ''}
              onCancel={() => setEditing(false)}
              onSave={async (lastName, firstName, phone) => {
                const err = await updateMember(m.dni, { lastName, firstName, phone: phone || undefined });
                if (!err) setEditing(false);
                toast(err ? `No se pudo guardar: ${err}` : 'Datos guardados', !!err);
              }}
            />
          ) : (
            <div className="info-list">
              <div>
                <span>DNI</span>
                <span className="num">{fmtDni(m.dni)}</span>
              </div>
              <div>
                <span>
                  <IconPhone size={16} sw={2.4} /> Teléfono
                </span>
                {m.phone ? <a href={`tel:${m.phone.replace(/\s|-/g, '')}`}>{m.phone}</a> : <span>—</span>}
              </div>
              <div>
                <span>Alta</span>
                <span>{fmtFull(m.joined)}</span>
              </div>
              <button className="btn btn-s" onClick={() => setEditing(true)}>
                Editar datos
              </button>
            </div>
          )}
        </section>

        {!m.baja && <AccesoCard key={m.dni} m={m} />}

        {canCreate && <BajaCard key={`${m.dni}-${m.baja ?? ''}`} m={m} onConfirm={gestionar} />}
      </div>
    </main>
  );
}

type Accion = 'baja' | 'reactivar' | 'borrar';
const ACCIONES: Record<Accion, { verbo: string; hecho: string; boton: string; confirmar: string; aviso: string }> = {
  baja: {
    verbo: 'dar de baja',
    hecho: 'dado de baja',
    boton: 'Dar de baja',
    confirmar: 'Sí, dar de baja',
    aviso:
      'Sale de las listas, pierde el acceso a la app y se le quita la rutina. Su historial, pagos y deudas se conservan, y podés reactivarlo cuando vuelva.',
  },
  reactivar: {
    verbo: 'reactivar',
    hecho: 'reactivado',
    boton: 'Reactivar',
    confirmar: 'Sí, reactivar',
    aviso: 'Vuelve a las listas con el vencimiento que tenía. Para entrar a la app necesita un código de activación nuevo.',
  },
  borrar: {
    verbo: 'borrar',
    hecho: 'borrado',
    boton: 'Borrar alumno',
    confirmar: 'Sí, borrar para siempre',
    aviso:
      'No se puede deshacer. Se borran sus datos, rutinas, entrenamientos y visitas registradas en la puerta. Sus pagos quedan en la caja sin nombre y, si debía algo, esa deuda deja de figurar en Pendientes.',
  },
};

/** Baja, reactivación y borrado. Cada acción se confirma en el lugar, con lo que va a pasar a la vista. */
function BajaCard({ m, onConfirm }: { m: Member; onConfirm: (a: Accion) => Promise<void> }) {
  const [pedida, setPedida] = useState<Accion | null>(null);
  const [busy, setBusy] = useState(false);
  const acciones: Accion[] = [m.baja ? 'reactivar' : 'baja', 'borrar'];
  return (
    <section className="card">
      <div className="tile-label">
        <span>{m.baja ? 'Alumno dado de baja' : 'Baja del alumno'}</span>
      </div>
      {pedida ? (
        <>
          <p className="row-sub">{ACCIONES[pedida].aviso}</p>
          <div className="tile-actions">
            <button
              type="button"
              className={`btn ${pedida === 'borrar' ? 'btn-s' : 'btn-y'}`}
              style={pedida === 'borrar' ? { color: 'var(--noTx)' } : undefined}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onConfirm(pedida);
                setBusy(false);
                setPedida(null);
              }}
            >
              {busy ? 'Guardando…' : ACCIONES[pedida].confirmar}
            </button>
            <button type="button" className="btn btn-s" disabled={busy} onClick={() => setPedida(null)}>
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <div className="tile-actions">
          {acciones.map((a) => (
            <button
              key={a}
              type="button"
              className={`btn ${a === 'reactivar' ? 'btn-y' : 'btn-s'}`}
              style={a === 'borrar' ? { color: 'var(--noTx)' } : undefined}
              onClick={() => setPedida(a)}
            >
              {ACCIONES[a].boton}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Acceso del alumno a la app. Recepción genera un código de activación (8 números, un solo uso, vence a los 7 días) y el alumno,
 * con su DNI + ese código, crea su propio PIN: el personal nunca lo ve. El código se ve UNA sola vez: en la base queda el hash.
 * Genera quien puede dar altas. «Olvidó su PIN» (a quien ya activó) es solo del administrador: borra el PIN, cierra sus sesiones
 * y genera un código nuevo, así el alumno vuelve a activar la cuenta y crea otro PIN.
 */
function AccesoCard({ m }: { m: Member }) {
  const dni = m.dni;
  const nuevo = Boolean((useLocation().state as { nuevo?: boolean } | null)?.nuevo);
  const { canCreate, role } = useAuth();
  const { toast, protegerSalida } = useAdmin();
  const { today } = useStore();
  const marca = useMarca();
  const pais = paisDeZona(useZonaGimnasio());
  const [codigo, setCodigo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [acceso, setAcceso] = useState<FilaAcceso | undefined>(undefined);
  const url = urlDeLaApp(window.location.origin);

  const cargarAcceso = useCallback(async () => {
    try {
      setAcceso((await staffAcceso()).find((f) => f.dni === dni));
    } catch {
      setAcceso(undefined); // sin saberlo, el botón queda disponible y la base rechaza lo que no corresponda
    }
  }, [dni]);
  useEffect(() => {
    void cargarAcceso();
  }, [cargarAcceso]);

  // Mientras el código esté a la vista, salir lo pierde para siempre: se pide confirmar (igual que en Credenciales).
  const hayCodigo = codigo !== null;
  useEffect(() => {
    if (!hayCodigo) return;
    protegerSalida('Hay 1 código de activación sin entregar: si salís, no se puede volver a ver.');
    return () => protegerSalida(null);
  }, [hayCodigo, protegerSalida]);

  const yaActivo = activo(acceso);
  const pendiente = codigoPendiente(acceso);
  const soloAdmin = canCreate && yaActivo && role !== 'admin';
  const sinTelefono = !linkWhatsApp(m.phone, pais);
  const { hoja, imprimir } = useImpresionCodigos(codigo ? [{ dni, nombre: m.name, codigo }] : [], marca.nombre, url);

  const generar = async () => {
    setBusy(true);
    try {
      setCodigo(await (yaActivo ? staffResetAccess(dni) : staffNewCode(dni)));
      if (yaActivo) toast('Acceso reiniciado: su PIN ya no sirve. Dale el código para que cree uno nuevo.');
      setConfirm(false);
      void cargarAcceso();
    } catch (e) {
      toast(`No se pudo generar el código: ${(e as Error).message}`, true);
    } finally {
      setBusy(false);
    }
  };
  const desbloquear = async () => {
    try {
      await staffDesbloquear(dni);
      toast('Alumno desbloqueado: ya puede volver a probar con su PIN');
      void cargarAcceso();
    } catch (e) {
      toast(`No se pudo desbloquear: ${(e as Error).message}`, true);
    }
  };
  const enviar = () => {
    if (!codigo) return;
    enviarCodigoPorWhatsApp({ telefono: m.phone, pais, nombre: primerNombre(m), codigo, gimnasio: marca.nombre, url });
  };

  const estado = yaActivo
    ? `Cuenta activa · entró por última vez ${fmtWhen(new Date(acceso!.ultimoIngreso!).getTime(), today)}.`
    : pendiente
      ? `Tiene un código sin usar: vence el ${fmtFull(dayKey(new Date(acceso!.codigoVence!).getTime()))}.`
      : nuevo
        ? 'Alumno nuevo: generale el código para que active su cuenta y cree su PIN.'
        : 'Todavía no activó su cuenta en la app.';

  return (
    <section className="card" style={nuevo && !codigo && !yaActivo ? { background: 'var(--ySoft)' } : undefined}>
      <div className="tile-label">
        <span>Acceso a la app</span>
      </div>
      {codigo ? (
        <>
          <div className="codigo-big num" aria-label={`Código ${codigo.split('').join(' ')}`}>
            {fmtCodigo(codigo)}
          </div>
          <p className="row-sub">
            Dáselo al alumno ahora: toca «Registrarse», escribe su DNI, pone este código y crea su PIN. Sirve una sola vez y vence en{' '}
            {DIAS_CODIGO} días. Después no se puede volver a ver.
          </p>
          <div className="tile-actions">
            <button className="btn btn-s" onClick={enviar} disabled={sinTelefono}>
              Enviar por WhatsApp
            </button>
            <button className="btn btn-s" onClick={() => imprimir('tarjetas')}>
              Imprimir tarjeta
            </button>
            <button className="btn btn-s" onClick={() => setCodigo(null)}>
              Listo, ya lo tiene
            </button>
          </div>
          {sinTelefono && <p className="row-sub">No se puede enviar por WhatsApp: el alumno no tiene un teléfono que sirva.</p>}
          <p className="row-sub">Enviar abre WhatsApp con el mensaje ya escrito. Si lo guardás como PDF, el código queda en un archivo.</p>
          {hoja}
        </>
      ) : !canCreate ? (
        <p className="row-sub">{yaActivo ? estado : 'El código de activación lo genera recepción.'}</p>
      ) : confirm ? (
        <>
          <p className="row-sub">
            {yaActivo
              ? 'Se borra su PIN ahora y se cierra la sesión en sus teléfonos. Con el código nuevo vuelve a activar la cuenta y crea otro PIN.'
              : 'El código anterior deja de servir: tenés que darle el nuevo.'}
          </p>
          <div className="tile-actions">
            <button className="btn btn-y" onClick={generar} disabled={busy}>
              {busy ? 'Generando…' : yaActivo ? 'Sí, reiniciar su acceso' : 'Sí, generar código nuevo'}
            </button>
            <button className="btn btn-s" onClick={() => setConfirm(false)}>
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="row-sub">{estado}</p>
          {acceso?.bloqueado && (
            <p className="row-sub">
              Está bloqueado por intentos fallidos.{' '}
              <button type="button" className="btn btn-s" onClick={desbloquear}>
                Desbloquear
              </button>
            </p>
          )}
          <button
            className={!yaActivo && !pendiente ? 'btn btn-y' : 'btn btn-s'}
            onClick={yaActivo || pendiente ? () => setConfirm(true) : generar}
            disabled={busy || soloAdmin}
          >
            {busy ? 'Generando…' : yaActivo ? 'Olvidó su PIN' : pendiente ? 'Generar otro código' : 'Generar código de activación'}
          </button>
          {soloAdmin && <p className="row-sub">Si se olvidó el PIN, el administrador puede reiniciar su acceso.</p>}
        </>
      )}
    </section>
  );
}

function EditForm({
  lastName,
  firstName,
  phone,
  onSave,
  onCancel,
}: {
  lastName: string;
  firstName: string;
  phone: string;
  onSave: (apellido: string, nombre: string, p: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [a, setA] = useState(lastName);
  const [n, setN] = useState(firstName);
  const [p, setP] = useState(phone);
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="modal-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const apellido = capitalizarNombre(a);
        const nombre = capitalizarNombre(n);
        if (!apellido || !nombre || saving) return;
        setSaving(true);
        await onSave(apellido, nombre, p.trim());
        setSaving(false);
      }}
    >
      <label className="field">
        <span>Apellido</span>
        <input
          className="input"
          autoCapitalize="words"
          value={a}
          onChange={(e) => setA(e.target.value)}
          onBlur={() => setA(capitalizarNombre(a))}
          maxLength={80}
          required
          autoFocus
        />
      </label>
      <label className="field">
        <span>Nombre</span>
        <input
          className="input"
          autoCapitalize="words"
          value={n}
          onChange={(e) => setN(e.target.value)}
          onBlur={() => setN(capitalizarNombre(n))}
          maxLength={80}
          required
        />
      </label>
      <label className="field">
        <span>Teléfono</span>
        <input className="input" inputMode="tel" value={p} onChange={(e) => setP(e.target.value)} maxLength={30} />
      </label>
      <div className="tile-actions">
        <button className="btn btn-y" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
        <button type="button" className="btn btn-s" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
