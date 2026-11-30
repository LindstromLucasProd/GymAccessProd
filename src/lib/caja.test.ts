import { describe, expect, it } from 'vitest';
import {
  conceptoDe,
  descuentoPct,
  diferencia,
  estadoStock,
  etiquetaPeriodo,
  evolucion,
  filasDeCobros,
  linkWhatsApp,
  linkWhatsAppCuota,
  aplicarPlantilla,
  numeroWhatsApp,
  paisDeZona,
  montoDeFila,
  moverPeriodo,
  partesDelPago,
  periodoDe,
  periodoPersonalizado,
  puedeAvanzar,
  resumenPeriodo,
  textoCobrar,
  validarCobro,
  type Cobro,
  type EstadoModal,
  type Gasto,
  type PagoCaja,
} from './caja';
import { fmtMoney } from './format';

const T = (iso: string) => Date.parse(iso);
const pago = (p: Partial<PagoCaja>): PagoCaja => ({
  id: Math.random().toString(36),
  cobroId: null,
  dni: '1',
  amount: 0,
  method: 'efectivo',
  plan: 'mensual',
  at: T('2026-11-21T15:00:00Z'),
  anulado: false,
  cobroAt: null,
  por: null,
  ...p,
});
const cobro = (c: Partial<Cobro>): Cobro => ({
  id: 'c' + Math.random().toString(36).slice(2),
  dni: '1',
  at: T('2026-11-21T15:00:00Z'),
  total: 50000,
  por: null,
  anulado: null,
  items: [
    {
      tipo: 'cuota',
      plan: 'mensual',
      productoId: null,
      descripcion: 'Mensual',
      cantidad: 1,
      precioLista: 50000,
      precio: 50000,
      motivo: null,
    },
  ],
  pagos: [],
  ...c,
});

describe('período', () => {
  it('la semana arranca el lunes', () => {
    // 21/11/2026 es sábado.
    expect(periodoDe('semana', '2026-11-21')).toEqual({ tipo: 'semana', desde: '2026-11-16', hasta: '2026-11-22' });
    expect(periodoDe('semana', '2026-11-16').desde).toBe('2026-11-16');
    expect(periodoDe('semana', '2026-11-22').desde).toBe('2026-11-16');
  });
  it('mes y año completos', () => {
    expect(periodoDe('mes', '2026-02-10')).toEqual({ tipo: 'mes', desde: '2026-02-01', hasta: '2026-02-28' });
    expect(periodoDe('año', '2026-06-01')).toEqual({ tipo: 'año', desde: '2026-01-01', hasta: '2026-12-31' });
  });
  it('mover cruza meses y años', () => {
    expect(moverPeriodo(periodoDe('mes', '2026-01-15'), -1).desde).toBe('2025-12-01');
    expect(moverPeriodo(periodoDe('mes', '2026-12-15'), 1).hasta).toBe('2027-01-31');
    expect(moverPeriodo(periodoDe('hoy', '2026-03-01'), -1).desde).toBe('2026-02-28');
    expect(moverPeriodo(periodoPersonalizado('2026-11-01', '2026-11-10'), 1)).toEqual({
      tipo: 'personalizado',
      desde: '2026-11-11',
      hasta: '2026-11-20',
    });
  });
  it('el personalizado al revés se da vuelta', () => {
    expect(periodoPersonalizado('2026-11-20', '2026-11-01').desde).toBe('2026-11-01');
  });
  it('no se avanza al futuro', () => {
    expect(puedeAvanzar(periodoDe('mes', '2026-11-21'), '2026-11-21')).toBe(false);
    expect(puedeAvanzar(periodoDe('mes', '2026-10-21'), '2026-11-21')).toBe(true);
  });
  it('etiquetas', () => {
    const hoy = '2026-11-21';
    expect(etiquetaPeriodo(periodoDe('hoy', hoy), hoy)).toBe('Hoy');
    expect(etiquetaPeriodo(periodoDe('hoy', '2026-11-20'), hoy)).toBe('Ayer');
    expect(etiquetaPeriodo(periodoDe('hoy', '2026-11-18'), hoy)).toBe('Miércoles 18/11');
    expect(etiquetaPeriodo(periodoDe('mes', hoy), hoy)).toBe('Noviembre 2026');
    expect(etiquetaPeriodo(periodoDe('semana', hoy), hoy)).toBe('16/11 – 22/11');
    expect(etiquetaPeriodo(periodoDe('año', hoy), hoy)).toBe('2026');
  });
});

