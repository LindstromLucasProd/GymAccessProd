import { describe, expect, it, vi } from 'vitest';
import {
  activo,
  candidatos,
  codigoPendiente,
  dnisConError,
  dnisInciertos,
  fmtCodigo,
  generarEnLotes,
  modoDeReintento,
  linkWhatsApp,
  partirEnLotes,
  pinDebil,
  textoWhatsAppCodigo,
  urlDeLaApp,
  type FilaAcceso,
  type RespuestaLote,
} from './credenciales';

const hoy = '2026-11-22';
const alumno = (dni: string, paidUntil: string) => ({ dni, paidUntil });
const acceso = (...filas: FilaAcceso[]) => new Map(filas.map((f) => [f.dni, f]));
const fila = (dni: string, ultimoIngreso: string | null, codigoVence: string | null = null): FilaAcceso => ({
  dni,
  tienePin: ultimoIngreso !== null,
  desde: ultimoIngreso,
  ultimoIngreso,
  bloqueado: false,
  codigoVence,
});

describe('partirEnLotes', () => {
  it('120 alumnos son 3 lotes de 50, 50 y 20', () => {
    const lotes = partirEnLotes(Array.from({ length: 120 }, (_, i) => String(i)));
    expect(lotes.map((l) => l.length)).toEqual([50, 50, 20]);
  });
  it('sin alumnos no hay lotes', () => {
    expect(partirEnLotes([])).toEqual([]);
  });
});

describe('activo y codigoPendiente', () => {
  it('sin fila: ni activo ni con código', () => {
    expect(activo(undefined)).toBe(false);
    expect(codigoPendiente(undefined)).toBe(false);
  });
  it('activo es haber entrado al menos una vez', () => {
    expect(activo(fila('1', '2026-11-10T12:00:00Z'))).toBe(true);
    expect(activo(fila('1', null, '2026-11-29T00:00:00Z'))).toBe(false);
  });
  it('quien ya activó no cuenta como código pendiente aunque tenga uno', () => {
    expect(codigoPendiente(fila('1', null, '2026-11-29T00:00:00Z'))).toBe(true);
    expect(codigoPendiente(fila('1', '2026-11-10T12:00:00Z', '2026-11-29T00:00:00Z'))).toBe(false);
  });
});

describe('candidatos', () => {
  const alumnos = [
    alumno('1', '2026-12-01'), // vigente, sin activar
    alumno('2', '2026-11-01'), // vencida, sin activar
    alumno('3', '2026-12-01'), // vigente, código sin usar
    alumno('4', '2026-12-01'), // vigente, ya activó
    alumno('5', '2026-11-22'), // vence hoy, sin activar
  ];
  const a = acceso(fila('3', null, '2026-11-29T00:00:00Z'), fila('4', '2026-11-10T12:00:00Z'));
  const dnis = (f: Parameters<typeof candidatos>[2]) => candidatos(alumnos, a, f, hoy).map((x) => x.dni);

  it('sin activar, sin código y cuota vigente (la selección inicial): el que vence hoy todavía cuenta', () => {
    expect(dnis('sin_activar_vigente')).toEqual(['1', '5']);
  });
  it('sin activar, tenga o no código o la cuota al día', () => {
    expect(dnis('sin_activar')).toEqual(['1', '2', '3', '5']);
  });
  it('código sin usar', () => {
    expect(dnis('codigo_pendiente')).toEqual(['3']);
  });
  it('todos', () => {
    expect(dnis('todos')).toEqual(['1', '2', '3', '4', '5']);
  });
});

describe('generarEnLotes', () => {
  const ok = (lote: string[]): RespuestaLote => ({ filas: lote.map((dni) => ({ dni, codigo: '12345678', estado: 'nuevo' as const })) });

  it('con 120 alumnos hace 3 llamadas y avisa el progreso', async () => {
    const llamar = vi.fn(async (lote: string[]) => ok(lote));
    const progreso = vi.fn();
    const dnis = Array.from({ length: 120 }, (_, i) => String(1000000 + i));
    const filas = await generarEnLotes(dnis, 'nuevos', llamar, progreso);
    expect(llamar).toHaveBeenCalledTimes(3);
    expect(filas).toHaveLength(120);
    expect(progreso.mock.calls.map((c) => c[0])).toEqual([0, 50, 100, 120]);
  });

  it('cuenta los DNI repetidos una sola vez', async () => {
    const llamar = vi.fn(async (lote: string[]) => ok(lote));
    const filas = await generarEnLotes(['1', '2', '1'], 'nuevos', llamar);
    expect(filas.map((f) => f.dni)).toEqual(['1', '2']);
  });

  it('un lote que falla con respuesta de la base no frena a los que siguen', async () => {
    const llamar = vi.fn(
      async (lote: string[]): Promise<RespuestaLote> => (lote[0] === '1000000' ? { error: 'Modo inválido', incierto: false } : ok(lote)),
    );
    const dnis = Array.from({ length: 60 }, (_, i) => String(1000000 + i));
    const filas = await generarEnLotes(dnis, 'nuevos', llamar);
    expect(llamar).toHaveBeenCalledTimes(2);
    expect(dnisConError(filas)).toHaveLength(50);
    expect(dnisInciertos(filas)).toHaveLength(0);
    expect(filas.filter((f) => f.estado === 'nuevo')).toHaveLength(10);
  });

  it('un lote sin respuesta marca sus filas como inciertas, y el reintento con sin_uso les da código', async () => {
    const modos: string[] = [];
    let corte = true;
    const llamar = async (lote: string[], modo: string): Promise<RespuestaLote> => {
      modos.push(modo);
      if (corte) throw new Error('Failed to fetch');
      return ok(lote);
    };
    const primera = await generarEnLotes(['1', '2'], 'nuevos', llamar);
    expect(primera.every((f) => f.estado === 'incierto' && f.codigo === null)).toBe(true);
    corte = false;
    const segunda = await generarEnLotes(dnisInciertos(primera), 'sin_uso', llamar);
    expect(modos).toEqual(['nuevos', 'sin_uso']);
    expect(segunda.map((f) => f.estado)).toEqual(['nuevo', 'nuevo']);
  });
});

