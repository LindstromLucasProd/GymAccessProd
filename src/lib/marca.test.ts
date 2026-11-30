import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('./supabase', () => ({ supabase: { rpc } }));

import {
  MARCA_DEFAULT,
  aplicarMarca,
  cargarMarca,
  cssDeMarca,
  fijarMarcaLocal,
  leerMarca,
  marcaActual,
  refrescarMarca,
  urlLogo,
} from './marca';

const VERSION = '2026-11-22 10:00:00.123456+00';
const crudo = (extra: Record<string, unknown> = {}) => ({
  nombre: 'Gimnasio Norte',
  nombre_corto: 'Norte',
  acento: '#00aaff',
  logo_claro: 'logo-claro-1.png',
  logo_oscuro: null,
  whatsapp: '5491155551234',
  direccion: 'Calle 1',
  version: VERSION,
  mensajes: null,
  ...extra,
});

/** El entorno de tests es node: un documento mínimo en memoria. */
function documentoFalso() {
  const metas = { content: '' };
  const hijos = new Map<string, { id: string; textContent: string; remove: () => void }>();
  const doc = {
    title: '',
    head: {
      appendChild: (e: { id: string; textContent: string; remove: () => void }) => {
        hijos.set(e.id, e);
      },
    },
    createElement: () => {
      const e = { id: '', textContent: '', remove: () => hijos.delete(e.id) };
      return e;
    },
    getElementById: (id: string) => hijos.get(id) ?? null,
    querySelector: () => ({ setAttribute: (_: string, v: string) => (metas.content = v) }),
  };
  return { doc, hijos, metas };
}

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

async function vaciar() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

let falso: ReturnType<typeof documentoFalso>;
let storage: ReturnType<typeof almacenamiento>;

beforeEach(() => {
  falso = documentoFalso();
  storage = almacenamiento();
  vi.stubGlobal('document', falso.doc);
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  rpc.mockReset();
  aplicarMarca(MARCA_DEFAULT);
});

describe('leerMarca', () => {
  it('lee una respuesta válida y guarda la versión como el string exacto de la base', () => {
    const m = leerMarca(crudo())!;
    expect(m.nombre).toBe('Gimnasio Norte');
    expect(m.nombreCorto).toBe('Norte');
    expect(m.acento).toBe('#00aaff');
    expect(m.logoClaro).toBe('logo-claro-1.png');
    expect(m.logoOscuro).toBeNull();
    expect(m.version).toBe(VERSION);
    expect(typeof m.version).toBe('string');
  });

  it('una respuesta inválida da null', () => {
    expect(leerMarca(null)).toBeNull();
    expect(leerMarca('hola')).toBeNull();
    expect(leerMarca(crudo({ nombre: '' }))).toBeNull();
    expect(leerMarca(crudo({ nombre: 'x'.repeat(41) }))).toBeNull();
  });

  it('descarta los campos inválidos sin perder el resto', () => {
    const m = leerMarca(crudo({ acento: 'rojo', logo_claro: 'https://malo.com/x.png', whatsapp: '123' }))!;
    expect(m.acento).toBeNull();
    expect(m.logoClaro).toBeNull();
    expect(m.whatsapp).toBeNull();
    expect(m.nombre).toBe('Gimnasio Norte');
  });

  it('el nombre corto sale del nombre si falta, y los mensajes solo llegan al personal', () => {
    expect(leerMarca(crudo({ nombre_corto: null, nombre: 'Gimnasio Norte Centro' }))!.nombreCorto).toBe('Gimnasio Nor');
    expect(leerMarca(crudo())!.mensajes).toBeNull();
    expect(leerMarca(crudo({ mensajes: { vencida: 'Hola {nombre}', por_vencer: null } }))!.mensajes).toEqual({
      vencida: 'Hola {nombre}',
      porVencer: null,
    });
  });
});

