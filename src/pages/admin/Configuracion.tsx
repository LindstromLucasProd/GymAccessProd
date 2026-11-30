import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type FormEvent, type ReactElement } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  IconCash,
  IconCheck,
  IconChevronRight,
  IconClock,
  IconLayout,
  IconPlus,
  IconSparkle,
  IconTrash,
  IconUserPlus,
  IconUsers,
  IconVolume,
  IconX,
} from '../../components/Icons';
import { Choice } from '../../components/ui';
import { useStore } from '../../data/store';
import { PLAN_LIST, planDuration, type Plan, type PlanId } from '../../data/types';
import { useNow } from '../../hooks/useNow';
import { fmtHoraEn } from '../../lib/dates';
import { claveAlAzar, crearCuenta, errMsg, MIN_CLAVE, supabase } from '../../lib/supabase';
import { useMarca } from '../../lib/marca';
import { fijarZonaLocal, useZonaGimnasio } from '../../lib/zonaGimnasio';
import { ZONAS, esZonaValida } from '../../lib/zonas';
import { useAdmin } from './AdminContext';
import ConfigMarca from './ConfigMarca';
import ConfigSonido from './ConfigSonido';
import { PageHead, Segmented } from './shared';

type SeccionId = 'planes' | 'marca' | 'zona' | 'sonido' | 'inicio' | 'personal';
type Seccion = { id: SeccionId; titulo: string; desc: string; Icono: (p: { size?: number; sw?: number }) => ReactElement };

const SECCIONES: Seccion[] = [
  { id: 'planes', titulo: 'Planes y precios', desc: 'Qué planes se ofrecen y cuánto cuestan', Icono: IconCash },
  { id: 'marca', titulo: 'Marca', desc: 'Color de la app, contacto y mensajes de tu gimnasio', Icono: IconSparkle },
  { id: 'inicio', titulo: 'Personalizar inicio', desc: 'Qué widgets ver en tu Inicio, de qué tamaño y en qué orden', Icono: IconLayout },
  { id: 'personal', titulo: 'Personal', desc: 'Cuentas de administradores y entrenadores, y su rol', Icono: IconUsers },
  { id: 'sonido', titulo: 'Sonido de la puerta', desc: 'Qué suena cuando alguien entra y cuando no', Icono: IconVolume },
  { id: 'zona', titulo: 'Zona horaria', desc: 'En qué zona se muestran las horas y los días', Icono: IconClock },
];

/**
 * Configuración: solo el administrador. Primero la lista de secciones; cada una se abre en su propia pantalla
 * (/admin/configuracion/<sección>). Personalizar inicio va al editor de widgets.
 */
export default function Configuracion() {
  const { seccion } = useParams();
  const actual = SECCIONES.find((x) => x.id === seccion);
  if (seccion && !actual) return <Navigate to="/admin/configuracion" replace />;
  if (actual) {
    return (
      <main className="page">
        <PageHead title={actual.titulo} back={{ to: '/admin/configuracion', label: 'Configuración' }} />
        <div className="cfg-solo">
          {actual.id === 'planes' && <Precios onPendientes={() => {}} />}
          {actual.id === 'marca' && <ConfigMarca />}
          {actual.id === 'zona' && <Zona preciosPendientes={false} />}
          {actual.id === 'sonido' && <ConfigSonido />}
          {actual.id === 'personal' && <Personal />}
        </div>
      </main>
    );
  }
  return (
    <main className="page">
      <PageHead title="Configuración" />
      <ListaSecciones />
    </main>
  );
}

