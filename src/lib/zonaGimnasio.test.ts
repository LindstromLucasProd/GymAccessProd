import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('./supabase', () => ({ supabase: { rpc } }));

import { setZonaGimnasio, zonaGimnasio } from './dates';
import {
  aplicarZonaGimnasio,
  cargarZonaGimnasio,
  fijarZonaLocal,
  refrescarZonaGimnasio,
  suscribirZona,
  vigilarZonaGimnasio,
} from './zonaGimnasio';
import { ZONA_DEFAULT } from './zonas';

/** El entorno de tests es node (sin localStorage ni document): se simulan con objetos en memoria. */
function almacenamiento(falla = false) {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (k: string) => {
      if (falla) throw new Error('almacenamiento bloqueado');
      return datos.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (falla) throw new Error('cuota llena');
      datos.set(k, v);
    },
  };
}

function diferida<T>() {
  let resolver!: (v: T) => void;
  const promesa = new Promise<T>((r) => {
    resolver = r;
  });
  return { promesa, resolver };
}

/** Deja correr las promesas pendientes (las respuestas de la base) sin avanzar el reloj. */
async function vaciar() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

let storage: ReturnType<typeof almacenamiento>;
let documento: EventTarget & { visibilityState: string };

beforeEach(() => {
  storage = almacenamiento();
  vi.stubGlobal('localStorage', storage);
  documento = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('document', documento);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  rpc.mockReset();
  setZonaGimnasio(ZONA_DEFAULT);
});

