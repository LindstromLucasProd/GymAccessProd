import { describe, expect, it, vi } from 'vitest';
import { ejecutarHerramienta, HERRAMIENTAS } from './herramientas';
import { elegirModelo, MAX_RONDAS, sinPensamiento } from './modelos';

const TOKEN = 'a'.repeat(64);

describe('ejecutarHerramienta', () => {
  it('llama a la función de la base con el token del alumno, nunca con datos del modelo', async () => {
    const rpc = vi.fn().mockResolvedValue([{ ejercicio: 'Press banca', mayor_peso: { kg: 80, reps: 5 } }]);
    const r = await ejecutarHerramienta('records_ejercicio', { ejercicio: 'press banca', p_token: 'otro', dni: '1' }, TOKEN, rpc);
    expect(rpc).toHaveBeenCalledWith('alumno_records', { p_token: TOKEN, p_ejercicio: 'press banca' });
    expect(JSON.parse(r)[0].mayor_peso.kg).toBe(80);
  });

  it('acota los argumentos que manda el modelo', async () => {
    const rpc = vi.fn().mockResolvedValue([{}]);
    await ejecutarHerramienta('historial_ejercicio', { ejercicio: 'x'.repeat(500), cantidad: 999 }, TOKEN, rpc);
    expect(rpc.mock.calls[0][1]).toEqual({ p_token: TOKEN, p_ejercicio: 'x'.repeat(80), p_limite: 10 });
    await ejecutarHerramienta('historial_ejercicio', { ejercicio: 'remo', cantidad: 'muchas' }, TOKEN, rpc);
    expect(rpc.mock.calls[1][1].p_limite).toBe(5);
  });

  it('rechaza fechas mal formadas sin ir a la base', async () => {
    const rpc = vi.fn();
    expect(await ejecutarHerramienta('resumen_periodo', { desde: "2026-01-01'; drop table", hasta: '2026-02-01' }, TOKEN, rpc)).toMatch(
      /^Error/,
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it('herramientas inexistentes, sesión vencida, sin datos y errores vuelven como texto (nunca tiran)', async () => {
    expect(await ejecutarHerramienta('borrar_alumno', {}, TOKEN, vi.fn())).toMatch(/no existe/);
    expect(await ejecutarHerramienta('mis_ejercicios', {}, TOKEN, vi.fn().mockResolvedValue(null))).toMatch(/sesión/);
    expect(await ejecutarHerramienta('records_ejercicio', { ejercicio: 'remo' }, TOKEN, vi.fn().mockResolvedValue([]))).toMatch(
      /Sin datos/,
    );
    expect(await ejecutarHerramienta('mis_ejercicios', {}, TOKEN, vi.fn().mockRejectedValue(new Error('x')))).toMatch(/^Error/);
    expect(await ejecutarHerramienta('records_ejercicio', null, TOKEN, vi.fn())).toMatch(/falta/);
  });

  it('todas las herramientas son de lectura (ningún nombre que escriba)', () => {
    for (const h of HERRAMIENTAS) expect(h.nombre).not.toMatch(/guardar|borrar|crear|cambiar|cobrar|asignar/);
  });
});

describe('elegirModelo', () => {
  it('por defecto Claude, y apagado si no hay clave', () => {
    expect(elegirModelo({})).toBeNull();
    expect(elegirModelo({ ASISTENTE_PROVEEDOR: '' })).toBeNull();
    expect(elegirModelo({ ANTHROPIC_API_KEY: 'k' })).toMatchObject({ proveedor: 'anthropic', nombre: 'claude-haiku-5-5' });
  });

  it('Ollama con el modelo elegido, sin clave', () => {
    expect(elegirModelo({ ASISTENTE_PROVEEDOR: 'Ollama', ASISTENTE_MODELO: 'llama3.1:8b' })).toMatchObject({
      proveedor: 'ollama',
      nombre: 'llama3.1:8b',
    });
    expect(elegirModelo({ ASISTENTE_PROVEEDOR: 'otro' })).toBeNull();
  });
});

describe('conversación con Ollama', () => {
  const respuesta = (message: unknown) => new Response(JSON.stringify({ message }), { status: 200 });
  const pedido = (ejecutar = vi.fn().mockResolvedValue('[{"mayor_peso":{"kg":80}}]')) => ({
    reglas: 'reglas',
    datos: 'datos',
    mensajes: [{ role: 'user' as const, content: '¿Mi PR en banca?' }],
    maxTokens: 100,
    ejecutar,
  });

  it('pide la herramienta, le pasa el resultado y devuelve la respuesta sin el pensamiento', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        respuesta({
          role: 'assistant',
          content: '',
          tool_calls: [{ function: { name: 'records_ejercicio', arguments: { ejercicio: 'banca' } } }],
        }),
      )
      .mockResolvedValueOnce(respuesta({ role: 'assistant', content: '<think>calculo</think>Tu PR es 80 kg.' }));
    const p = pedido();
    const m = elegirModelo({ ASISTENTE_PROVEEDOR: 'ollama' }, fetcher)!;
    expect(await m.conversar(p)).toEqual({ texto: 'Tu PR es 80 kg.', cortada: false });
    expect(p.ejecutar).toHaveBeenCalledWith('records_ejercicio', { ejercicio: 'banca' });
    const segundo = JSON.parse(fetcher.mock.calls[1][1].body);
    expect(segundo.messages.at(-1)).toEqual({ role: 'tool', tool_name: 'records_ejercicio', content: '[{"mayor_peso":{"kg":80}}]' });
  });

  it(`corta el loop: después de ${MAX_RONDAS} rondas tiene que contestar sin herramientas`, async () => {
    const pide = () =>
      respuesta({ role: 'assistant', content: '', tool_calls: [{ function: { name: 'mis_ejercicios', arguments: '{}' } }] });
    const fetcher = vi
      .fn()
      .mockImplementation(async (_u: string, init: { body: string }) =>
        JSON.parse(init.body).tools ? pide() : respuesta({ role: 'assistant', content: 'Listo.' }),
      );
    const p = pedido();
    expect(await elegirModelo({ ASISTENTE_PROVEEDOR: 'ollama' }, fetcher)!.conversar(p)).toEqual({ texto: 'Listo.', cortada: false });
    expect(p.ejecutar).toHaveBeenCalledTimes(MAX_RONDAS);
    expect(fetcher).toHaveBeenCalledTimes(MAX_RONDAS + 1);
  });

  it('avisa si la respuesta quedó cortada por el tope de tokens', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ message: { role: 'assistant', content: 'Tu PR' }, done_reason: 'length' })));
    expect(await elegirModelo({ ASISTENTE_PROVEEDOR: 'ollama' }, fetcher)!.conversar(pedido())).toEqual({ texto: 'Tu PR', cortada: true });
  });

  it('si se pasa del tiempo total: ocupado (no «no configurado»)', async () => {
    const lento = vi.fn().mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
    await expect(elegirModelo({ ASISTENTE_PROVEEDOR: 'ollama' }, lento)!.conversar({ ...pedido(), limiteMs: 5_000 })).rejects.toMatchObject(
      { tipo: 'ocupado' },
    );
  });

  it('Ollama apagado o modelo sin descargar: no configurado', async () => {
    const caido = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(elegirModelo({ ASISTENTE_PROVEEDOR: 'ollama' }, caido)!.conversar(pedido())).rejects.toMatchObject({
      tipo: 'no_configurado',
    });
    const sinModelo = vi.fn().mockResolvedValue(new Response('{}', { status: 404 }));
    await expect(elegirModelo({ ASISTENTE_PROVEEDOR: 'ollama' }, sinModelo)!.conversar(pedido())).rejects.toMatchObject({
      tipo: 'no_configurado',
    });
  });
});

describe('sinPensamiento', () => {
  it('saca el bloque <think>, también si quedó sin cerrar', () => {
    expect(sinPensamiento('<think>a\nb</think>\nHola')).toBe('Hola');
    expect(sinPensamiento('Hola<think>sin cerrar')).toBe('Hola');
  });
});