describe('resumen del período', () => {
  const desde = T('2026-11-01T03:00:00Z');
  it('generado, cobrado, deudas anteriores y resultado', () => {
    const viejo = cobro({ at: T('2026-10-20T15:00:00Z'), total: 50000 });
    const parcial = cobro({ total: 50000 });
    const pagos = [
      pago({ amount: 20000, cobroId: parcial.id, cobroAt: parcial.at }),
      pago({ amount: 30000, cobroId: viejo.id, cobroAt: viejo.at, method: 'transferencia' }),
      pago({ amount: 8000, plan: null, method: 'mercadopago' }), // pago sin cobro (de antes de la Caja)
      pago({ amount: 99999, anulado: true }),
    ];
    const r = resumenPeriodo(
      [parcial, cobro({ total: 7000, anulado: { at: 0, motivo: 'x', por: null } })],
      pagos,
      [
        {
          id: 'g',
          fecha: '2026-11-02',
          descripcion: 'Alquiler',
          categoria: 'Alquiler',
          method: 'transferencia',
          monto: 40000,
          por: null,
          creado: 0,
          anulado: null,
        },
      ],
      desde,
    );
    expect(r.generado).toBe(50000 + 8000);
    expect(r.cobrado).toBe(58000);
    expect(r.deudasAnteriores).toBe(30000);
    expect(r.gastos).toBe(40000);
    expect(r.resultado).toBe(18000);
    expect(r.medios.find((m) => m.method === 'efectivo')).toEqual({ method: 'efectivo', amount: 20000, count: 1 });
    expect(r.pagos).toBe(3);
  });
  it('evolución por día y por mes', () => {
    const mes = periodoDe('mes', '2026-11-21');
    const b = evolucion(mes, [pago({ amount: 5000 })], [], '2026-11-21');
    expect(b).toHaveLength(30);
    expect(b[20]).toMatchObject({ etiqueta: '21', cobrado: 5000, resultado: 5000, futuro: false });
    expect(b[21].futuro).toBe(true);
    expect(evolucion(periodoDe('año', '2026-11-21'), [], [], '2026-11-21')).toHaveLength(12);
  });
  it('el resultado de cada barra es cobrado menos gastos y puede ser negativo', () => {
    const gasto = {
      id: 'g',
      fecha: '2026-11-21',
      descripcion: 'Luz',
      categoria: 'Servicios',
      method: 'efectivo' as const,
      monto: 8000,
      por: null,
      creado: 0,
      anulado: null,
    };
    const b = evolucion(periodoDe('mes', '2026-11-21'), [pago({ amount: 5000 })], [gasto], '2026-11-21');
    expect(b[20]).toMatchObject({ cobrado: 5000, gastos: 8000, resultado: -3000 });
  });
  it('un gasto anulado no cuenta en el resumen ni en la evolución', () => {
    const gasto = (g: Partial<Gasto>): Gasto => ({
      id: Math.random().toString(36),
      fecha: '2026-11-21',
      descripcion: 'Luz',
      categoria: 'Servicios',
      method: 'efectivo',
      monto: 8000,
      por: null,
      creado: 0,
      anulado: null,
      ...g,
    });
    const gastos = [gasto({}), gasto({ monto: 90000, anulado: { at: 1, motivo: 'Mal cargado', por: null } })];
    const r = resumenPeriodo([], [pago({ amount: 20000 })], gastos, desde);
    expect(r.gastos).toBe(8000);
    expect(r.resultado).toBe(12000);
    const b = evolucion(periodoDe('mes', '2026-11-21'), [], gastos, '2026-11-21');
    expect(b[20]).toMatchObject({ gastos: 8000, resultado: -8000 });
  });
});