describe('fmtCodigo', () => {
  it('parte el código en dos grupos de 4', () => {
    expect(fmtCodigo('48291307')).toBe('4829 1307');
  });
  it('a medio escribir lo deja como está', () => {
    expect(fmtCodigo('4829')).toBe('4829');
  });
});

describe('textoWhatsAppCodigo', () => {
  const t = textoWhatsAppCodigo({ nombre: 'María Laura', codigo: '48291307', gimnasio: 'Gimnasio Sur', url: 'https://app.test/' });
  it('lleva el código, el gimnasio y la dirección, con el nombre de pila', () => {
    expect(t).toContain('4829 1307');
    expect(t).toContain('Gimnasio Sur');
    expect(t).toContain('https://app.test/');
    expect(t.startsWith('Hola María,')).toBe(true);
  });
  it('no lleva el DNI', () => {
    // El texto se arma sin ningún dato de DNI: ni siquiera recibe uno.
    expect(t).not.toMatch(/\d{7,8}/);
  });
  it('explica cómo activar y que vence', () => {
    expect(t).toContain('Registrarse');
    expect(t).toContain('7 días');
  });
});

describe('linkWhatsApp', () => {
  it('sin texto abre solo el chat', () => {
    expect(linkWhatsApp('11 5555-5555')).toBe('https://wa.me/5491155555555');
  });
  it('con texto lo prellena, codificado', () => {
    const link = linkWhatsApp('11 5555-5555', 'AR', 'Hola Ana, tu código: 1234 5678 & más');
    expect(link).toBe('https://wa.me/5491155555555?text=' + encodeURIComponent('Hola Ana, tu código: 1234 5678 & más'));
  });
  it('sin teléfono que sirva no hay link', () => {
    expect(linkWhatsApp('')).toBeNull();
    expect(linkWhatsApp(undefined)).toBeNull();
  });
  it('usa el país del gimnasio', () => {
    expect(linkWhatsApp('099 123 456', 'UY')).toBe('https://wa.me/59899123456');
  });
});

describe('urlDeLaApp', () => {
  it('apunta a la raíz de la app, sin DNI ni código ni parámetros', () => {
    expect(urlDeLaApp('https://app.test')).toBe('https://app.test/');
    expect(urlDeLaApp('https://app.test/')).toBe('https://app.test/');
  });
});

describe('modoDeReintento', () => {
  it('los que fallaron se reintentan con el modo original de la corrida', () => {
    expect(modoDeReintento('nuevos', 'error')).toBe('nuevos');
    expect(modoDeReintento('sin_uso', 'error')).toBe('sin_uso');
    expect(modoDeReintento('todos', 'error')).toBe('todos');
  });
  it('los sin respuesta usan siempre el mínimo necesario, sea cual sea el modo original', () => {
    expect(modoDeReintento('nuevos', 'incierto')).toBe('sin_uso');
    expect(modoDeReintento('sin_uso', 'incierto')).toBe('sin_uso');
    expect(modoDeReintento('todos', 'incierto')).toBe('sin_uso');
  });
});

describe('pinDebil', () => {
  const dni = '30123456';
  it('rechaza todos iguales', () => {
    expect(pinDebil('000000', dni)).toBe(true);
    expect(pinDebil('777777', dni)).toBe(true);
  });
  it('rechaza escaleras para arriba y para abajo, también dando la vuelta', () => {
    expect(pinDebil('123456', dni)).toBe(true);
    expect(pinDebil('654321', dni)).toBe(true);
    expect(pinDebil('890123', dni)).toBe(true);
    expect(pinDebil('210987', dni)).toBe(true);
  });
  it('rechaza los últimos 6 números del DNI', () => {
    expect(pinDebil('123456', '30123456')).toBe(true);
    expect(pinDebil('987321', '41987321')).toBe(true);
  });
  it('acepta un PIN cualquiera', () => {
    expect(pinDebil('482913', dni)).toBe(false);
    expect(pinDebil('112233', dni)).toBe(false);
    expect(pinDebil('123457', dni)).toBe(false);
  });
});
