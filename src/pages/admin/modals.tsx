import { useMemo, useState, type FormEvent } from 'react';
import { ElegirComprobante } from '../../components/Archivos';
import { IconChevronRight, IconRefresh, IconSearch, IconUserPlus } from '../../components/Icons';
import { Choice, MethodIcon, Modal, StatusDot } from '../../components/ui';
import { useAuth } from '../../data/auth';
import { memberStatus, nextPaidUntil, statusColor, statusLabel, useStore } from '../../data/store';
import { METHODS, METHOD_LIST, PLAN_LIST, planDuration, type MethodId, type PlanId } from '../../data/types';
import { adjuntarDespues, fijarComprobanteCobro } from '../../lib/archivos';
import { diffDays, fmtShort } from '../../lib/dates';
import { fmtDni, fmtMoney } from '../../lib/format';
import { capitalizarNombre, coincideNombre, nombreCompleto } from '../../lib/nombres';

/** Opciones de plan (solo los activos): con precio para el administrador, con la duración para el entrenador. */
const planOptions = (prices: Record<PlanId, number> | null, activo: Record<PlanId, boolean>) =>
  PLAN_LIST.filter((p) => activo[p.id]).map((p) => ({ id: p.id, label: p.short, sub: prices ? fmtMoney(prices[p.id]) : planDuration(p) }));
/** El plan que ya tiene el alumno si todavía se ofrece; si no, el primero que esté activo. */
const planInicial = (preferido: PlanId | undefined, activo: Record<PlanId, boolean>): PlanId =>
  preferido && activo[preferido] ? preferido : (PLAN_LIST.find((p) => activo[p.id])?.id ?? 'mensual');
const methodOptions = METHOD_LIST.map((m) => ({
  id: m.id,
  label: (
    <>
      <MethodIcon method={m.id} />
      {m.label}
    </>
  ),
}));

/** Buscador de alumnos por DNI o nombre (máx. 6 resultados). */
export function useMemberSearch(q: string, limit = 6) {
  const { db } = useStore();
  return useMemo(() => {
    const s = q.trim();
    if (!s) return [];
    const digits = s.replace(/\D/g, '');
    return db.members.filter((m) => (digits && m.dni.includes(digits)) || coincideNombre(m.name, s)).slice(0, limit);
  }, [db.members, q, limit]);
}

function AmountField({ value, onChange, label = 'Monto' }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="input num"
        style={{ fontSize: 28 }}
        inputMode="numeric"
        value={value ? '$' + Number(value).toLocaleString('es-AR') : ''}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 9))}
        placeholder="$0"
      />
    </label>
  );
}

/** Otro medio de pago distinto del que ya se eligió. */
const otherMethod = (m: MethodId): MethodId => METHOD_LIST.find((x) => x.id !== m)!.id;

type Mix = { on: boolean; method2: MethodId; amount2: string };
const NO_MIX: Mix = { on: false, method2: 'transferencia', amount2: '' };

/**
 * Medio de pago: uno solo, o dividido en dos (pago mixto, máximo 2). El primer medio paga lo que sobra:
 * `total` − lo que se paga con el segundo.
 */
function PayMethods({
  total,
  method,
  onMethod,
  mix,
  onMix,
  canMix,
}: {
  total: number;
  method: MethodId;
  onMethod: (m: MethodId) => void;
  mix: Mix;
  onMix: (m: Mix) => void;
  canMix: boolean;
}) {
  const a2 = Number(mix.amount2) || 0;
  const a1 = total - a2;
  return (
    <>
      <div className="field">
        <span>{mix.on ? 'Primer medio de pago' : 'Medio de pago'}</span>
        <Choice
          label="Medio de pago"
          options={methodOptions}
          value={method}
          onChange={(m) => {
            onMethod(m);
            if (m === mix.method2) onMix({ ...mix, method2: otherMethod(m) });
          }}
        />
      </div>
      {mix.on && (
        <>
          <div className="field">
            <span>Segundo medio de pago</span>
            <Choice
              label="Segundo medio de pago"
              options={methodOptions.filter((o) => o.id !== method)}
              value={mix.method2}
              onChange={(m2) => onMix({ ...mix, method2: m2 })}
            />
          </div>
          <AmountField
            label={`Monto con ${METHODS[mix.method2].label}`}
            value={mix.amount2}
            onChange={(v) => onMix({ ...mix, amount2: v })}
          />
          <div className="split-sum" aria-live="polite">
            <div>
              <span>{METHODS[method].label}</span>
              <b className="num" style={{ color: a1 > 0 ? undefined : 'var(--noTx)' }}>
                {fmtMoney(Math.max(a1, 0))}
              </b>
            </div>
            <span aria-hidden="true">+</span>
            <div>
              <span>{METHODS[mix.method2].label}</span>
              <b className="num">{fmtMoney(a2)}</b>
            </div>
          </div>
        </>
      )}
      {canMix && (
        <button
          type="button"
          className="mix-toggle"
          onClick={() => onMix(mix.on ? NO_MIX : { on: true, method2: otherMethod(method), amount2: '' })}
        >
          {mix.on ? 'Pagar con un solo medio' : '+ Dividir el pago en 2 medios'}
        </button>
      )}
    </>
  );
}

