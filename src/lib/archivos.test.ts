import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const upload = vi.fn();
const remove = vi.fn();
const createSignedUrl = vi.fn();
vi.mock('./supabase', () => ({
  supabase: { rpc, storage: { from: (deposito: string) => ({ upload, createSignedUrl, remove: (r: string[]) => remove(deposito, r) }) } },
  errMsg: (e: { message: string }) => e.message,
}));
vi.mock('./fotos', () => ({ comprimir: vi.fn(async () => new Blob(['x'])) }));

const cargar = () => import('./archivos');
const archivo = {} as File;

describe('archivos privados', () => {
  beforeEach(() => {
    vi.resetModules();
    [rpc, upload, remove, createSignedUrl].forEach((f) => f.mockReset());
    upload.mockResolvedValue({ error: null });
    remove.mockImplementation(async (_d: string, r: string[]) => ({ data: r, error: null }));
  });

  it('sube con un nombre al azar sin el DNI, cambia la referencia y borra el anterior', async () => {
    const { fijarFotoAlumno } = await cargar();
    rpc.mockResolvedValue({ data: 'vieja.jpg', error: null });
    await fijarFotoAlumno('30111222', archivo);
    const ruta = upload.mock.calls[0][0] as string;
    expect(ruta).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    expect(ruta).not.toContain('30111222');
    expect(rpc).toHaveBeenCalledWith('alumno_fijar_foto', { p_dni: '30111222', p_ruta: ruta });
    expect(remove).toHaveBeenCalledWith('alumnos', ['vieja.jpg']);
  });

  it('si la base rechaza, borra lo recién subido y avisa', async () => {
    const { fijarFotoAlumno } = await cargar();
    rpc.mockResolvedValue({ data: null, error: { message: 'No tenés permiso' } });
    await expect(fijarFotoAlumno('30111222', archivo)).rejects.toThrow('No tenés permiso');
    expect(remove).toHaveBeenCalledWith('alumnos', [upload.mock.calls[0][0]]);
  });

  it('quitar no sube nada', async () => {
    const { fijarComprobanteGasto } = await cargar();
    rpc.mockResolvedValue({ data: 'factura.jpg', error: null });
    await fijarComprobanteGasto('g1', null);
    expect(upload).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith('comprobantes', ['factura.jpg']);
  });

  it('un cobro se puede indicar por id o por DNI', async () => {
    const { fijarComprobanteCobro } = await cargar();
    rpc.mockResolvedValue({ data: null, error: null });
    await fijarComprobanteCobro({ cobro: 'c1' }, archivo);
    await fijarComprobanteCobro({ dni: '30111222' }, archivo);
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_cobro: 'c1' });
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_dni: '30111222' });
    expect(remove).not.toHaveBeenCalled();
  });

  it('después de cobrar, un fallo al subir no tira error: se avisa dónde agregarlo', async () => {
    const { adjuntarDespues } = await cargar();
    await expect(adjuntarDespues(null, 'Cobros', vi.fn())).resolves.toBe('');
    await expect(adjuntarDespues(archivo, 'Cobros', async () => {})).resolves.toBe('');
    const falla = () => Promise.reject(new Error('sin red'));
    await expect(adjuntarDespues(archivo, 'Cobros', falla)).resolves.toContain('se puede agregar en Caja › Cobros');
    await expect(adjuntarDespues(archivo, 'Cobros', falla, false)).resolves.toContain('pedile al administrador');
  });

  it('al borrar un alumno informa si quedó algún archivo', async () => {
    const { quitarDeAlumno } = await cargar();
    await expect(quitarDeAlumno({ fotos: ['a.jpg'], comprobantes: ['b.jpg'] })).resolves.toBe(true);
    remove.mockResolvedValue({ data: [], error: null });
    await expect(quitarDeAlumno({ fotos: ['a.jpg'], comprobantes: [] })).resolves.toBe(false);
    await expect(quitarDeAlumno(null)).resolves.toBe(true);
  });

  it('reutiliza la dirección firmada y no inventa una si falla', async () => {
    const { urlFirmada } = await cargar();
    createSignedUrl.mockResolvedValueOnce({ data: { signedUrl: 'https://x/1' }, error: null });
    await expect(urlFirmada('alumnos', 'a.jpg')).resolves.toBe('https://x/1');
    await expect(urlFirmada('alumnos', 'a.jpg')).resolves.toBe('https://x/1');
    expect(createSignedUrl).toHaveBeenCalledTimes(1);
    createSignedUrl.mockResolvedValue({ data: null, error: { message: 'no' } });
    await expect(urlFirmada('alumnos', 'otra.jpg')).resolves.toBeNull();
  });
});