describe('lista de cobros', () => {
  it('estado y monto pagado de cada cobro', () => {
    const c1 = cobro({ total: 50000, pagos: [{ id: 'p', amount: 20000, method: 'efectivo', at: 0, anulado: false }] });
    const c2 = cobro({ total: 50000, pagos: [] });
    const c3 = cobro({
      total: 3000,
      anulado: { at: 1, motivo: 'x', por: null },
      pagos: [{ id: 'q', amount: 3000, method: 'efectivo', at: 0, anulado: true }],
    });
    const [a, b, c] = filasDeCobros([c1, c2, c3], [], (p) => p).sort((x, y) => x.total - y.total || x.pagado - y.pagado);
    expect(a).toMatchObject({ estado: 'anulado', pagado: 3000, debe: 0 });
    expect(b).toMatchObject({ estado: 'sin_pago', pagado: 0, debe: 50000 });
    expect(c).toMatchObject({ estado: 'parcial', pagado: 20000, debe: 30000 });
  });
  it('los pagos sin cobro (mixtos) son una fila', () => {
    const f = filasDeCobros(
      [],
      [pago({ amount: 10000, group: 'g' }), pago({ amount: 22000, group: 'g', method: 'transferencia' })],
      () => 'Mensual',
    );
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ total: 32000, medios: ['efectivo', 'transferencia'], concepto: 'Mensual', cobro: null });
  });
  it('con filtro de medio, la fila y el total suman solo los pagos del período de ese medio', () => {
    const fuera = T('2026-10-20T15:00:00Z');
    const mixto = cobro({
      id: 'mixto',
      total: 60000,
      pagos: [
        { id: 'a', amount: 30000, method: 'efectivo', at: T('2026-11-21T15:00:00Z'), anulado: false },
        { id: 'b', amount: 20000, method: 'transferencia', at: T('2026-11-21T15:00:00Z'), anulado: false },
        { id: 'c', amount: 10000, method: 'efectivo', at: fuera, anulado: false },
      ],
    });
    const pagos = [
      pago({ id: 'a', cobroId: 'mixto', cobroAt: mixto.at, amount: 30000 }),
      pago({ id: 'b', cobroId: 'mixto', cobroAt: mixto.at, amount: 20000, method: 'transferencia' }),
      pago({ amount: 4000, group: 'g' }),
      pago({ amount: 6000, group: 'g', method: 'mercadopago' }),
    ];
    const lista = filasDeCobros([mixto], pagos, () => 'Mensual');
    const fila = lista.find((x) => x.id === 'mixto')!;
    expect(montoDeFila(fila, 'efectivo')).toBe(30000);
    expect(montoDeFila(fila, 'transferencia')).toBe(20000);
    expect(montoDeFila(fila, 'mercadopago')).toBe(0);
    expect(montoDeFila(fila, null)).toBe(50000);
    const total = (m: 'efectivo' | 'mercadopago' | null) => lista.reduce((s, x) => s + montoDeFila(x, m), 0);
    expect(total('efectivo')).toBe(34000);
    expect(total('mercadopago')).toBe(6000);
    expect(total(null)).toBe(60000);
  });
  describe('pagos de deudas anteriores', () => {
    const desde = T('2026-11-01T03:00:00Z');
    const hoy = T('2026-11-21T15:00:00Z');
    const viejo = cobro({
      id: 'viejo',
      at: T('2026-10-10T15:00:00Z'),
      total: 50000,
      pagos: [
        { id: 'p1', amount: 20000, method: 'efectivo', at: T('2026-10-10T15:00:00Z'), anulado: false },
        { id: 'p2', amount: 10000, method: 'transferencia', at: hoy, anulado: false },
      ],
    });
    const nuevo = cobro({
      id: 'nuevo',
      at: T('2026-11-05T15:00:00Z'),
      total: 7000,
      pagos: [{ id: 'p3', amount: 7000, method: 'efectivo', at: T('2026-11-05T15:00:00Z'), anulado: false }],
    });
    const pagos = [
      pago({ id: 'p2', cobroId: 'viejo', cobroAt: viejo.at, amount: 10000, method: 'transferencia', at: hoy }),
      pago({ id: 'p3', cobroId: 'nuevo', cobroAt: nuevo.at, amount: 7000, at: nuevo.at }),
      pago({ id: 'p4', amount: 3000, at: T('2026-11-02T15:00:00Z') }),
    ];
    const filas = filasDeCobros([nuevo], pagos, () => 'Mensual', [viejo]);

    it('la fila muestra solo lo pagado en el período y se marca como deuda anterior', () => {
      const f = filas.find((x) => x.id === 'viejo')!;
      expect(f).toMatchObject({ pagado: 30000, pagadoPeriodo: 10000, debe: 20000, estado: 'parcial', deudaAnterior: true, ultimoAt: hoy });
      expect(f.medios).toEqual(['transferencia']);
      expect(filas.find((x) => x.id === 'nuevo')!.deudaAnterior).toBe(false);
    });
    it('se ordena por el último pago del período', () => {
      expect(filas.map((x) => x.id)).toEqual(['viejo', 'nuevo', pagos[2].id]);
    });
    it('el total sin filtros coincide con Cobrado y Generado no incluye la deuda vieja', () => {
      const r = resumenPeriodo([nuevo], pagos, [], desde);
      expect(filas.reduce((s, x) => s + x.pagadoPeriodo, 0)).toBe(r.cobrado);
      expect(r.cobrado).toBe(20000);
      expect(r.generado).toBe(7000 + 3000);
      expect(r.deudasAnteriores).toBe(10000);
    });
    it('un cobro anulado no suma a lo vivo de la lista', () => {
      const anulado = cobro({
        id: 'anulado',
        total: 4000,
        anulado: { at: hoy, motivo: 'x', por: null },
        pagos: [{ id: 'p5', amount: 4000, method: 'efectivo', at: hoy, anulado: true }],
      });
      const conAnulado = [...pagos, pago({ id: 'p5', cobroId: 'anulado', cobroAt: anulado.at, amount: 4000, anulado: true })];
      const lista = filasDeCobros([nuevo, anulado], conAnulado, () => 'Mensual', [viejo]);
      expect(lista.find((x) => x.id === 'anulado')).toMatchObject({ estado: 'anulado', pagadoPeriodo: 4000 });
      const vivas = lista.filter((x) => x.estado !== 'anulado');
      expect(vivas.reduce((s, x) => s + x.pagadoPeriodo, 0)).toBe(resumenPeriodo([nuevo, anulado], conAnulado, [], desde).cobrado);
    });
  });
  it('concepto', () => {
    expect(
      conceptoDe([
        { tipo: 'producto', descripcion: 'Proteína', cantidad: 1 },
        { tipo: 'cuota', descripcion: 'Mensual', cantidad: 1 },
      ]),
    ).toBe('Mensual + Proteína');
    expect(conceptoDe([{ tipo: 'producto', descripcion: 'Agua', cantidad: 2 }])).toBe('Agua ×2');
  });
});