function ListaSecciones() {
  const { planActive } = useStore();
  const zona = useZonaGimnasio();
  const marca = useMarca();
  const activos = PLAN_LIST.filter((p) => planActive[p.id]).length;
  const valor: Partial<Record<SeccionId, string>> = {
    planes: `${activos} de ${PLAN_LIST.length} activos`,
    marca: marca.nombre,
    zona: ZONAS.find((z) => z.id === zona)?.pais ?? zona,
  };
  return (
    <nav className="cfg-lista" aria-label="Secciones de configuración">
      {SECCIONES.map(({ id, titulo, desc, Icono }) => (
        <Link key={id} to={`/admin/configuracion/${id}`} className="cfg-item">
          <span className="cfg-item-ico" aria-hidden="true">
            <Icono size={22} sw={2.2} />
          </span>
          <span className="cfg-item-txt">
            <b>{titulo}</b>
            <span>{desc}</span>
          </span>
          {valor[id] && <span className="cfg-item-valor">{valor[id]}</span>}
          <IconChevronRight size={20} sw={2.4} />
        </Link>
      ))}
    </nav>
  );
}

// ——— Planes: cuáles se ofrecen y a qué precio ———
function Precios({ onPendientes }: { onPendientes: (hay: boolean) => void }) {
  const { prices, refresh, loading, planActive } = useStore();
  const { toast } = useAdmin();
  const [cambiando, setCambiando] = useState<PlanId | null>(null);
  const cantidadActivos = PLAN_LIST.filter((p) => planActive[p.id]).length;
  const [draft, setDraft] = useState<Record<PlanId, string>>(() =>
    prices
      ? (Object.fromEntries(PLAN_LIST.map((p) => [p.id, String(prices[p.id])])) as Record<PlanId, string>)
      : { mensual: '', trimestral: '', anual: '', dia: '' },
  );
  const [saving, setSaving] = useState(false);
  // Hasta que llegan los precios no hay nada que mostrar: ni «$0» en los campos ni el aviso de «precio mayor a cero».
  const cargando = loading && !prices;

  // Los precios llegan de la base: se copian al formulario al cargar y cada vez que cambian desde afuera.
  // useLayoutEffect: se copian antes de dibujar, así no se ve ni un cuadro con los campos vacíos.
  useLayoutEffect(() => {
    if (prices) setDraft(Object.fromEntries(PLAN_LIST.map((p) => [p.id, String(prices[p.id])])) as Record<PlanId, string>);
  }, [prices]);

  const cambios = useMemo(() => (prices ? PLAN_LIST.filter((p) => Number(draft[p.id]) !== prices[p.id]) : []), [draft, prices]);
  const invalido = PLAN_LIST.some((p) => !(Number(draft[p.id]) > 0));

  const hayPendientes = cambios.length > 0;
  useEffect(() => {
    onPendientes(hayPendientes);
  }, [hayPendientes, onPendientes]);

  const guardar = async () => {
    if (!cambios.length || invalido || saving) return;
    setSaving(true);
    let fallo: string | null = null;
    for (const p of cambios) {
      const { data, error } = await supabase
        .from('planes')
        .update({ precio: Number(draft[p.id]) })
        .eq('id', p.id)
        .select('id');
      if (error || !data?.length) {
        fallo = error ? errMsg(error) : 'No tenés permiso para cambiar precios';
        break;
      }
    }
    await refresh();
    setSaving(false);
    toast(fallo ? `No se pudo guardar: ${fallo}` : cambios.length === 1 ? 'Precio guardado' : 'Precios guardados', !!fallo);
  };

  // Activar o desactivar un plan se guarda al instante (no espera al botón de los precios).
  const cambiarActivo = async (p: Plan) => {
    if (cambiando) return;
    const activar = !planActive[p.id];
    setCambiando(p.id);
    const { data, error } = await supabase.from('planes').update({ activo: activar }).eq('id', p.id).select('id');
    await refresh();
    setCambiando(null);
    const fallo = error ? errMsg(error) : !data?.length ? 'No tenés permiso para cambiar los planes' : null;
    toast(
      fallo
        ? `No se pudo cambiar: ${fallo}`
        : activar
          ? `Plan ${p.short} activado`
          : `Plan ${p.short} desactivado: ya no se ofrece en altas ni cobros`,
      !!fallo,
    );
  };

  return (
    <section className="card cfg-card">
      <p className="row-sub">
        Activá los planes que ofrecés. Un plan desactivado deja de aparecer en las altas y los cobros nuevos; los alumnos que ya lo tienen y
        los cobros hechos no cambian. Siempre tiene que haber uno activo.
      </p>
      <ul className="rows cfg-prices" aria-busy={cargando}>
        {cargando &&
          PLAN_LIST.map((p, i) => (
            <li key={p.id} className="row" aria-hidden="true">
              <div className="row-main">
                <span className="esq" style={{ width: 110 + i * 18, height: 16 }} />
                <span className="esq" style={{ width: 54, height: 12, marginTop: 6 }} />
              </div>
              <span className="esq" style={{ width: 96, height: 24 }} />
              <span className="esq" style={{ width: 120, height: 40 }} />
            </li>
          ))}
        {!cargando &&
          PLAN_LIST.map((p) => (
            <li key={p.id} className={`row${planActive[p.id] ? '' : ' is-off'}`}>
              <div className="row-main">
                <span className="row-title">{p.label}</span>
                <span className="row-sub">
                  {planDuration(p)}
                  {!planActive[p.id] && ' · desactivado'}
                </span>
              </div>
              <label
                className="switch"
                title={
                  planActive[p.id] && cantidadActivos === 1
                    ? 'Tiene que haber al menos un plan activo'
                    : planActive[p.id]
                      ? 'Desactivar este plan'
                      : 'Activar este plan'
                }
              >
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={`Plan ${p.label} activo`}
                  checked={planActive[p.id]}
                  disabled={cambiando !== null || (loading && !prices) || (planActive[p.id] && cantidadActivos === 1)}
                  onChange={() => cambiarActivo(p)}
                />
                <span className="switch-track" aria-hidden="true" />
                <span className="switch-label">{planActive[p.id] ? 'Activo' : 'Apagado'}</span>
              </label>
              <label className="cfg-money">
                <span aria-hidden="true">$</span>
                <input
                  className="input num"
                  inputMode="numeric"
                  aria-label={`Precio del plan ${p.label}`}
                  value={draft[p.id] ? Number(draft[p.id]).toLocaleString('es-AR') : ''}
                  onChange={(e) => setDraft((d) => ({ ...d, [p.id]: e.target.value.replace(/\D/g, '').slice(0, 8) }))}
                  placeholder="0"
                  disabled={loading && !prices}
                />
              </label>
            </li>
          ))}
      </ul>
      <button className="btn btn-y" onClick={guardar} disabled={!cambios.length || invalido || saving || cargando}>
        <IconCheck size={20} sw={3} />
        <span>
          {cargando
            ? 'Cargando…'
            : saving
              ? 'Guardando…'
              : cambios.length
                ? `Guardar ${cambios.length === 1 ? 'el cambio' : `${cambios.length} cambios`}`
                : 'Sin cambios'}
        </span>
      </button>
      {invalido && !cargando && <span className="form-error">Todos los planes necesitan un precio mayor a cero</span>}
    </section>
  );
}

