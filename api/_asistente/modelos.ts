import Anthropic from '@anthropic-ai/sdk';
import { HERRAMIENTAS } from './herramientas';

/**
 * El modelo del asistente se elige con variables de entorno, sin tocar código:
 *   ASISTENTE_PROVEEDOR = anthropic (por defecto) | ollama
 *   ASISTENTE_MODELO    = el modelo de ese proveedor (por defecto claude-haiku-5-5 / qwen3:8b)
 *   OLLAMA_URL          = dónde corre Ollama (por defecto http://127.0.0.1:11434: la placa de la compu local)
 *   ANTHROPIC_API_KEY   = obligatoria solo con anthropic
 * Los dos hacen lo mismo: el modelo puede pedir herramientas (solo lectura) hasta MAX_RONDAS veces y después contesta.
 */

export type Mensaje = { role: 'user' | 'assistant'; content: string };
/** Corre una herramienta y devuelve el texto para el modelo (nunca tira). */
export type Ejecutar = (nombre: string, args: unknown) => Promise<string>;
export type Pedido = {
  reglas: string;
  datos: string;
  mensajes: Mensaje[];
  ejecutar: Ejecutar;
  maxTokens: number;
  /** Tiempo total para contestar, sumando todas las rondas (el navegador corta a los 20 s). Sin él: 90 s por ronda. */
  limiteMs?: number;
};
/** cortada: se quedó sin tokens a mitad de la respuesta (la app avisa que pida que siga). */
export type Resultado = { texto: string; rechazo?: boolean; cortada?: boolean };

/** Cuánto le queda a esta ronda: lo que sobra del límite total, o 90 s si no hay límite. */
const plazo = (fin: number | null) => (fin === null ? 90_000 : Math.max(1_000, fin - Date.now()));
export type Modelo = { proveedor: 'anthropic' | 'ollama'; nombre: string; conversar: (p: Pedido) => Promise<Resultado> };

/** Cuántas veces seguidas puede pedir herramientas antes de tener que contestar (corta loops y cuida el tiempo). */
export const MAX_RONDAS = 3;

/** Error del modelo con el tipo que entiende la app (mismo que los de Anthropic: no_configurado, ocupado o error). */
export class ErrorModelo extends Error {
  constructor(public tipo: 'no_configurado' | 'ocupado' | 'error') {
    super(tipo);
  }
}

type Env = Record<string, string | undefined>;

export function elegirModelo(env: Env, fetcher: typeof fetch = fetch): Modelo | null {
  const proveedor = (env.ASISTENTE_PROVEEDOR?.trim() || 'anthropic').toLowerCase();
  if (proveedor === 'ollama') {
    const base = (env.OLLAMA_URL?.trim() || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const nombre = env.ASISTENTE_MODELO?.trim() || 'qwen3:8b';
    return { proveedor: 'ollama', nombre, conversar: (p) => conversarOllama(base, nombre, p, fetcher) };
  }
  if (proveedor !== 'anthropic' || !env.ANTHROPIC_API_KEY) return null; // apagado: la app muestra el aviso
  const nombre = env.ASISTENTE_MODELO?.trim() || 'claude-haiku-5-5';
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0 });
  return { proveedor: 'anthropic', nombre, conversar: (p) => conversarAnthropic(client, nombre, p) };
}

/** Los modelos que «piensan en voz alta» (qwen3, deepseek) a veces lo dejan en el texto: nunca se le muestra al alumno. */
export const sinPensamiento = (s: string) => s.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();

// ─── Ollama (modelo local en la placa de video) ────────────────────────────────────────────────────────────────────

type MensajeOllama = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: { function: { name: string; arguments: unknown } }[];
  tool_name?: string;
};