describe('urlLogo', () => {
  it('sin logo o con un nombre que no sigue el patrón da null', () => {
    expect(urlLogo(null)).toBeNull();
    expect(urlLogo('../x.png')).toBeNull();
  });
});

describe('aplicarMarca', () => {
  it('cambia el título y el nombre al instalar', () => {
    aplicarMarca(leerMarca(crudo())!);
    expect(falso.doc.title).toBe('Gimnasio Norte');
    expect(falso.metas.content).toBe('Norte');
  });

  it('con acento inyecta el <style> y sin acento no deja ninguno', () => {
    aplicarMarca(leerMarca(crudo())!);
    expect(falso.hijos.get('marca-acento')?.textContent).toContain('--y:');
    aplicarMarca(leerMarca(crudo({ acento: null }))!);
    expect(falso.hijos.has('marca-acento')).toBe(false);
    expect(cssDeMarca(MARCA_DEFAULT)).toBeNull();
  });
});

describe('cargarMarca', () => {
  it('con una marca guardada la aplica enseguida y la base confirma después', async () => {
    storage.setItem('gymaccess.marca', JSON.stringify({ ...leerMarca(crudo())!, nombre: 'Guardado' }));
    rpc.mockResolvedValue({ data: crudo({ nombre: 'Desde la base' }), error: null });
    const m = await cargarMarca();
    expect(m.nombre).toBe('Guardado');
    await vaciar();
    expect(marcaActual().nombre).toBe('Desde la base');
  });

  it('un almacenamiento que tira error no rompe: usa la respuesta de la base', async () => {
    vi.stubGlobal('localStorage', almacenamiento(true));
    rpc.mockResolvedValue({ data: crudo(), error: null });
    const m = await cargarMarca();
    expect(m.nombre).toBe('Gimnasio Norte');
  });

  it('una respuesta inválida o con error deja GymAccess', async () => {
    rpc.mockResolvedValue({ data: { nombre: '' }, error: null });
    expect((await cargarMarca()).nombre).toBe('GymAccess');
    rpc.mockResolvedValue({ data: null, error: new Error('caída') });
    expect((await cargarMarca()).nombre).toBe('GymAccess');
  });

  it('sin marca guardada y con la base lenta, arranca con GymAccess a los 1,5 s y aplica la respuesta cuando llega', async () => {
    vi.useFakeTimers();
    const lenta = diferida<{ data: unknown; error: null }>();
    rpc.mockReturnValue(lenta.promesa);
    const carga = cargarMarca();
    await vi.advanceTimersByTimeAsync(1500);
    expect((await carga).nombre).toBe('GymAccess');
    lenta.resolver({ data: crudo(), error: null });
    await vaciar();
    expect(marcaActual().nombre).toBe('Gimnasio Norte');
  });
});

describe('orden de las respuestas', () => {
  it('una respuesta vieja nunca pisa a una más nueva', async () => {
    const vieja = diferida<{ data: unknown; error: null }>();
    const nueva = diferida<{ data: unknown; error: null }>();
    rpc.mockReturnValueOnce(vieja.promesa).mockReturnValueOnce(nueva.promesa);
    const a = refrescarMarca();
    const b = refrescarMarca();
    nueva.resolver({ data: crudo({ nombre: 'Nueva' }), error: null });
    await b;
    vieja.resolver({ data: crudo({ nombre: 'Vieja' }), error: null });
    await a;
    expect(marcaActual().nombre).toBe('Nueva');
  });

  it('fijarMarcaLocal pasa por encima de una consulta que estaba en vuelo', async () => {
    const enVuelo = diferida<{ data: unknown; error: null }>();
    rpc.mockReturnValueOnce(enVuelo.promesa);
    const p = refrescarMarca();
    fijarMarcaLocal(leerMarca(crudo({ nombre: 'Recién guardada' }))!);
    enVuelo.resolver({ data: crudo({ nombre: 'Vieja' }), error: null });
    await p;
    expect(marcaActual().nombre).toBe('Recién guardada');
  });
});
