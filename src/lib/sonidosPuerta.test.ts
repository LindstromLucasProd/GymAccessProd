import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('./supabase', () => ({ supabase: { rpc }, errMsg: (e: { message: string }) => e.message }));

const guardado = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => guardado.get(k) ?? null,
  setItem: (k: string, v: string) => void guardado.set(k, v),
});

const cargar = () => import('./sonidosPuerta');

describe('sonidos de la puerta', () => {
  beforeEach(() => {
    vi.resetModules();
    rpc.mockReset();
    guardado.clear();
  });

  it('sin nada guardado usa los de fábrica', async () => {
    const { sonidosActuales } = await cargar();
    expect(sonidosActuales()).toEqual({ aceptado: 'campanita', rechazado: 'chicharra' });
  });

  it('recuerda lo que respondió la base, y lo sigue usando sin conexión', async () => {
    const { refrescarSonidos, sonidosActuales } = await cargar();
    rpc.mockResolvedValueOnce({ data: { aceptado: 'escalera', rechazado: 'bajada' }, error: null });
    await refrescarSonidos();
    rpc.mockRejectedValueOnce(new Error('sin red'));
    await refrescarSonidos();
    expect(sonidosActuales()).toEqual({ aceptado: 'escalera', rechazado: 'bajada' });
  });

  it('si la base todavía no tiene la función, quedan los de fábrica', async () => {
    const { refrescarSonidos, sonidosActuales } = await cargar();
    rpc.mockResolvedValue({ data: null, error: { message: 'no existe la función' } });
    await expect(refrescarSonidos()).resolves.toBeUndefined();
    expect(sonidosActuales()).toEqual({ aceptado: 'campanita', rechazado: 'chicharra' });
  });

  it('descarta valores desconocidos', async () => {
    const { leerSonidos, sonidosActuales } = await cargar();
    guardado.set('gym.sonidos', '{"aceptado":"bocina","rechazado":"chicharra"}');
    rpc.mockResolvedValue({ data: { aceptado: 'bocina', rechazado: 'chicharra' }, error: null });
    await expect(leerSonidos()).rejects.toThrow();
    expect(sonidosActuales()).toEqual({ aceptado: 'campanita', rechazado: 'chicharra' });
  });

  it('si guardar falla, no cambia lo que suena', async () => {
    const { guardarSonidos, sonidosActuales } = await cargar();
    rpc.mockResolvedValue({ data: null, error: { message: 'Solo el administrador puede cambiar los sonidos de la puerta' } });
    await expect(guardarSonidos({ aceptado: 'escalera', rechazado: 'bajada' })).rejects.toThrow('Solo el administrador');
    expect(sonidosActuales()).toEqual({ aceptado: 'campanita', rechazado: 'chicharra' });
  });
});