describe('modal de cobro', () => {
  const base: EstadoModal = {
    sinAlumno: false,
    hayAlumno: true,
    cuota: { precio: 50000, lista: 50000, motivo: null },
    productos: [],
    deudas: 0,
    total: 50000,
    paga: 50000,
    medios: ['efectivo'],
    monto2: 0,
    esEntrenador: false,
  };
  it('texto del botón', () => {
    expect(textoCobrar(50000, 50000, fmtMoney)).toBe('Cobrar $50.000');
    expect(textoCobrar(50000, 20000, fmtMoney)).toBe('Cobrar $20.000 · queda debiendo $30.000');
    expect(textoCobrar(50000, 0, fmtMoney)).toBe('Dejar todo pendiente · $50.000');
  });
  it('el caso normal se puede cobrar', () => expect(validarCobro(base)).toBeNull());
  it('falta el medio', () => expect(validarCobro({ ...base, medios: [] })).toBe('Elegí el medio de pago.'));
  it('todo pendiente no pide medio', () => expect(validarCobro({ ...base, paga: 0, medios: [] })).toBeNull());
  it('precio cambiado pide motivo', () =>
    expect(validarCobro({ ...base, cuota: { precio: 45000, lista: 50000, motivo: null } })).toBe('Elegí el motivo del cambio de precio.'));
  it('el entrenador hasta 30 %', () => {
    expect(validarCobro({ ...base, esEntrenador: true, cuota: { precio: 35000, lista: 50000, motivo: 'Promo' } })).toBeNull();
    expect(validarCobro({ ...base, esEntrenador: true, cuota: { precio: 30000, lista: 50000, motivo: 'Familiar' } })).toMatch(/hasta 30 %/);
  });
  it('venta sin alumno: completa', () => {
    const venta: EstadoModal = {
      ...base,
      sinAlumno: true,
      hayAlumno: false,
      cuota: null,
      productos: [{ cantidad: 1, stock: 3, nombre: 'Agua' }],
      total: 1500,
      paga: 1500,
    };
    expect(validarCobro(venta)).toBeNull();
    expect(validarCobro({ ...venta, paga: 1000 })).toBe('Una venta sin alumno se cobra completa.');
  });
  it('sin stock', () =>
    expect(validarCobro({ ...base, productos: [{ cantidad: 3, stock: 2, nombre: 'Agua' }] })).toBe(
      'No hay stock suficiente de Agua (quedan 2).',
    ));
  it('dos medios', () => {
    expect(validarCobro({ ...base, medios: ['efectivo', 'transferencia'], monto2: 50000 })).toMatch(/cada uno/);
    expect(validarCobro({ ...base, medios: ['efectivo', 'transferencia'], monto2: 20000 })).toBeNull();
    expect(partesDelPago(50000, ['efectivo', 'transferencia'], 20000)).toEqual([
      { medio: 'efectivo', monto: 30000 },
      { medio: 'transferencia', monto: 20000 },
    ]);
    expect(partesDelPago(0, ['efectivo'], 0)).toEqual([]);
  });
  it('«Nada» deja todo pendiente aunque antes se hayan elegido dos medios', () => {
    expect(validarCobro({ ...base, paga: 0, medios: ['efectivo', 'transferencia'], monto2: 0 })).toBeNull();
    expect(validarCobro({ ...base, paga: 0, medios: ['efectivo', 'transferencia'], monto2: 20000 })).toBeNull();
    expect(partesDelPago(0, ['efectivo', 'transferencia'], 20000)).toEqual([]);
  });
  it('descuento', () => {
    expect(descuentoPct(50000, 30000)).toBe(40);
    expect(descuentoPct(50000, 60000)).toBe(0);
  });
});