// ——— Zona horaria ———
function Zona({ preciosPendientes }: { preciosPendientes: boolean }) {
  const zonaActual = useZonaGimnasio();
  const ahora = useNow(60_000);
  const { toast } = useAdmin();
  const [draft, setDraft] = useState<string>(zonaActual);
  const [saving, setSaving] = useState(false);

  // La selección arranca en la zona guardada y vuelve a ella si cambia desde afuera.
  useEffect(() => {
    setDraft(zonaActual);
  }, [zonaActual]);

  const cambio = draft !== zonaActual;

  const guardar = async () => {
    if (!cambio || saving) return;
    if (preciosPendientes && !window.confirm('Tenés precios sin guardar. Si seguís, se descartan.')) return;
    setSaving(true);
    const { data, error } = await supabase.rpc('fijar_zona_gimnasio', { p_zona: draft });
    if (error) {
      // Se mantiene la opción elegida para que se pueda reintentar.
      setSaving(false);
      toast(`No se pudo guardar: ${errMsg(error)}`, true);
      return;
    }
    const nueva = esZonaValida(data) ? data : draft;
    setSaving(false);
    toast('Zona horaria guardada');
    // Cambia la zona en vivo y la caché queda con ella; una consulta vieja en vuelo ya no la pisa.
    fijarZonaLocal(nueva);
  };

  return (
    <section className="card cfg-card" aria-label="Zona horaria">
      <p className="row-sub">Las horas y los días de la app se muestran en esta zona, en cualquier PC o celular.</p>
      <div className="cfg-zonas">
        <Choice
          label="Zona horaria del gimnasio"
          // Cada opción se anuncia con el país; la hora queda como descripción (aria-describedby en Choice).
          options={ZONAS.map((z) => ({
            id: z.id,
            label: z.pais,
            sub: <span className="cfg-zona-hora">{fmtHoraEn(z.id, ahora.getTime())}</span>,
          }))}
          value={draft}
          onChange={setDraft}
        />
      </div>
      <button className="btn btn-y" onClick={guardar} disabled={!cambio || saving}>
        <IconCheck size={20} sw={3} />
        <span>{saving ? 'Guardando…' : cambio ? 'Guardar' : 'Sin cambios'}</span>
      </button>
    </section>
  );
}