export function PaymentModal({ dni, onClose, onDone }: { dni?: string; onClose: () => void; onDone: (msg: string) => void }) {
  return (
    <Modal title="Registrar cobro" onClose={onClose}>
      <PaymentForm initial={dni} onDone={onDone} />
    </Modal>
  );
}

/**
 * Renovación de cuota de un alumno ya inscripto. Sin `initial`, primero se busca al alumno.
 * `onNotFound`: si se escribe un DNI completo que no está inscripto, ofrece darlo de alta.
 */
function PaymentForm({
  initial,
  onDone,
  onNotFound,
}: {
  initial?: string;
  onDone: (msg: string) => void;
  onNotFound?: (dni: string) => void;
}) {
  const { byDni, registerPayment, today, prices, planActive } = useStore();
  const { role } = useAuth();
  const price = (p: PlanId) => prices?.[p] ?? 0;
  const [dni, setDni] = useState(initial ?? '');
  const [q, setQ] = useState('');
  const results = useMemberSearch(q);
  const elegido = byDni.get(dni);
  const m = elegido?.baja ? undefined : elegido;
  const [plan, setPlanState] = useState<PlanId>(() => planInicial(m?.plan, planActive));
  const [method, setMethod] = useState<MethodId>('efectivo');
  const [mix, setMix] = useState<Mix>(NO_MIX);
  const [amount, setAmount] = useState(String(price(planInicial(m?.plan, planActive))));
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [foto, setFoto] = useState<File | null>(null);

  const setPlan = (p: PlanId) => {
    setPlanState(p);
    setAmount(String(price(p)));
  };
  const choose = (d: string) => {
    setDni(d);
    setFoto(null);
    const mm = byDni.get(d);
    if (mm) setPlan(planInicial(mm.plan, planActive));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!m || !Number(amount) || sending) return;
    if (mix.on && !mixOk) return setError('Con dos medios de pago, cada uno tiene que ser mayor a cero y entre los dos sumar el monto');
    setSending(true);
    const err = await registerPayment({
      dni: m.dni,
      plan,
      method,
      amount: mix.on ? Number(amount) - a2 : Number(amount),
      ...(mix.on ? { method2: mix.method2, amount2: a2 } : {}),
    });
    if (err) {
      setSending(false);
      return setError(err);
    }
    const aviso = await adjuntarDespues(
      sinEfectivo ? foto : null,
      'Cobros',
      (f) => fijarComprobanteCobro({ dni: m.dni }, f),
      role === 'admin',
    );
    setSending(false);
    onDone(`Cobro de ${fmtMoney(Number(amount))} · ${m.name}${aviso}`);
  };

  const a2 = Number(mix.amount2) || 0;
  const mixOk = !mix.on || (a2 > 0 && a2 < Number(amount));
  // El efectivo no tiene comprobante.
  const sinEfectivo = method !== 'efectivo' || (mix.on && mix.method2 !== 'efectivo');
  const s = m ? memberStatus(m, today) : null;
  const newUntil = m ? nextPaidUntil(m, plan, today) : '';

  // DNI completo escrito en el buscador que no corresponde a nadie: se ofrece el alta.
  const typed = q.replace(/[.\s]/g, '');
  const unknownDni = /^\d{7,8}$/.test(typed) && !byDni.has(typed) ? typed : null;

  return (
    <>
      {!m ? (
        <>
          <label className="search-box">
            <IconSearch size={24} sw={2.4} style={{ color: 'var(--yTx)' }} />
            <input
              autoFocus
              placeholder="DNI o nombre del alumno"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Buscar alumno"
            />
          </label>
          <div className="pick-list">
            {results.map((r) => {
              const st = memberStatus(r, today);
              return (
                <button key={r.dni} type="button" className="row row-btn" onClick={() => choose(r.dni)}>
                  <StatusDot kind={st.kind} />
                  <div className="row-main">
                    <span className="row-title ellipsis">{r.name}</span>
                    <span className="row-sub">DNI {fmtDni(r.dni)}</span>
                  </div>
                  <div className="row-num">
                    <span className="num" style={{ color: statusColor(st.kind) }}>
                      {st.days}
                    </span>
                    <span>{statusLabel(st)}</span>
                  </div>
                </button>
              );
            })}
            {q && !results.length && !unknownDni && <div className="empty">Sin resultados</div>}
            {unknownDni && onNotFound && (
              <button type="button" className="row row-btn cobro-switch" onClick={() => onNotFound(unknownDni)}>
                <IconUserPlus size={22} sw={2.4} />
                <div className="row-main">
                  <span className="row-title">El DNI {fmtDni(unknownDni)} no está inscripto</span>
                  <span className="row-sub">Darlo de alta como alumno nuevo</span>
                </div>
                <IconChevronRight size={20} sw={2.6} />
              </button>
            )}
          </div>
        </>
      ) : (
        <form className="modal-form" onSubmit={submit}>
          <div className="row" style={{ background: 'var(--s2)' }}>
            <StatusDot kind={s!.kind} />
            <div className="row-main">
              <span className="row-title ellipsis">{m.name}</span>
              <span className="row-sub">DNI {fmtDni(m.dni)}</span>
            </div>
            {!initial && (
              <button type="button" className="btn btn-s" style={{ height: 40, background: 'var(--s3)' }} onClick={() => setDni('')}>
                Cambiar
              </button>
            )}
          </div>

          <div className="field">
            <span>Plan</span>
            <Choice label="Plan" options={planOptions(prices, planActive)} value={plan} onChange={setPlan} />
          </div>
          <AmountField
            value={amount}
            onChange={(v) => {
              setAmount(v);
              setError(null);
            }}
            label={mix.on ? 'Monto total' : 'Monto'}
          />
          <PayMethods
            total={Number(amount) || 0}
            method={method}
            onMethod={setMethod}
            mix={mix}
            onMix={(x) => {
              setMix(x);
              setError(null);
            }}
            canMix
          />
          {sinEfectivo && <ElegirComprobante file={foto} onChange={setFoto} disabled={sending} />}
          {error && <div className="form-error">{error}</div>}

          <div className="pay-preview">
            <div>
              <span>Hoy</span>
              <span className="num" style={{ color: statusColor(s!.kind) }}>
                {s!.days}
              </span>
              <span>{statusLabel(s!)}</span>
            </div>
            <span className="pay-arrow">→</span>
            <div>
              <span>Vence {fmtShort(newUntil)}</span>
              <span className="num">{diffDays(newUntil, today)}</span>
              <span>días de cuota</span>
            </div>
          </div>

          <button className="btn btn-y btn-xl" disabled={!Number(amount) || sending || !mixOk}>
            {sending ? 'Guardando…' : `Cobrar ${fmtMoney(Number(amount) || 0)}${mix.on ? ' · 2 medios' : ''}`}
          </button>
        </form>
      )}
    </>
  );
}

