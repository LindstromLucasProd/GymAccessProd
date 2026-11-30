import { useCallback, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AuthShell } from '../../components/AuthShell';
import { AuthCard } from '../../components/AuthCard';
import { Keypad, type Key } from '../../components/Keypad';
import { Logo } from '../../components/Logo';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useFinePointer } from '../../hooks/useFinePointer';
import { studentActivate, studentGet, studentLogin, type StudentData } from '../../lib/api';
import { CODIGO_LEN, fmtCodigo, PIN_LEN, pinDebil } from '../../lib/credenciales';
import { fmtDni } from '../../lib/format';
import { useMarca } from '../../lib/marca';

/**
 * Pasos del ingreso. Se arranca en `inicio`, con dos caminos:
 *  · «Iniciar sesión»: dni → pin. Ahí, y solo ahí, está «Olvidé mi contraseña» (`olvido`): le dice que vuelva a pedir el
 *    código de activación en la administración y, cuando lo tiene, sigue por codigo → nuevo → repetir.
 *  · «Registrarse» (alumno nuevo): dni → codigo → nuevo → repetir. Con el código de activación el alumno crea su propio PIN.
 *    Nadie más lo ve: en la base queda solo el hash.
 */
type Paso = 'inicio' | 'dni' | 'pin' | 'olvido' | 'codigo' | 'nuevo' | 'repetir';
type Camino = 'sesion' | 'registro';
/** Los pasos en los que se escriben números. */
type PasoNumerico = Exclude<Paso, 'inicio' | 'olvido'>;

const LARGO: Record<PasoNumerico, number> = { dni: 8, pin: PIN_LEN, codigo: CODIGO_LEN, nuevo: PIN_LEN, repetir: PIN_LEN };
const MINIMO: Record<PasoNumerico, number> = { dni: 7, pin: PIN_LEN, codigo: CODIGO_LEN, nuevo: PIN_LEN, repetir: PIN_LEN };
/** A qué paso se vuelve. El del código depende del camino por el que se llegó. */
const anterior = (paso: Paso, camino: Camino): Paso => {
  switch (paso) {
    case 'inicio':
    case 'dni':
      return 'inicio';
    case 'pin':
      return 'dni';
    case 'olvido':
      return 'pin';
    case 'codigo':
      return camino === 'registro' ? 'dni' : 'olvido';
    case 'nuevo':
      return 'codigo';
    case 'repetir':
      return 'nuevo';
  }
};
const TITULO: Record<Paso, string> = {
  inicio: 'Bienvenido',
  dni: 'Ingresá con tu DNI',
  pin: 'Ahora tu PIN',
  olvido: 'Olvidé mi contraseña',
  codigo: 'Código de activación',
  nuevo: 'Creá tu PIN',
  repetir: 'Repetí tu PIN',
};
const ETIQUETA: Record<PasoNumerico, string> = {
  dni: 'Tu DNI',
  pin: 'Tu PIN',
  codigo: 'Código de activación',
  nuevo: 'Tu PIN nuevo',
  repetir: 'Repetí tu PIN nuevo',
};
const VACIO: Record<PasoNumerico, string> = {
  dni: '— — —',
  pin: '• • • • • •',
  codigo: '— — — —  — — — —',
  nuevo: '• • • • • •',
  repetir: '• • • • • •',
};

/**
 * Ingreso del alumno: elige iniciar sesión (DNI + su PIN de 6 números) o registrarse (DNI + código de activación, y crea el PIN).
 * El DNI solo no alcanza (no es un secreto: está en muchos papeles).
 *  · Celular / tablet (táctil): teclado numérico grande en pantalla.
 *  · PC (mouse y teclado): una caja para escribir, sin teclado en pantalla.
 */