describe('cargarZonaGimnasio', () => {
  it('aplica la zona que devuelve la base', async () => {
    rpc.mockResolvedValue({ data: 'Europe/Madrid', error: null });

    await expect(cargarZonaGimnasio()).resolves.toBe('Europe/Madrid');
    expect(rpc).toHaveBeenCalledWith('zona_gimnasio');
    expect(zonaGimnasio()).toBe('Europe/Madrid');
  });

  it('si la base devuelve un error, usa Argentina', async () => {
    setZonaGimnasio('Europe/Madrid');
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

    await expect(cargarZonaGimnasio()).resolves.toBe(ZONA_DEFAULT);
    expect(zonaGimnasio()).toBe(ZONA_DEFAULT);
  });

  it('si la zona no está en la lista, usa Argentina', async () => {
    setZonaGimnasio('Europe/Madrid');
    rpc.mockResolvedValue({ data: 'Asia/Tokyo', error: null });

    await expect(cargarZonaGimnasio()).resolves.toBe(ZONA_DEFAULT);
    expect(zonaGimnasio()).toBe(ZONA_DEFAULT);
  });

  it('si la llamada tira excepción, usa Argentina y la promesa resuelve', async () => {
    setZonaGimnasio('Europe/Madrid');
    rpc.mockRejectedValue(new Error('sin red'));

    await expect(cargarZonaGimnasio()).resolves.toBe(ZONA_DEFAULT);
    expect(zonaGimnasio()).toBe(ZONA_DEFAULT);
  });

  it('si la llamada tira de forma síncrona, usa Argentina', async () => {
    setZonaGimnasio('Europe/Madrid');
    rpc.mockImplementation(() => {
      throw new Error('sin cliente');
    });

    await expect(cargarZonaGimnasio()).resolves.toBe(ZONA_DEFAULT);
    expect(zonaGimnasio()).toBe(ZONA_DEFAULT);
  });

  it('si la base nunca responde, a los 4 s usa Argentina', async () => {
    vi.useFakeTimers();
    setZonaGimnasio('Europe/Madrid');
    rpc.mockReturnValue(new Promise(() => {}));

    const pendiente = cargarZonaGimnasio();
    await vi.advanceTimersByTimeAsync(4000);

    await expect(pendiente).resolves.toBe(ZONA_DEFAULT);
    expect(zonaGimnasio()).toBe(ZONA_DEFAULT);
  });

  it('respuesta tardía: a los 4 s queda Argentina; a los 6 s llega Madrid, queda Madrid y avisa', async () => {
    vi.useFakeTimers();
    const tardia = diferida<{ data: string; error: null }>();
    rpc.mockReturnValue(tardia.promesa);
    const cb = vi.fn();
    const baja = suscribirZona(cb);

    const pendiente = cargarZonaGimnasio();
    await vi.advanceTimersByTimeAsync(4000);
    await expect(pendiente).resolves.toBe(ZONA_DEFAULT);
    expect(zonaGimnasio()).toBe(ZONA_DEFAULT);
    expect(cb).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2000);
    tardia.resolver({ data: 'Europe/Madrid', error: null });
    await vaciar();

    expect(zonaGimnasio()).toBe('Europe/Madrid');
    expect(cb).toHaveBeenCalledTimes(2);
    expect(storage.datos.get('gym.zona')).toBe('Europe/Madrid');
    baja();
  });

  it('con una zona guardada válida, resuelve sin esperar a la base y después confirma con ella', async () => {
    vi.useFakeTimers();
    storage.datos.set('gym.zona', 'America/Santiago');
    const tardia = diferida<{ data: string; error: null }>();
    rpc.mockReturnValue(tardia.promesa);

    await expect(cargarZonaGimnasio()).resolves.toBe('America/Santiago');
    expect(zonaGimnasio()).toBe('America/Santiago');

    tardia.resolver({ data: 'Europe/Madrid', error: null });
    await vaciar();
    expect(zonaGimnasio()).toBe('Europe/Madrid');
    expect(storage.datos.get('gym.zona')).toBe('Europe/Madrid');
  });

  it('con una zona guardada, si la base la confirma no vuelve a avisar', async () => {
    storage.datos.set('gym.zona', 'America/Santiago');
    rpc.mockResolvedValue({ data: 'America/Santiago', error: null });
    const cb = vi.fn();
    const baja = suscribirZona(cb);

    await cargarZonaGimnasio();
    await vaciar();
    expect(zonaGimnasio()).toBe('America/Santiago');
    expect(cb).toHaveBeenCalledTimes(1);
    baja();
  });

  it('ignora una zona guardada que no está en la lista y espera a la base', async () => {
    storage.datos.set('gym.zona', 'Asia/Tokyo');
    rpc.mockResolvedValue({ data: 'Europe/Madrid', error: null });

    await expect(cargarZonaGimnasio()).resolves.toBe('Europe/Madrid');
  });

  it('guarda la zona válida que responde la base', async () => {
    rpc.mockResolvedValue({ data: 'Europe/Madrid', error: null });

    await cargarZonaGimnasio();
    expect(storage.datos.get('gym.zona')).toBe('Europe/Madrid');
  });

  it('no guarda Argentina cuando la base no responde', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

    await cargarZonaGimnasio();
    expect(storage.datos.has('gym.zona')).toBe(false);
  });

  it('si el almacenamiento tira excepción, no rompe y aplica la zona de la base', async () => {
    vi.stubGlobal('localStorage', almacenamiento(true));
    rpc.mockResolvedValue({ data: 'Europe/Madrid', error: null });

    await expect(cargarZonaGimnasio()).resolves.toBe('Europe/Madrid');
    expect(zonaGimnasio()).toBe('Europe/Madrid');
  });
});

describe('refrescarZonaGimnasio', () => {
  it('aplica la zona nueva que responde la base y avisa', async () => {
    setZonaGimnasio('Europe/Madrid');
    rpc.mockResolvedValue({ data: 'America/Lima', error: null });
    const cb = vi.fn();
    const baja = suscribirZona(cb);

    await refrescarZonaGimnasio();
    expect(zonaGimnasio()).toBe('America/Lima');
    expect(cb).toHaveBeenCalledTimes(1);
    baja();
  });

  it('si la base no responde, no tira y deja la zona actual', async () => {
    setZonaGimnasio('Europe/Madrid');
    rpc.mockRejectedValue(new Error('sin red'));

    await expect(refrescarZonaGimnasio()).resolves.toBeUndefined();
    expect(zonaGimnasio()).toBe('Europe/Madrid');
  });

  it('una respuesta vieja no pisa a una más nueva que ya llegó', async () => {
    const primera = diferida<{ data: string; error: null }>();
    const segunda = diferida<{ data: string; error: null }>();
    rpc.mockReturnValueOnce(primera.promesa).mockReturnValueOnce(segunda.promesa);

    const viejo = refrescarZonaGimnasio();
    const nuevo = refrescarZonaGimnasio();
    segunda.resolver({ data: 'Europe/Madrid', error: null });
    await nuevo;
    primera.resolver({ data: 'America/Lima', error: null });
    await viejo;

    expect(zonaGimnasio()).toBe('Europe/Madrid');
    expect(storage.datos.get('gym.zona')).toBe('Europe/Madrid');
  });
});