/**
 * Alta de un alumno nuevo + primer pago. Se cobra siempre el precio del plan: lo fija la base, no el formulario.
 * `onExisting`: si el DNI ya está inscripto, ofrece renovarle la cuota en vez de darlo de alta.
 */
function NewMemberForm({
  initialDni = '',
  onDone,
  onExisting,
}: {
  initialDni?: string;
  onDone: (dni: string, msg: string) => void;
  onExisting: (dni: string) => void;
}) {
  const { addMember, reactivar, prices, byDni, planActive } = useStore();
  const { role } = useAuth();
  const [dni, setDni] = useState(initialDni);
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [plan, setPlan] = useState<PlanId>(() => planInicial(undefined, planActive));
  const [method, setMethod] = useState<MethodId>('efectivo');
  const [mix, setMix] = useState<Mix>(NO_MIX);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // Solo quien ve el precio puede cambiar el monto y dividir el pago.
  const price = prices ? prices[plan] : 0;
  // Monto a cobrar: arranca en el precio del plan y se puede cambiar (descuento, promo…).
  const [amount, setAmount] = useState(String(price));
  const total = prices ? Number(amount) || 0 : price;
  const a2 = Number(mix.amount2) || 0;
  const mixOk = !mix.on || (a2 > 0 && a2 < total);
  const [foto, setFoto] = useState<File | null>(null);
  const sinEfectivo = method !== 'efectivo' || (mix.on && mix.method2 !== 'efectivo');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    if (mix.on && !mixOk) return setError('Con dos medios de pago, cada uno tiene que ser mayor a cero y entre los dos sumar el monto');
    if (prices && !total) return setError('Falta el monto');
    if (!/^\d{7,8}$/.test(dni)) return setError('El DNI tiene que tener 7 u 8 números');
    const apellido = capitalizarNombre(lastName);
    const nombre = capitalizarNombre(firstName);
    if (!apellido) return setError('Falta el apellido');
    if (!nombre) return setError('Falta el nombre');
    const ya = byDni.get(dni);
    if (ya?.baja) return setError(`${ya.name} está dado de baja: reactivalo en vez de darlo de alta`);
    if (ya) return setError(`Ya hay un alumno con ese DNI: ${ya.name}`);
    setSending(true);
    // Todo alumno nuevo paga en el momento del alta.
    const err = await addMember({
      dni,
      firstName: nombre,
      lastName: apellido,
      phone,
      plan,
      method,
      // Solo se manda si cambió: así, con el precio de lista, la base sigue cobrando el precio del plan.
      ...(prices && total !== price ? { amount: total } : {}),
      ...(mix.on ? { method2: mix.method2, amount2: a2 } : {}),
    });
    if (err) {
      setSending(false);
      return setError(err);
    }
    const aviso = await adjuntarDespues(sinEfectivo ? foto : null, 'Cobros', (f) => fijarComprobanteCobro({ dni }, f), role === 'admin');
    setSending(false);
    onDone(dni, `${nombreCompleto(apellido, nombre)} dado de alta${aviso}`);
  };

  const existing = /^\d{7,8}$/.test(dni) ? byDni.get(dni) : undefined;
  const volver = async (d: string) => {
    if (sending) return;
    setSending(true);
    const err = await reactivar(d);
    setSending(false);
    if (err) return setError(err);
    onExisting(d);
  };

  return (
    <form className="modal-form" onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>DNI</span>
          <input
            className="input num"
            style={{ fontSize: 28, letterSpacing: 1 }}
            inputMode="numeric"
            placeholder="30.123.456"
            value={fmtDni(dni)}
            onChange={(e) => {
              setDni(e.target.value.replace(/\D/g, '').slice(0, 8));
              setError(null);
            }}
            required
            autoFocus={!initialDni}
          />
        </label>
        <label className="field">
          <span>Teléfono</span>
          <input
            className="input"
            inputMode="tel"
            maxLength={30}
            placeholder="11 5555-5555"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
      </div>
      {existing && (
        <button
          type="button"
          className="row row-btn cobro-switch"
          disabled={sending}
          onClick={() => (existing.baja ? void volver(existing.dni) : onExisting(existing.dni))}
        >
          <IconRefresh size={22} sw={2.4} />
          <div className="row-main">
            <span className="row-title ellipsis">
              {existing.baja ? 'Está dado de baja' : 'Ya está inscripto'}: {existing.name}
            </span>
            <span className="row-sub">
              {existing.baja ? 'Reactivarlo y cobrarle la cuota' : 'Renovarle la cuota en vez de darlo de alta'}
            </span>
          </div>
          <IconChevronRight size={20} sw={2.6} />
        </button>
      )}
      <div className="form-grid">
        <label className="field">
          <span>Apellido</span>
          <input
            className="input"
            autoComplete="off"
            autoCapitalize="words"
            maxLength={80}
            placeholder="Traversaro"
            value={lastName}
            onChange={(e) => {
              setLastName(e.target.value);
              setError(null);
            }}
            onBlur={() => setLastName(capitalizarNombre(lastName))}
            required
            autoFocus={!!initialDni}
          />
        </label>
        <label className="field">
          <span>Nombre</span>
          <input
            className="input"
            autoComplete="off"
            autoCapitalize="words"
            maxLength={80}
            placeholder="Nicolás"
            value={firstName}
            onChange={(e) => {
              setFirstName(e.target.value);
              setError(null);
            }}
            onBlur={() => setFirstName(capitalizarNombre(firstName))}
            required
          />
        </label>
      </div>
      <div className="field">
        <span>Plan</span>
        <Choice
          label="Plan"
          options={planOptions(prices, planActive)}
          value={plan}
          onChange={(p) => {
            setPlan(p);
            setMix(NO_MIX);
            setAmount(String(prices ? prices[p] : 0));
          }}
        />
      </div>
      {prices && (
        <>
          <AmountField
            value={amount}
            onChange={(v) => {
              setAmount(v);
              setError(null);
            }}
            label={mix.on ? 'Monto total' : 'Monto'}
          />
          {total !== price && (
            <div className="amount-note">
              <span>
                Precio del plan: <b className="num">{fmtMoney(price)}</b>
                {total > 0 && total < price && ` · descuento de ${fmtMoney(price - total)}`}
              </span>
              <button type="button" onClick={() => setAmount(String(price))}>
                Volver al precio
              </button>
            </div>
          )}
        </>
      )}
      <PayMethods
        total={total}
        method={method}
        onMethod={setMethod}
        mix={mix}
        onMix={(x) => {
          setMix(x);
          setError(null);
        }}
        canMix={prices !== null}
      />
      {sinEfectivo && <ElegirComprobante file={foto} onChange={setFoto} disabled={sending} />}
      {error && <div className="form-error">{error}</div>}
      <button className="btn btn-y btn-xl" disabled={sending || !mixOk || !!existing || (!!prices && !total)}>
        {sending
          ? 'Guardando…'
          : prices
            ? `Dar de alta y cobrar ${fmtMoney(total)}${mix.on ? ' · 2 medios' : ''}`
            : 'Dar de alta y registrar el pago'}
      </button>
    </form>
  );
}