describe('caja y productos', () => {
  it('diferencia del cierre', () => {
    expect(diferencia(85000, 85000)).toEqual({ tipo: 'cuadra', monto: 0 });
    expect(diferencia(85000, 84500)).toEqual({ tipo: 'falta', monto: 500 });
    expect(diferencia(85000, 86000)).toEqual({ tipo: 'sobra', monto: 1000 });
  });
  it('estado del stock', () => {
    expect(estadoStock({ stock: 0, stockMinimo: 2 })).toBe('sin');
    expect(estadoStock({ stock: 2, stockMinimo: 2 })).toBe('bajo');
    expect(estadoStock({ stock: 3, stockMinimo: 2 })).toBe('ok');
  });
  it('WhatsApp con número argentino', () => {
    expect(linkWhatsApp('11 5555-5555', 'Lucía Fernández', '$30.000', 'Mensual')).toMatch(
      /^https:\/\/wa\.me\/5491155555555\?text=Hola%20Luc%C3%ADa/,
    );
    expect(linkWhatsApp('011 15 5555-5555', 'X', '$1', 'Y')).toMatch(/wa\.me\/5491155555555/);
    expect(linkWhatsApp('', 'X', '$1', 'Y')).toBeNull();
  });
  it('WhatsApp de cuota: texto de vencida y de por vencer, y sin teléfono no hay link', () => {
    const texto = (url: string | null) => decodeURIComponent(url!.split('text=')[1]);
    expect(texto(linkWhatsAppCuota('11 5555-5555', 'Nicolás', 'Mensual', '21/11', true))).toBe(
      'Hola Nicolás, tu cuota Mensual de GymAccess venció el 21/11. Podés renovarla en recepción o avisarnos por acá. ¡Te esperamos!',
    );
    // Con un nombre de pila de dos palabras saluda solo con la primera.
    expect(texto(linkWhatsAppCuota('11 5555-5555', 'Nicolás Andrés', 'Mensual', '21/11', false))).toBe(
      'Hola Nicolás, tu cuota Mensual de GymAccess vence el 21/11. Si querés renovarla, avisanos por acá o pasá por recepción. ¡Nos vemos!',
    );
    expect(linkWhatsAppCuota('11 5555-5555', 'X', 'Mensual', '21/11', true)).toMatch(/^https:\/\/wa\.me\/5491155555555\?text=/);
    expect(linkWhatsAppCuota('', 'X', 'Mensual', '21/11', true)).toBeNull();
  });
});

