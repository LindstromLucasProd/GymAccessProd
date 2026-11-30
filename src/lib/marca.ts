import { useSyncExternalStore } from 'react';
import { cssAcento, derivarAcento, acentoSobre } from './acento';
import { supabase } from './supabase';
import { TEMA_AMARILLO, temaDe } from './temas';

/** Marca del gimnasio: nombre, color, logos, WhatsApp y mensajes. La fuente única es la tabla `gimnasio`. */
export type Marca = {
  nombre: string;
  nombreCorto: string;
  /** `#rrggbb` o null (el amarillo de siempre). */
  acento: string | null;
  /** Nombre del objeto en el bucket público «marca». Nunca una URL. */
  logoClaro: string | null;
  logoOscuro: string | null;
  /** Código de país + número, sin «+». */
  whatsapp: string | null;
  direccion: string | null;
  /** Marca de tiempo exacta de la base. Se guarda y se reenvía tal cual (string): convertirla a Date pierde los microsegundos. */
  version: string | null;
  /** Solo la reciben las cuentas del personal. null = texto por defecto. */
  mensajes: { vencida: string | null; porVencer: string | null } | null;
};

/** Lo que se ve sin marca cargada, o si la base no contesta. */
export const MARCA_DEFAULT: Marca = {
  nombre: 'GymAccess',
  nombreCorto: 'GymAccess',
  acento: null,
  logoClaro: null,
  logoOscuro: null,
  whatsapp: null,
  direccion: null,
  version: null,
  mensajes: null,
};

/** Sin marca guardada, si la base no contesta en este tiempo la app arranca con GymAccess. */
const TIEMPO_MAXIMO_MS = 1500;
const MINIMO_ENTRE_VUELTAS_MS = 60_000;
const CLAVE_GUARDADA = 'gymaccess.marca';
const ID_ESTILO = 'marca-acento';
const NOMBRE_LOGO = /^[a-z0-9-]{1,60}\.(png|webp)$/;
const WHATSAPP = /^[1-9]\d{7,14}$/;

let actual: Marca = MARCA_DEFAULT;
const suscriptores = new Set<() => void>();

export function marcaActual(): Marca {
  return actual;
}

export function suscribirMarca(cb: () => void): () => void {
  suscriptores.add(cb);
  return () => {
    suscriptores.delete(cb);
  };
}

/** Marca del gimnasio actual. El componente que la usa se vuelve a dibujar cuando cambia. */
export function useMarca(): Marca {
  return useSyncExternalStore(suscribirMarca, marcaActual, marcaActual);
}

/** URL pública de un logo del bucket «marca». null si no hay logo o falta la configuración. */
export function urlLogo(nombre: string | null): string | null {
  const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!nombre || !base || !NOMBRE_LOGO.test(nombre)) return null;
  return `${base.replace(/\/$/, '')}/storage/v1/object/public/marca/${nombre}`;
}

const texto = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() !== '' && v.length <= max ? v : null);

/** Valida lo que devuelve `marca_publica`. Un nombre ausente o roto invalida todo (queda la marca que ya había). */
export function leerMarca(data: unknown): Marca | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  const nombre = typeof d.nombre === 'string' ? d.nombre.trim() : '';
  if (nombre === '' || nombre.length > 40) return null;
  const m = d.mensajes;
  const mensajes =
    typeof m === 'object' && m !== null
      ? { vencida: texto((m as Record<string, unknown>).vencida, 400), porVencer: texto((m as Record<string, unknown>).por_vencer, 400) }
      : null;
  return {
    nombre,
    nombreCorto: texto(d.nombre_corto, 12) ?? nombre.slice(0, 12),
    acento: typeof d.acento === 'string' && derivarAcento(d.acento) ? d.acento.toLowerCase() : null,
    logoClaro: typeof d.logo_claro === 'string' && NOMBRE_LOGO.test(d.logo_claro) ? d.logo_claro : null,
    logoOscuro: typeof d.logo_oscuro === 'string' && NOMBRE_LOGO.test(d.logo_oscuro) ? d.logo_oscuro : null,
    whatsapp: typeof d.whatsapp === 'string' && WHATSAPP.test(d.whatsapp) ? d.whatsapp : null,
    direccion: texto(d.direccion, 120),
    version: typeof d.version === 'string' ? d.version : null,
    mensajes,
  };
}

/** CSS del acento elegido, o null si no hay (en ese caso no se inyecta nada y queda el amarillo de siempre). */
export function cssDeMarca(m: Marca): string | null {
  const d = m.acento ? derivarAcento(m.acento) : null;
  if (!m.acento || !d) return null;
  const blanco = temaDe(m.acento).textoBlanco ? `:root,html[data-mode='light']{--yOn:#ffffff}` : '';
  return cssAcento(d) + `:root{--yTxInk:${acentoSobre(m.acento, '#0b0b0b', 4.5)}}` + blanco;
}