type CobroTipo = 'renovar' | 'alta';

/**
 * «Registrar cobro»: primero se elige si es la cuota de alguien ya inscripto o el alta de un alumno nuevo.
 * Si se eligió mal, cada formulario lo detecta por el DNI y ofrece pasar al otro con el DNI ya cargado.
 */
export function CobroModal({
  initialTipo = null,
  initialDni = '',
  onClose,
  onRenewed,
  onCreated,
}: {
  /** Abre directo en renovación o en alta (sin preguntar). */
  initialTipo?: CobroTipo | null;
  /** DNI ya escrito (p. ej. desde la búsqueda del cobro). */
  initialDni?: string;
  onClose: () => void;
  onRenewed: (msg: string) => void;
  onCreated: (dni: string, msg: string) => void;
}) {
  const [tipo, setTipo] = useState<CobroTipo | null>(initialTipo);
  const [dni, setDni] = useState(initialDni);
  // Cambia la key al pasar de un formulario al otro: arranca limpio con el DNI ya cargado.
  const [n, setN] = useState(0);
  const go = (t: CobroTipo | null, d = '') => {
    setDni(d);
    setTipo(t);
    setN((x) => x + 1);
  };

  return (
    <Modal title="Registrar cobro" onClose={onClose}>
      {!tipo ? (
        <div className="cobro-tipos" role="group" aria-label="¿Qué cobro es?">
          <span className="cobro-pregunta">¿Qué cobro es?</span>
          <button type="button" className="cobro-tipo" onClick={() => go('renovar')}>
            <span className="cobro-tipo-icon">
              <IconRefresh size={28} sw={2.4} />
            </span>
            <span className="cobro-tipo-text">
              <b>Renovar cuota</b>
              <span>Ya está inscripto · paga su mes o su plan</span>
            </span>
            <IconChevronRight size={22} sw={2.6} />
          </button>
          <button type="button" className="cobro-tipo is-new" onClick={() => go('alta')}>
            <span className="cobro-tipo-icon">
              <IconUserPlus size={28} sw={2.4} />
            </span>
            <span className="cobro-tipo-text">
              <b>Alumno nuevo</b>
              <span>Primera vez en el gimnasio · alta + primer pago</span>
            </span>
            <IconChevronRight size={22} sw={2.6} />
          </button>
        </div>
      ) : (
        <>
          <div className={`cobro-badge${tipo === 'alta' ? ' is-new' : ''}`}>
            {tipo === 'alta' ? <IconUserPlus size={18} sw={2.4} /> : <IconRefresh size={18} sw={2.4} />}
            <span>{tipo === 'alta' ? 'Alumno nuevo · alta + primer pago' : 'Renovación de cuota'}</span>
            <button type="button" onClick={() => go(null)}>
              Cambiar
            </button>
          </div>
          {tipo === 'renovar' ? (
            <PaymentForm key={n} initial={dni || undefined} onDone={onRenewed} onNotFound={(d) => go('alta', d)} />
          ) : (
            <NewMemberForm key={n} initialDni={dni} onDone={onCreated} onExisting={(d) => go('renovar', d)} />
          )}
        </>
      )}
    </Modal>
  );
}