async function conversarOllama(base: string, modelo: string, p: Pedido, fetcher: typeof fetch): Promise<Resultado> {
  const mensajes: MensajeOllama[] = [{ role: 'system', content: `${p.reglas}\n\nDatos del alumno:\n${p.datos}` }, ...p.mensajes];
  const tools = HERRAMIENTAS.map((h) => ({
    type: 'function',
    function: { name: h.nombre, description: h.descripcion, parameters: h.parametros },
  }));

  const fin = p.limiteMs ? Date.now() + p.limiteMs : null;
  for (let ronda = 0; ; ronda++) {
    const conHerramientas = ronda < MAX_RONDAS;
    let r: Response;
    try {
      r = await fetcher(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: modelo,
          messages: mensajes,
          ...(conHerramientas ? { tools } : {}),
          stream: false,
          think: false,
          keep_alive: '30m',
          options: { temperature: 0.3, num_ctx: 8192, num_predict: p.maxTokens },
        }),
        // La primera vez carga el modelo en la placa: puede tardar.
        signal: AbortSignal.timeout(plazo(fin)),
      });
    } catch (e) {
      if (e instanceof Error && e.name === 'TimeoutError') throw new ErrorModelo('ocupado'); // tardó más que el límite
      throw new ErrorModelo('no_configurado'); // Ollama apagado o no responde
    }
    if (r.status === 404) throw new ErrorModelo('no_configurado'); // el modelo no está descargado
    if (!r.ok) throw new ErrorModelo(r.status === 429 || r.status === 503 ? 'ocupado' : 'error');
    const { message, done_reason } = (await r.json()) as { message?: MensajeOllama; done_reason?: string };
    if (!message) throw new ErrorModelo('error');

    const llamadas = conHerramientas ? (message.tool_calls ?? []).slice(0, 4) : [];
    if (!llamadas.length) return { texto: sinPensamiento(message.content ?? ''), cortada: done_reason === 'length' };

    mensajes.push({ role: 'assistant', content: message.content ?? '', tool_calls: llamadas });
    for (const ll of llamadas) {
      const args = typeof ll.function.arguments === 'string' ? safeJson(ll.function.arguments) : ll.function.arguments;
      mensajes.push({ role: 'tool', tool_name: ll.function.name, content: await p.ejecutar(ll.function.name, args) });
    }
  }
}

const safeJson = (s: string): unknown => {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
};

// ─── Anthropic (Claude) ────────────────────────────────────────────────────────────────────────────────────────────

async function conversarAnthropic(client: Anthropic, modelo: string, p: Pedido): Promise<Resultado> {
  const tools: Anthropic.Tool[] = HERRAMIENTAS.map((h) => ({
    name: h.nombre,
    description: h.descripcion,
    input_schema: h.parametros as Anthropic.Tool.InputSchema,
  }));
  // Las reglas y las herramientas son iguales para todos: van cacheadas. Los datos del alumno, aparte.
  tools[tools.length - 1] = { ...tools[tools.length - 1], cache_control: { type: 'ephemeral' } };
  const system: Anthropic.TextBlockParam[] = [
    { type: 'text', text: p.reglas, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: `Datos del alumno:\n${p.datos}` },
  ];
  const messages: Anthropic.MessageParam[] = p.mensajes.map((m) => ({ role: m.role, content: m.content }));

  const fin = p.limiteMs ? Date.now() + p.limiteMs : null;
  for (let ronda = 0; ; ronda++) {
    const conHerramientas = ronda < MAX_RONDAS;
    const res = await client.messages.create(
      {
        model: modelo,
        max_tokens: p.maxTokens,
        system,
        tools,
        tool_choice: conHerramientas ? { type: 'auto' } : { type: 'none' },
        messages,
        output_config: { effort: 'low' },
      },
      { timeout: plazo(fin) },
    );
    if (res.stop_reason === 'refusal') return { texto: '', rechazo: true };
    const usos = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    if (res.stop_reason !== 'tool_use' || !usos.length || !conHerramientas) {
      const texto = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n');
      return { texto: texto.trim(), cortada: res.stop_reason === 'max_tokens' };
    }
    messages.push({ role: 'assistant', content: res.content });
    const resultados: Anthropic.ToolResultBlockParam[] = [];
    for (const u of usos) resultados.push({ type: 'tool_result', tool_use_id: u.id, content: await p.ejecutar(u.name, u.input) });
    messages.push({ role: 'user', content: resultados });
  }
}
