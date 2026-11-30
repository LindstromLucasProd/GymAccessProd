import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconAlert, IconCheck, IconMessage, IconRefresh } from '../../components/Icons';
import { useAuth } from '../../data/auth';
import { useStore } from '../../data/store';
import type { Member } from '../../data/types';
import { staffAcceso, staffNewCodes } from '../../lib/api';
import { paisDeZona } from '../../lib/caja';
import {
  activo,
  candidatos,
  codigoPendiente,
  DIAS_CODIGO,
  dnisConError,
  dnisInciertos,
  fmtCodigo,
  linkWhatsApp,
  modoDeReintento,
  urlDeLaApp,
  type FilaAcceso,
  type FilaCodigo,
  type FiltroCredenciales,
  type ModoCodigos,
} from '../../lib/credenciales';
import { enviarCodigoPorWhatsApp } from '../../lib/enviarCodigo';
import { fmtDni } from '../../lib/format';
import { useMarca } from '../../lib/marca';
import { primerNombre } from '../../lib/nombres';
import { useZonaGimnasio } from '../../lib/zonaGimnasio';
import { useAdmin } from './AdminContext';
import { BotonesImprimir, useImpresionCodigos, type FormatoHoja } from './HojaCodigos';
import { PageHead } from './shared';
import './credenciales.css';

const FILTROS: { id: FiltroCredenciales; label: string }[] = [
  { id: 'sin_activar_vigente', label: 'Sin activar y al día' },
  { id: 'sin_activar', label: 'Sin activar' },
  { id: 'codigo_pendiente', label: 'Código sin usar' },
  { id: 'todos', label: 'Todos' },
];