export default function StudentLogin({ onLogin }: { onLogin: (data: StudentData) => void }) {
  const fine = useFinePointer();
  const { whatsapp } = useMarca();
  const consultaWa = whatsapp && (
    <a className="link-btn" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer">
      escribinos por WhatsApp
    </a>
  );
  const [paso, setPaso] = useState<Paso>('inicio');
  const [camino, setCamino] = useState<Camino>('sesion');
  const dniRef = useRef('');
  const codigoRef = useRef('');
  const pinNuevoRef = useRef('');
  const ref = useRef('');
  const busy = useRef(false);
  const [input, setInputState] = useState('');
  const [error, setError] = useState<string | false>(false);
  const [sending, setSending] = useState(false);
  /** Ya ingresó (hay sesión) pero falló la carga de sus datos: solo se reintenta la carga. */
  const [sinDatos, setSinDatos] = useState(false);
  const setInput = (v: string) => {
    ref.current = v;
    setInputState(v);
  };
  /** null en las pantallas que no piden números (inicio y «Olvidé mi contraseña»). */
  const numerico = paso === 'inicio' || paso === 'olvido' ? null : paso;
  const max = numerico ? LARGO[numerico] : 0;

  /** Pasa a otro paso. Volver al DNI lo deja escrito; los demás arrancan vacíos. */
  const ir = (p: Paso, msg: string | false = false) => {
    setPaso(p);
    setInput(p === 'dni' ? dniRef.current : '');
    setError(msg);
  };

  const elegir = (c: Camino) => {
    setCamino(c);
    ir('dni');
  };

  const ocupar = (tarea: Promise<unknown>) => {
    busy.current = true;
    setSending(true);
    tarea.finally(() => {
      busy.current = false;
      setSending(false);
    });
  };

  const cargar = () =>
    studentGet()
      .then((data) => {
        if (data) return onLogin(data);
        setSinDatos(false);
        ir('inicio', 'No se pudo entrar. Probá de nuevo.');
      })
      .catch(() => setSinDatos(true));

  const entrar = (accion: Promise<string | false>) =>
    ocupar(
      accion.then(
        (msg) => (msg ? undefined : cargar()),
        () => setError('Sin conexión · probá de nuevo'),
      ),
    );

  /** Confirma lo escrito (igual para el teclado y para la caja). */
  const enter = useCallback(
    (v: string) => {
      if (busy.current || !v) return;
      switch (paso) {
        case 'dni':
          if (v.length < 7) return setError('El DNI tiene 7 u 8 números');
          dniRef.current = v;
          return ir(camino === 'registro' ? 'codigo' : 'pin');
        case 'pin':
          if (v.length !== PIN_LEN) return setError(`El PIN tiene ${PIN_LEN} números`);
          return entrar(
            studentLogin(dniRef.current, v).then((msg) => {
              if (msg) {
                setInput('');
                setError(msg);
              }
              return msg ?? false;
            }),
          );
        case 'codigo':
          if (v.length !== CODIGO_LEN) return setError(`El código tiene ${CODIGO_LEN} números`);
          codigoRef.current = v;
          return ir('nuevo');
        case 'nuevo':
          if (v.length !== PIN_LEN) return setError(`El PIN tiene ${PIN_LEN} números`);
          if (pinDebil(v, dniRef.current)) {
            setInput('');
            return setError('Ese PIN es muy fácil de adivinar. Evitá 123456, 111111 o el final de tu DNI.');
          }
          pinNuevoRef.current = v;
          return ir('repetir');
        case 'repetir':
          if (v !== pinNuevoRef.current) return ir('nuevo', 'Los dos PIN no coinciden. Elegilo de nuevo.');
          return entrar(
            studentActivate(dniRef.current, codigoRef.current, v).then((r) => {
              if (r) ir(r.campo === 'pin' ? 'nuevo' : 'codigo', r.mensaje);
              return r ? r.mensaje : false;
            }),
          );
      }
    },
    [onLogin, paso, camino], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const press = useCallback(
    (k: Key) => {
      if (busy.current) return;
      const v = ref.current;
      setError(false);
      if (k === 'del') {
        if (!v) ir(anterior(paso, camino));
        else setInput(v.slice(0, -1));
      } else if (k === 'ok') enter(v);
      else if (v.length < max) setInput(v + k);
    },
    [enter, max, paso, camino], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    enter(ref.current);
  };

  const oculto = paso === 'pin' || paso === 'nuevo' || paso === 'repetir';
  const mostrar = !numerico ? '' : !input ? VACIO[numerico] : paso === 'dni' ? fmtDni(input) : paso === 'codigo' ? fmtCodigo(input) : '';
  const accion = sending
    ? paso === 'repetir'
      ? 'Activando…'
      : 'Entrando…'
    : paso === 'pin'
      ? 'Entrar'
      : paso === 'repetir'
        ? 'Activar'
        : 'Seguir';
  const volver = (
    <button type="button" className="link-btn" onClick={() => ir(anterior(paso, camino))}>
      Volver
    </button>
  );
  const dniLinea = (
    <>
      DNI {fmtDni(dniRef.current)} ·{' '}
      <button type="button" className="link-btn" onClick={() => ir('dni')}>
        cambiar
      </button>
    </>
  );
  const descripcion: Record<Paso, ReactNode> = {
    inicio: (
      <>
        ¿Es tu primera vez? Tocá «Registrarse».
        {consultaWa && (
          <>
            <br />
            ¿Dudas? {consultaWa}
          </>
        )}
      </>
    ),
    dni: (
      <>
        {camino === 'registro' ? 'Después te pedimos tu código de activación' : 'Después te pedimos tu PIN de 6 números'} · {volver}
      </>
    ),
    pin: (
      <>
        {dniLinea}
        <br />
        <button type="button" className="link-btn" onClick={() => ir('olvido')}>
          Olvidé mi contraseña
        </button>
      </>
    ),
    olvido: dniLinea,
    codigo: (
      <>
        {dniLinea}
        <br />
        Poné el código de 8 números que te dio la administración del gimnasio.
        {camino === 'registro' && <> ¿No tenés? Pedilo ahí{consultaWa && <> o {consultaWa}</>}.</>} · {volver}
      </>
    ),
    nuevo: <>Elegí 6 números que te acuerdes. Con tu DNI y este PIN vas a entrar siempre. · {volver}</>,
    repetir: (
      <>
        Escribilo otra vez para confirmarlo ·{' '}
        <button type="button" className="link-btn" onClick={() => ir('nuevo')}>
          elegir otro
        </button>
      </>
    ),
  };

  let pie: ReactNode;
  if (paso === 'inicio') {
    pie = (
      <>
        <button type="button" className="wk-cta" onClick={() => elegir('sesion')}>
          Iniciar sesión
        </button>
        <button type="button" className="wk-cta auth-alt" onClick={() => elegir('registro')}>
          Registrarse
        </button>
      </>
    );
  } else if (paso === 'olvido') {
    pie = (
      <>
        <button type="button" className="wk-cta" onClick={() => ir('codigo')}>
          Ya tengo el código
        </button>
        <button type="button" className="wk-cta auth-alt" onClick={() => ir('pin')}>
          Volver
        </button>
      </>
    );
  } else if (fine) {
    pie = (
      <button className="wk-cta" form="dni-form" disabled={!numerico || sending || input.length < MINIMO[numerico]}>
        {accion}
      </button>
    );
  }

  let cuerpo: ReactNode = null;
  if (paso === 'olvido') {
    cuerpo = (
      <p className="auth-aviso">
        Volvé a pedir tu código de activación en la administración del gimnasio{consultaWa && <> o {consultaWa}</>}. Con ese código creás un
        PIN nuevo.
      </p>
    );
  } else if (numerico && fine) {
    cuerpo = (
      <form id="dni-form" className="auth-dni" onSubmit={submit}>
        <input
          key={paso}
          className="input num"
          inputMode="numeric"
          type={oculto ? 'password' : 'text'}
          autoComplete={paso === 'pin' ? 'current-password' : paso === 'nuevo' || paso === 'repetir' ? 'new-password' : 'off'}
          autoFocus
          placeholder={paso === 'dni' ? '30.123.456' : paso === 'codigo' ? '8 números' : '6 números'}
          aria-label={ETIQUETA[numerico]}
          aria-invalid={error ? true : undefined}
          value={paso === 'dni' ? fmtDni(input) : paso === 'codigo' ? fmtCodigo(input) : input}
          onChange={(e) => {
            setInput(e.target.value.replace(/\D/g, '').slice(0, max));
            setError(false);
          }}
        />
        {error && (
          <div className="st-msg is-error" role="alert">
            {error}
          </div>
        )}
      </form>
    );
  } else if (numerico) {
    cuerpo = (
      <>
        <div className="st-display" aria-live="polite">
          {oculto ? (
            <span className="st-pin" role="img" aria-label={`${input.length} de ${PIN_LEN} números`}>
              {Array.from({ length: PIN_LEN }, (_, i) => (
                <i key={i} className={i < input.length ? 'on' : ''} />
              ))}
            </span>
          ) : (
            <span className={paso === 'codigo' ? 'num is-codigo' : 'num'} style={{ color: input ? 'var(--tx)' : 'var(--tx2)' }}>
              {mostrar}
            </span>
          )}
        </div>
        {error && (
          <div className="st-msg is-error" role="alert">
            {error}
          </div>
        )}
        <Keypad onKey={press} okLabel={accion} iconSize={36} className="st-keys" />
      </>
    );
  }

  return (
    <AuthShell variant="alumno">
      <div className="st-top">
        <div className="st-brand">
          <Logo height={34} />
        </div>
        <ThemeToggle className="wk-theme" />
      </div>
      {sinDatos ? (
        <AuthCard
          title="Ya ingresaste"
          description="No pudimos cargar tus datos. Revisá tu conexión y probá de nuevo."
          footer={
            <button type="button" className="wk-cta" disabled={sending} onClick={() => ocupar(cargar())}>
              {sending ? 'Cargando…' : 'Reintentar'}
            </button>
          }
        >
          {null}
        </AuthCard>
      ) : (
        <AuthCard
          className={fine || !numerico ? undefined : 'is-keypad'}
          title={camino === 'sesion' && paso === 'nuevo' ? 'Creá tu PIN nuevo' : TITULO[paso]}
          description={descripcion[paso]}
          // Solo en el inicio: en los demás pasos el título usa todo el ancho y entra en un renglón.
          action={paso === 'inicio' ? <Link to="/acceso">Personal</Link> : undefined}
          footer={pie}
        >
          {cuerpo}
        </AuthCard>
      )}
    </AuthShell>
  );
}