/** Aplica la marca a la pestaña (título, nombre al instalar) y al color. Sin acento no deja ningún <style>. */
function aplicarEnDocumento(m: Marca) {
  if (typeof document === 'undefined') return;
  document.title = m.nombre;
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', m.nombreCorto);
  // El icono de la pestaña acompaña al tema (el de la app ya instalada en el celular queda como se instaló).
  const tema = temaDe(m.acento);
  document.querySelectorAll?.<HTMLLinkElement>('link[rel="icon"]').forEach((icono) => {
    icono.dataset.original ??= icono.getAttribute('href') ?? '';
    icono.setAttribute('href', tema === TEMA_AMARILLO ? icono.dataset.original : tema.simbolo);
  });
  const css = cssDeMarca(m);
  let estilo = document.getElementById(ID_ESTILO);
  if (css === null) {
    estilo?.remove();
    return;
  }
  if (!estilo) {
    estilo = document.createElement('style');
    estilo.id = ID_ESTILO;
    document.head.appendChild(estilo);
  }
  estilo.textContent = css;
}

/** Aplica la marca (la pantalla y los que estén escuchando). */
export function aplicarMarca(m: Marca) {
  const cambio = JSON.stringify(m) !== JSON.stringify(actual);
  actual = m;
  aplicarEnDocumento(m);
  if (cambio) suscriptores.forEach((cb) => cb());
}

function leerGuardada(): Marca | null {
  try {
    const crudo = localStorage.getItem(CLAVE_GUARDADA);
    if (!crudo) return null;
    const j = JSON.parse(crudo) as Record<string, unknown>;
    // Lo guardado tiene la forma de la base (con _), menos los mensajes que solo ve el personal.
    return leerMarca({
      nombre: j.nombre,
      nombre_corto: j.nombreCorto,
      acento: j.acento,
      logo_claro: j.logoClaro,
      logo_oscuro: j.logoOscuro,
      whatsapp: j.whatsapp,
      direccion: j.direccion,
      version: j.version,
    });
  } catch {
    return null;
  }
}

function guardar(m: Marca) {
  try {
    localStorage.setItem(CLAVE_GUARDADA, JSON.stringify({ ...m, mensajes: null }));
  } catch {
    // Sin almacenamiento (modo privado, cuota llena) la app funciona igual; solo no recuerda la marca.
  }
}

async function consultar(): Promise<Marca | null> {
  try {
    const { data, error } = await supabase.rpc('marca_publica');
    return error ? null : leerMarca(data);
  } catch {
    return null;
  }
}

// Cada consulta lleva un número de orden: una respuesta vieja nunca pisa a una más nueva que ya se aplicó.
let pedidos = 0;
let ultimaAplicada = 0;

function pedir(): Promise<boolean> {
  const numero = ++pedidos;
  return consultar().then((m) => {
    if (m === null || numero <= ultimaAplicada) return false;
    ultimaAplicada = numero;
    guardar(m);
    aplicarMarca(m);
    return true;
  });
}

/** Vuelve a preguntar la marca a la base. Nunca tira error. Sirve también para recibir los mensajes al iniciar sesión el personal. */
export function refrescarMarca(): Promise<void> {
  return pedir().then(() => undefined);
}

/** Fija una marca que acaba de guardar este navegador: ninguna consulta lanzada antes puede pisarla. */
export function fijarMarcaLocal(m: Marca) {
  ultimaAplicada = ++pedidos;
  guardar(m);
  aplicarMarca(m);
}

/**
 * Carga la marca antes del primer render. No tira error.
 * - Con una marca guardada: la aplica y resuelve enseguida; la base confirma en segundo plano.
 * - Sin marca guardada: espera a la base hasta 1,5 s; si no contesta, arranca con GymAccess y la aplica cuando llegue.
 */
export async function cargarMarca(): Promise<Marca> {
  const guardada = leerGuardada();
  if (guardada) {
    aplicarMarca(guardada);
    void refrescarMarca();
    return guardada;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), TIEMPO_MAXIMO_MS);
  });
  const confirmada = await Promise.race([pedir(), tope]);
  clearTimeout(timer);
  if (!confirmada) aplicarMarca(MARCA_DEFAULT);
  return actual;
}

/** Mantiene la marca al día: al volver la pestaña a primer plano la consulta de nuevo (como mucho una vez por minuto). */
export function vigilarMarca(): () => void {
  let ultimaConsulta = 0;
  const alCambiarVisibilidad = () => {
    if (document.visibilityState !== 'visible') return;
    const ahora = Date.now();
    if (ahora - ultimaConsulta < MINIMO_ENTRE_VUELTAS_MS) return;
    ultimaConsulta = ahora;
    void refrescarMarca();
  };
  document.addEventListener('visibilitychange', alCambiarVisibilidad);
  return () => document.removeEventListener('visibilitychange', alCambiarVisibilidad);
}