const ETIQUETA_ESTADO: Record<FilaCodigo['estado'], string> = {
  nuevo: 'Código nuevo',
  reemplazado: 'Código reemplazado',
  ya_tenia: 'Ya tenía código o cuenta',
  no_existe: 'No existe',
  incierto: 'Hay que regenerar',
  error: 'No se generó',
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Credenciales de la app: genera los códigos de activación de varios alumnos a la vez. Con el código, cada alumno activa su
 * cuenta y crea su propio PIN (el personal nunca lo ve).
 * Los códigos viven solo en el estado de este componente: se borran al salir de la pantalla y no se escriben en el
 * almacenamiento del navegador, ni en la dirección, ni en la consola. En la base queda únicamente el hash.
 */
export default function Credenciales() {
  const { db, today, loading } = useStore();
  const { role } = useAuth();
  const esAdmin = role === 'admin';
  const { protegerSalida, pedirSalida } = useAdmin();
  const marca = useMarca();
  const pais = paisDeZona(useZonaGimnasio());

  const [acceso, setAcceso] = useState<ReadonlyMap<string, FilaAcceso> | null>(null);
  const [errorAcceso, setErrorAcceso] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<FiltroCredenciales>('sin_activar_vigente');
  const [seleccion, setSeleccion] = useState<ReadonlySet<string>>(new Set());
  const [confirmando, setConfirmando] = useState(false);
  const [escrito, setEscrito] = useState('');
  const [progreso, setProgreso] = useState<{ hechos: number; total: number } | null>(null);
  const [filas, setFilas] = useState<FilaCodigo[] | null>(null);
  const [modoUsado, setModoUsado] = useState<ModoCodigos>('nuevos');
  const [enviados, setEnviados] = useState<ReadonlySet<string>>(new Set());

  const miembros = useMemo(() => new Map<string, Member>(db.members.map((m) => [m.dni, m])), [db.members]);

  // ─── Quién activó su cuenta ──────────────────────────────────────────────────────────────────────
  const cargarAcceso = useCallback(async () => {
    setErrorAcceso(null);
    try {
      const f = await staffAcceso();
      setAcceso(new Map(f.map((x) => [x.dni, x])));
    } catch (e) {
      setErrorAcceso((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void cargarAcceso();
  }, [cargarAcceso]);

  // Alumnos que a este usuario le dejan elegir: al que ya activó solo le puede dar un código el administrador.
  const elegible = useCallback((dni: string) => esAdmin || !activo(acceso?.get(dni)), [esAdmin, acceso]);
  const enLista = useMemo(() => (acceso ? candidatos(db.members, acceso, filtro, today) : []), [db.members, acceso, filtro, today]);

  // La selección inicial de cada filtro: todos los que se pueden elegir, salvo en «Todos» (ahí no se elige nada de entrada).
  const elegirFiltro = useCallback(
    (f: FiltroCredenciales) => {
      setFiltro(f);
      setConfirmando(false);
      setSeleccion(
        new Set(
          f === 'todos' || !acceso
            ? []
            : candidatos(db.members, acceso, f, today)
                .filter((m) => elegible(m.dni))
                .map((m) => m.dni),
        ),
      );
    },
    [acceso, db.members, today, elegible],
  );
  const inicializada = useRef(false);
  useEffect(() => {
    if (acceso && !loading && !inicializada.current) {
      inicializada.current = true;
      elegirFiltro('sin_activar_vigente');
    }
  }, [acceso, loading, elegirFiltro]);

  const alternar = (dni: string) =>
    setSeleccion((s) => {
      const n = new Set(s);
      if (!n.delete(dni)) n.add(dni);
      return n;
    });

  // Qué le va a pasar a lo elegido: de eso depende el modo, el aviso y quién puede hacerlo.
  const elegidos = useMemo(() => enLista.filter((m) => seleccion.has(m.dni)), [enLista, seleccion]);
  const resumen = useMemo(() => {
    let nuevos = 0;
    let pendientes = 0;
    let activos = 0;
    for (const m of elegidos) {
      const a = acceso?.get(m.dni);
      if (activo(a)) activos++;
      else if (codigoPendiente(a)) pendientes++;
      else nuevos++;
    }
    return { nuevos, pendientes, activos };
  }, [elegidos, acceso]);
  const modo: ModoCodigos = resumen.activos > 0 ? 'todos' : resumen.pendientes > 0 ? 'sin_uso' : 'nuevos';
  const hayReemplazos = modo !== 'nuevos';
  const confirmado = !hayReemplazos || (confirmando && (modo !== 'todos' || escrito.trim() === String(elegidos.length)));

  // ─── Generar ──────────────────────────────────────────────────────────────────────────────
  const generar = async (dnis: string[], m: ModoCodigos) => {
    setProgreso({ hechos: 0, total: dnis.length });
    try {
      const nuevas = await staffNewCodes(dnis, m, (hechos, total) => setProgreso({ hechos, total }));
      // Un reintento reemplaza solo las filas que reintentó.
      setFilas((previas) => {
        if (!previas) return nuevas;
        const porDni = new Map(nuevas.map((f) => [f.dni, f]));
        return previas.map((f) => porDni.get(f.dni) ?? f);
      });
    } finally {
      setProgreso(null);
      setConfirmando(false);
      setEscrito('');
    }
  };

  const sinEntregar = filas ? filas.filter((f) => f.codigo !== null).length : 0;
  const hayCodigos = sinEntregar > 0;
  // Mientras se generan los lotes ya hay códigos creados en la base que nadie vio: salir también los pierde.
  const generando = progreso !== null;
  const protegido = hayCodigos || generando;

  // ─── Que los códigos no se pierdan de casualidad ─────────────────────────────────────────────
  // Menú, «volver», cerrar sesión y alta pasan por el aviso de AdminLayout.
  useEffect(() => {
    if (!protegido) return;
    protegerSalida(
      generando
        ? 'Se están generando los códigos: si salís ahora, los de los lotes ya confirmados quedan creados pero no se pueden volver a ver. Los reemplazás después con el filtro «Código sin usar».'
        : `Hay ${plural(sinEntregar, 'código', 'códigos')} sin entregar: si salís, no se pueden volver a ver.`,
    );
    return () => protegerSalida(null);
  }, [protegido, generando, sinEntregar, protegerSalida]);
  // Cerrar o recargar la pestaña.
  useEffect(() => {
    if (!protegido) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [protegido]);
  // «Atrás» del navegador: una entrada de historial de más (centinela) que se repone y abre el mismo aviso.
  const centinela = useRef(false);
  useEffect(() => {
    if (!protegido) return;
    // Solo se vigila «atrás» mientras la pantalla sigue en su ruta: si ya cambió, no se repone el centinela ni se abre el aviso.
    const ruta = window.location.pathname;
    window.history.pushState(window.history.state, '');
    centinela.current = true;
    const alVolver = () => {
      if (!centinela.current || window.location.pathname !== ruta) return;
      window.history.pushState(window.history.state, '');
      pedirSalida(() => {
        centinela.current = false;
        window.history.go(-2);
      });
    };
    window.addEventListener('popstate', alVolver);
    return () => {
      centinela.current = false;
      window.removeEventListener('popstate', alVolver);
    };
  }, [protegido, pedirSalida]);

  const terminar = () => {
    if (centinela.current) {
      centinela.current = false;
      window.history.back();
    }
    setFilas(null);
    setEnviados(new Set());
    setSeleccion(new Set());
    inicializada.current = false;
    void cargarAcceso();
  };

  // ─── Enviar por WhatsApp: abre el chat con el mensaje ya escrito ──
  const enviar = (f: FilaCodigo) => {
    const m = miembros.get(f.dni);
    if (!m || !f.codigo) return;
    setEnviados((s) => new Set(s).add(f.dni));
    enviarCodigoPorWhatsApp({
      telefono: m.phone,
      pais,
      nombre: primerNombre(m),
      codigo: f.codigo,
      gimnasio: marca.nombre,
      url: urlDeLaApp(window.location.origin),
    });
  };

  // ─── Impresión (la hoja solo existe en el DOM mientras haya códigos) ──────────────────────────
  const paraImprimir = useMemo(
    () =>
      (filas ?? []).flatMap((f) =>
        f.codigo ? [{ dni: f.dni, nombre: miembros.get(f.dni)?.name ?? fmtDni(f.dni), codigo: f.codigo }] : [],
      ),
    [filas, miembros],
  );
  const { hoja, imprimir } = useImpresionCodigos(paraImprimir, marca.nombre, urlDeLaApp(window.location.origin));

  // ─── Pantalla ─────────────────────────────────────────────────────────────────────────────
  const inciertos = filas ? dnisInciertos(filas) : [];
  const conError = filas ? dnisConError(filas) : [];

  return (
    <main className="page cred">
      <PageHead title="Credenciales de la app" back={{ to: '/admin/alumnos', label: 'Alumnos' }} />

      {progreso && (
        <p className="cred-progreso" role="status" aria-live="polite">
          Generando códigos: {progreso.hechos} de {progreso.total}…
        </p>
      )}

      {filas ? (
        <Resultado
          filas={filas}
          miembros={miembros}
          pais={pais}
          enviados={enviados}
          modoUsado={modoUsado}
          ocupado={progreso !== null}
          inciertos={inciertos}
          conError={conError}
          onEnviar={enviar}
          onImprimir={imprimir}
          onReintentarInciertos={() => void generar(inciertos, modoDeReintento(modoUsado, 'incierto'))}
          onReintentarErrores={() => void generar(conError, modoDeReintento(modoUsado, 'error'))}
          onTerminar={terminar}
        />
      ) : (
        <>
          <p className="cred-intro">
            Elegí a quiénes les generás el código de activación. Cada uno entra a la app con su DNI y ese código, y ahí crea su propio PIN.
            El código se ve <strong>una sola vez</strong>, sirve una sola vez y vence en {DIAS_CODIGO} días.
          </p>

          <div className="chips" role="group" aria-label="Quiénes se muestran">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip${filtro === f.id ? ' is-on' : ''}`}
                aria-pressed={filtro === f.id}
                onClick={() => elegirFiltro(f.id)}
              >
                <span>{f.label}</span>
              </button>
            ))}
          </div>

          {errorAcceso && (
            <div className="cred-alerta" role="alert">
              <IconAlert size={20} sw={2} />
              <span>No pudimos ver quién activó su cuenta: {errorAcceso}</span>
              <button type="button" className="btn btn-s" onClick={() => void cargarAcceso()}>
                <IconRefresh size={18} sw={2} /> Reintentar
              </button>
            </div>
          )}

          {(loading || (!acceso && !errorAcceso)) && <p className="cred-vacio">Cargando…</p>}

          {acceso && !loading && (
            <section className="card cred-lista" aria-label="Alumnos">
              <div className="cred-barra">
                <span className="cred-contador" aria-live="polite">
                  {elegidos.length} de {plural(enLista.length, 'alumno', 'alumnos')} elegidos
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setSeleccion(new Set(enLista.filter((m) => elegible(m.dni)).map((m) => m.dni)))}
                  disabled={enLista.length === 0}
                >
                  Elegir todos
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setSeleccion(new Set())} disabled={seleccion.size === 0}>
                  Quitar la selección
                </button>
              </div>

              {enLista.length === 0 ? (
                <p className="cred-vacio">
                  {filtro === 'sin_activar_vigente'
                    ? 'Todos los alumnos con la cuota al día ya activaron su cuenta o tienen su código.'
                    : 'No hay alumnos en este grupo.'}
                </p>
              ) : (
                <ul className="cred-filas">
                  {enLista.map((m) => {
                    const a = acceso.get(m.dni);
                    const bloqueadoParaMi = !elegible(m.dni);
                    return (
                      <li key={m.dni}>
                        <label className={`cred-fila${bloqueadoParaMi ? ' is-off' : ''}`}>
                          <input
                            type="checkbox"
                            checked={seleccion.has(m.dni)}
                            disabled={bloqueadoParaMi}
                            onChange={() => alternar(m.dni)}
                          />
                          <span className="cred-nombre">{m.name}</span>
                          <span className="cred-dni num">{fmtDni(m.dni)}</span>
                          <span className="cred-estado">
                            {activo(a) ? 'Activa' : codigoPendiente(a) ? 'Código sin usar' : 'Sin activar'}
                            {a?.bloqueado ? ' · bloqueado' : ''}
                          </span>
                          {bloqueadoParaMi && (
                            <span className="cred-razon">Ya activó: solo el administrador puede darle un código nuevo</span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {acceso && !loading && (
            <section className="cred-accion" aria-label="Generar">
              {elegidos.length > 0 && (
                <p className="cred-detalle">
                  {[
                    resumen.nuevos > 0 && `${plural(resumen.nuevos, 'código nuevo', 'códigos nuevos')}`,
                    resumen.pendientes > 0 &&
                      `${plural(resumen.pendientes, 'código sin usar que se reemplaza', 'códigos sin usar que se reemplazan')}`,
                    resumen.activos > 0 && `${plural(resumen.activos, 'cuenta ya activa', 'cuentas ya activas')}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}

              {hayReemplazos && elegidos.length > 0 && (
                <div className="cred-aviso" role="group" aria-label="Antes de reemplazar">
                  <p>
                    Si ya le entregaste un código a alguno de estos alumnos y todavía no lo usó, el anterior deja de servir: tenés que darle
                    el nuevo.
                  </p>
                  {modo === 'todos' && (
                    <>
                      <p>
                        Los que ya activaron, cuando usen el código nuevo, crean otro PIN: el actual deja de servir y se les cierra la
                        sesión en todos sus teléfonos.
                      </p>
                      <label className="cred-confirma" htmlFor="cred-cantidad">
                        Para seguir, escribí cuántos alumnos son ({elegidos.length})
                      </label>
                      <input
                        id="cred-cantidad"
                        className="input"
                        inputMode="numeric"
                        autoComplete="off"
                        value={escrito}
                        onChange={(e) => setEscrito(e.target.value.replace(/\D/g, ''))}
                      />
                    </>
                  )}
                  {!confirmando && (
                    <button type="button" className="btn btn-s" onClick={() => setConfirmando(true)}>
                      Entendido, quiero reemplazarlos
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                className="btn btn-y cred-generar"
                disabled={elegidos.length === 0 || !confirmado || progreso !== null}
                onClick={() => {
                  // El modo de la corrida queda fijo: los reintentos lo leen de acá y no lo cambian.
                  setModoUsado(modo);
                  void generar(
                    elegidos.map((m) => m.dni),
                    modo,
                  );
                }}
              >
                Generar {plural(elegidos.length, 'código', 'códigos')}
              </button>
            </section>
          )}
        </>
      )}
      {hoja}
    </main>
  );
}

function Resultado({
  filas,
  miembros,
  pais,
  enviados,
  modoUsado,
  ocupado,
  inciertos,
  conError,
  onEnviar,
  onImprimir,
  onReintentarInciertos,
  onReintentarErrores,
  onTerminar,
}: {
  filas: FilaCodigo[];
  miembros: ReadonlyMap<string, Member>;
  pais: ReturnType<typeof paisDeZona>;
  enviados: ReadonlySet<string>;
  modoUsado: ModoCodigos;
  ocupado: boolean;
  inciertos: string[];
  conError: string[];
  onEnviar: (f: FilaCodigo) => void;
  onImprimir: (f: FormatoHoja) => void;
  onReintentarInciertos: () => void;
  onReintentarErrores: () => void;
  onTerminar: () => void;
}) {
  const conCodigo = filas.filter((f) => f.codigo !== null);
  return (
    <>
      <div className="cred-aviso cred-aviso--fijo" role="status">
        <IconAlert size={20} sw={2} />
        <p>
          <strong>Estos códigos se ven solo ahora.</strong> Entregalos antes de salir de esta pantalla. «Enviar» abre WhatsApp con el
          mensaje ya escrito: solo falta enviarlo.
        </p>
      </div>

      <div className="cred-acciones">
        {inciertos.length > 0 && (
          <button type="button" className="btn btn-s" disabled={ocupado} onClick={onReintentarInciertos}>
            <IconRefresh size={18} sw={2} /> Regenerar los {inciertos.length} sin respuesta
          </button>
        )}
        {conError.length > 0 && (
          <button type="button" className="btn btn-s" disabled={ocupado} onClick={onReintentarErrores}>
            <IconRefresh size={18} sw={2} /> Reintentar los {conError.length} que fallaron
          </button>
        )}
        <button type="button" className="btn btn-y cred-listo" disabled={ocupado} onClick={onTerminar}>
          <IconCheck size={18} sw={2.4} /> Listo, ya los entregué
        </button>
      </div>
      <BotonesImprimir onImprimir={onImprimir} />
      {inciertos.length > 0 && (
        <p className="cred-detalle">
          Se cortó la conexión en {plural(inciertos.length, 'alumno', 'alumnos')}: puede que la base les haya guardado el código sin que lo
          veamos. «Regenerar» les da uno nuevo
          {modoUsado === 'todos' ? ' a los que no activaron. A los que ya habían activado no los toca: volvé a elegirlos en «Todos».' : '.'}
        </p>
      )}
      <p className="cred-detalle">
        {plural(conCodigo.length, 'código generado', 'códigos generados')}
        {modoUsado === 'nuevos' ? '' : ' (incluye reemplazos)'}.
      </p>

      <section className="card cred-lista" aria-label="Códigos generados">
        <ul className="cred-filas">
          {filas.map((f) => {
            const m = miembros.get(f.dni);
            const sinTelefono = !linkWhatsApp(m?.phone, pais);
            return (
              <li key={f.dni} className="cred-res">
                <span className="cred-nombre">{m?.name ?? fmtDni(f.dni)}</span>
                <span className="cred-dni num">{fmtDni(f.dni)}</span>
                {f.codigo ? (
                  <span className="cred-pin num" aria-label={`Código ${f.codigo.split('').join(' ')}`}>
                    {fmtCodigo(f.codigo)}
                  </span>
                ) : (
                  <span className="cred-estado">{ETIQUETA_ESTADO[f.estado]}</span>
                )}
                {f.codigo && (
                  <span className="cred-envio">
                    <button type="button" className="btn btn-s" disabled={sinTelefono} onClick={() => onEnviar(f)}>
                      <IconMessage size={18} sw={2} /> Enviar
                    </button>
                    {sinTelefono ? (
                      <span className="cred-razon">Sin teléfono que sirva</span>
                    ) : (
                      enviados.has(f.dni) && <span className="cred-razon">Enviado</span>
                    )}
                  </span>
                )}
                {f.mensaje && f.estado !== 'incierto' && <span className="cred-razon">{f.mensaje}</span>}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