describe('WhatsApp con el país del gimnasio', () => {
  it('Uruguay: agrega 598 y deja igual los números que ya lo traen', () => {
    expect(numeroWhatsApp('099 123 456', 'UY')).toBe('59899123456');
    expect(numeroWhatsApp('+598 99 123 456', 'UY')).toBe('59899123456');
    expect(numeroWhatsApp('59899123456', 'UY')).toBe('59899123456');
  });
  it('España: agrega 34 y deja igual los números que ya lo traen', () => {
    expect(numeroWhatsApp('612 345 678', 'ES')).toBe('34612345678');
    expect(numeroWhatsApp('0034 612345678', 'ES')).toBe('34612345678');
    expect(numeroWhatsApp('34612345678', 'ES')).toBe('34612345678');
  });
  it('Argentina sigue igual: 549, sin el 0 ni el 15', () => {
    expect(numeroWhatsApp('11 5555-5555')).toBe('5491155555555');
    expect(numeroWhatsApp('011 15 5555-5555')).toBe('5491155555555');
    expect(numeroWhatsApp('5491155555555')).toBe('5491155555555');
    expect(numeroWhatsApp('+54 9 11 5555-5555', 'AR')).toBe('5491155555555');
  });
  it('un número internacional de otro país no se toca aunque el gimnasio sea de Argentina', () => {
    expect(numeroWhatsApp('+598 99 123 456')).toBe('59899123456');
  });
  it('un número de 7 dígitos o vacío no sirve', () => {
    expect(numeroWhatsApp('1234567')).toBeNull();
    expect(numeroWhatsApp('1234567', 'UY')).toBeNull();
    expect(numeroWhatsApp(undefined)).toBeNull();
    expect(numeroWhatsApp('+1234567')).toBeNull();
  });
  it('el país sale de la zona horaria del gimnasio', () => {
    expect(paisDeZona('America/Montevideo')).toBe('UY');
    expect(paisDeZona('Europe/Madrid')).toBe('ES');
    expect(paisDeZona('Asia/Tokyo')).toBe('AR');
  });
});

describe('mensajes con variables', () => {
  it('reemplaza {nombre} y {gimnasio} y deja lo que no es una variable', () => {
    expect(
      aplicarPlantilla('Hola {nombre}, bienvenido a {gimnasio} {otra}', { nombre: 'Ana', plan: 'M', vence: '1/1', gimnasio: 'Norte' }),
    ).toBe('Hola Ana, bienvenido a Norte {otra}');
  });
  it('el aviso de cuota usa la plantilla y el país del gimnasio', () => {
    const url = linkWhatsAppCuota('099 123 456', 'Ana Paula', 'Mensual', '21/11', true, {
      gimnasio: 'Norte',
      plantilla: '{gimnasio}: {nombre}, {plan} vencida el {vence}',
      pais: 'UY',
    });
    expect(url).toMatch(/^https:\/\/wa\.me\/59899123456\?text=/);
    expect(decodeURIComponent(url!.split('text=')[1])).toBe('Norte: Ana, Mensual vencida el 21/11');
  });
  it('con el nombre del gimnasio y sin plantilla usa el texto por defecto', () => {
    const url = linkWhatsAppCuota('11 5555-5555', 'Ana', 'Mensual', '21/11', false, { gimnasio: 'Norte', plantilla: null });
    expect(decodeURIComponent(url!.split('text=')[1])).toContain('tu cuota Mensual de Norte vence el 21/11');
  });
});