// ——— Personal: administradores y entrenadores en una sola lista; el rol de cada cuenta se configura acá ———
type Rol = 'administrador' | 'personal';
type Persona = { usuario_id: string; nombre: string; email: string | null; rol: Rol; puede_alta: boolean };

const ROL_TEXTO: Record<Rol, string> = { administrador: 'Administrador', personal: 'Entrenador' };

function Personal() {
  const { toast } = useAdmin();
  const [lista, setLista] = useState<Persona[] | null>(null);
  const [yo, setYo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null); // usuario_id en el que se está trabajando
  const [quitar, setQuitar] = useState<string | null>(null); // pide confirmación
  const [cambioRol, setCambioRol] = useState<{ id: string; rol: Rol } | null>(null); // pide confirmación

  const cargar = useCallback(async () => {
    const { data, error: e } = await supabase.from('personal').select('usuario_id,nombre,email,rol,puede_alta').order('nombre');
    if (e) setError(errMsg(e));
    else {
      setError(null);
      // Primero los administradores, después los entrenadores; cada grupo por nombre.
      setLista(
        (data as Persona[]).sort(
          (a, b) => (a.rol === b.rol ? 0 : a.rol === 'administrador' ? -1 : 1) || a.nombre.localeCompare(b.nombre, 'es'),
        ),
      );
    }
  }, []);
  useEffect(() => {
    void cargar();
    void supabase.auth.getSession().then(({ data }) => setYo(data.session?.user.id ?? null));
  }, [cargar]);

  const cambiarPermiso = async (t: Persona) => {
    setOcupado(t.usuario_id);
    const { error: e } = await supabase.rpc('personal_actualizar', { p_usuario: t.usuario_id, p_puede_alta: !t.puede_alta });
    await cargar();
    setOcupado(null);
    toast(
      e
        ? `No se pudo cambiar: ${errMsg(e)}`
        : !t.puede_alta
          ? `${t.nombre} ahora puede cobrar y dar de alta alumnos`
          : `${t.nombre} ya no puede cobrar ni dar de alta alumnos`,
      !!e,
    );
  };

  const aplicarRol = async (t: Persona, rol: Rol) => {
    setOcupado(t.usuario_id);
    const { error: e } = await supabase.rpc('personal_cambiar_rol', { p_usuario: t.usuario_id, p_rol: rol });
    await cargar();
    setOcupado(null);
    setCambioRol(null);
    toast(
      e
        ? `No se pudo cambiar el rol: ${errMsg(e)}`
        : `${t.nombre} ahora es ${ROL_TEXTO[rol].toLowerCase()} · el cambio le llega la próxima vez que ingrese`,
      !!e,
    );
  };

  const sacar = async (t: Persona) => {
    setOcupado(t.usuario_id);
    const { error: e } = await supabase.rpc('personal_quitar', { p_usuario: t.usuario_id });
    await cargar();
    setOcupado(null);
    setQuitar(null);
    toast(e ? `No se pudo quitar: ${errMsg(e)}` : `${t.nombre} ya no tiene acceso`, !!e);
  };

  return (
    <section className="card cfg-card">
      <p className="row-sub">
        Cada cuenta tiene un rol. El <b>administrador</b> ve y puede hacer todo: cobros, precios, ingresos, estadísticas y las cuentas del
        personal. El <b>entrenador</b> ve la lista de alumnos y las rutinas; si le das el permiso «Cobros», también da de alta alumnos,
        cobra cuotas y ve los precios. Siempre queda al menos un administrador.
      </p>

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      <ul className="rows">
        {lista?.map((t) => {
          const esYo = t.usuario_id === yo;
          const ocup = ocupado === t.usuario_id;
          return (
            <li key={t.usuario_id} className="row cfg-person">
              <div className="row-main">
                <span className="row-title ellipsis">
                  {t.nombre}
                  {esYo && <span className="cfg-tag">Vos</span>}
                </span>
                <span className="row-sub ellipsis">{t.email ?? 'sin email'}</span>
              </div>
              {esYo ? (
                <span className="cfg-rol-fijo">{ROL_TEXTO[t.rol]}</span>
              ) : quitar === t.usuario_id ? (
                <div className="cfg-confirm">
                  <button className="btn" style={{ background: 'var(--no)', color: '#fff' }} onClick={() => sacar(t)} disabled={ocup}>
                    Sí, quitar
                  </button>
                  <button className="btn btn-s" onClick={() => setQuitar(null)}>
                    No
                  </button>
                </div>
              ) : (
                <>
                  <select
                    className="input cfg-rol"
                    aria-label={`Rol de ${t.nombre}`}
                    value={t.rol}
                    disabled={ocup}
                    onChange={(e) => setCambioRol({ id: t.usuario_id, rol: e.target.value as Rol })}
                  >
                    <option value="personal">{ROL_TEXTO.personal}</option>
                    <option value="administrador">{ROL_TEXTO.administrador}</option>
                  </select>
                  {t.rol === 'personal' && (
                    <label className="switch" title="Puede dar de alta alumnos, cobrar cuotas y ver los precios">
                      <input type="checkbox" role="switch" checked={t.puede_alta} disabled={ocup} onChange={() => cambiarPermiso(t)} />
                      <span className="switch-track" aria-hidden="true" />
                      <span className="switch-label">Cobros</span>
                    </label>
                  )}
                  <button
                    className="icon-btn"
                    onClick={() => setQuitar(t.usuario_id)}
                    aria-label={`Quitar a ${t.nombre}`}
                    title="Quitar acceso"
                  >
                    <IconTrash size={18} sw={2.2} />
                  </button>
                </>
              )}
              {cambioRol?.id === t.usuario_id && (
                <div className="cfg-rol-confirm" role="alertdialog" aria-label={`Cambiar el rol de ${t.nombre}`}>
                  <span>
                    {cambioRol.rol === 'administrador'
                      ? `${t.nombre} va a poder ver y cambiar todo: cobros, precios, ingresos, estadísticas y las cuentas del personal.`
                      : `${t.nombre} va a ver solo alumnos y rutinas, y sin el permiso de Cobros.`}
                  </span>
                  <div className="cfg-confirm">
                    <button className="btn btn-y" onClick={() => aplicarRol(t, cambioRol.rol)} disabled={ocup}>
                      Sí, hacerlo {ROL_TEXTO[cambioRol.rol].toLowerCase()}
                    </button>
                    <button className="btn btn-s" onClick={() => setCambioRol(null)}>
                      No
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
        {lista && !lista.length && <li className="empty">Todavía no hay cuentas</li>}
        {!lista && !error && <li className="empty">Cargando…</li>}
      </ul>

      {nuevo ? (
        <NuevaCuenta
          onClose={() => setNuevo(false)}
          onDone={async (msg) => {
            setNuevo(false);
            await cargar();
            toast(msg);
          }}
        />
      ) : (
        <button className="btn btn-s btn-add" onClick={() => setNuevo(true)}>
          <IconUserPlus size={20} sw={2.4} />
          <span>Nueva cuenta</span>
        </button>
      )}
    </section>
  );
}

const TEXTOS_CUENTA = {
  entrenador: { nombre: 'Nombre y apellido', email: 'Email (con este ingresa)', boton: 'Crear entrenador', hecho: 'Entrenador creado' },
  administrador: {
    nombre: 'Nombre y apellido',
    email: 'Email (con este ingresa)',
    boton: 'Crear administrador',
    hecho: 'Administrador creado',
  },
} as const;

function NuevaCuenta({ onClose, onDone }: { onClose: () => void; onDone: (msg: string) => void }) {
  const [rol, setRol] = useState<Rol>('personal');
  // Qué cuenta se crea: entrenador o administrador, según el rol elegido.
  const clase = rol === 'administrador' ? 'administrador' : 'entrenador';
  const t = TEXTOS_CUENTA[clase];
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState(claveAlAzar);
  const [alta, setAlta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!nombre.trim()) return setError('Falta el nombre');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('El email no es válido');
    if (clave.length < MIN_CLAVE) return setError(`La contraseña tiene que tener al menos ${MIN_CLAVE} caracteres`);
    setEnviando(true);
    setError(null);
    const err = await crearCuenta({
      tipo: clase,
      email,
      password: clave,
      nombre: nombre.trim(),
      puede_alta: clase === 'entrenador' && alta,
    });
    setEnviando(false);
    if (err) return setError(err);
    onDone(`${t.hecho} · entra en /acceso con ${email.trim()} y la contraseña que anotaste`);
  };

  return (
    <form className="cfg-new" onSubmit={enviar}>
      <div className="cfg-new-head">
        <h3>Nueva cuenta</h3>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Cancelar">
          <IconX size={20} sw={2.4} />
        </button>
      </div>
      <div className="field">
        <span>Rol</span>
        <Segmented
          items={[
            { id: 'personal', label: ROL_TEXTO.personal },
            { id: 'administrador', label: ROL_TEXTO.administrador },
          ]}
          value={rol}
          onChange={setRol}
        />
      </div>
      <label className="field">
        <span>{t.nombre}</span>
        <input
          className="input"
          value={nombre}
          maxLength={80}
          onChange={(e) => setNombre(e.target.value)}
          autoComplete="off"
          autoFocus
          required
        />
      </label>
      <label className="field">
        <span>{t.email}</span>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
      </label>
      <label className="field">
        <span>Contraseña (mínimo {MIN_CLAVE} caracteres; ya va una segura al azar)</span>
        <input
          className="input num"
          type="text"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          autoComplete="new-password"
          minLength={MIN_CLAVE}
          maxLength={72}
          spellCheck={false}
          required
        />
      </label>
      <button type="button" className="btn btn-s" onClick={() => setClave(claveAlAzar())}>
        Generar otra contraseña
      </button>
      {clase === 'administrador' && (
        <span className="cfg-warn" role="note">
          Esta cuenta va a poder ver y cambiar todo: cobros, precios, ingresos, estadísticas y las cuentas de los demás.
        </span>
      )}
      {clase === 'entrenador' && (
        <label className="switch switch-row">
          <input type="checkbox" role="switch" checked={alta} onChange={(e) => setAlta(e.target.checked)} />
          <span className="switch-track" aria-hidden="true" />
          <span className="switch-label">Puede dar de alta, cobrar cuotas y ver precios</span>
        </label>
      )}
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <button className="btn btn-y" disabled={enviando}>
        <IconPlus size={20} sw={2.6} />
        <span>{enviando ? 'Creando…' : t.boton}</span>
      </button>
      <span className="row-sub">Anotá la contraseña y pasásela en persona (no por chat): después no se puede ver.</span>
    </form>
  );
}