describe('fijarZonaLocal', () => {
  it('una consulta en vuelo lanzada antes de fijar la zona no la pisa al responder', async () => {
    const enVuelo = diferida<{ data: string; error: null }>();
    rpc.mockReturnValueOnce(enVuelo.promesa);
    const cb = vi.fn();
    const baja = suscribirZona(cb);

    const pendiente = refrescarZonaGimnasio();
    fijarZonaLocal('America/Santiago');
    expect(zonaGimnasio()).toBe('America/Santiago');
    expect(cb).toHaveBeenCalledTimes(1);

    enVuelo.resolver({ data: 'America/Lima', error: null });
    await pendiente;

    expect(zonaGimnasio()).toBe('America/Santiago');
    expect(storage.datos.get('gym.zona')).toBe('America/Santiago');
    expect(cb).toHaveBeenCalledTimes(1);
    baja();
  });

  it('con una zona inválida no cambia la zona, la caché ni avisa', () => {
    setZonaGimnasio('Europe/Madrid');
    const cb = vi.fn();
    const baja = suscribirZona(cb);

    fijarZonaLocal('Asia/Tokyo');

    expect(zonaGimnasio()).toBe('Europe/Madrid');
    expect(storage.datos.has('gym.zona')).toBe(false);
    expect(cb).not.toHaveBeenCalled();
    baja();
  });
});

describe('vigilarZonaGimnasio', () => {
  it('al volver a primer plano consulta y aplica si cambió', async () => {
    vi.useFakeTimers();
    rpc.mockResolvedValue({ data: 'Europe/Madrid', error: null });
    const baja = vigilarZonaGimnasio();

    documento.visibilityState = 'hidden';
    documento.dispatchEvent(new Event('visibilitychange'));
    expect(rpc).not.toHaveBeenCalled();

    documento.visibilityState = 'visible';
    documento.dispatchEvent(new Event('visibilitychange'));
    expect(rpc).toHaveBeenCalledTimes(1);
    await vaciar();
    expect(zonaGimnasio()).toBe('Europe/Madrid');
    baja();
  });

  it('no consulta más de una vez por minuto', async () => {
    vi.useFakeTimers();
    rpc.mockResolvedValue({ data: 'Europe/Madrid', error: null });
    const baja = vigilarZonaGimnasio();
    const volver = () => documento.dispatchEvent(new Event('visibilitychange'));

    volver();
    expect(rpc).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    volver();
    expect(rpc).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    volver();
    expect(rpc).toHaveBeenCalledTimes(2);
    baja();
  });

  it('al dejar de escuchar, volver a primer plano ya no consulta', () => {
    rpc.mockResolvedValue({ data: 'Europe/Madrid', error: null });
    const baja = vigilarZonaGimnasio();
    baja();

    documento.dispatchEvent(new Event('visibilitychange'));
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('aplicarZonaGimnasio', () => {
  it('avisa a los suscriptores y deja de avisar al darse de baja', () => {
    const cb = vi.fn();
    const baja = suscribirZona(cb);

    aplicarZonaGimnasio('America/Lima');
    expect(cb).toHaveBeenCalledTimes(1);
    expect(zonaGimnasio()).toBe('America/Lima');

    baja();
    aplicarZonaGimnasio('America/Bogota');
    expect(cb).toHaveBeenCalledTimes(1);
    expect(zonaGimnasio()).toBe('America/Bogota');
  });
});
