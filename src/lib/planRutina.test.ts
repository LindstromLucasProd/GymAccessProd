import { describe, expect, it } from 'vitest';
import { BIBLIOTECA, filtrarBiblioteca, pasosDe, valoresDe, ejercicioDe } from './biblioteca';
import {
  MAX_ALTERNATIVAS,
  alternativasPosibles,
  avisosVolumen,
  copiarDia,
  copiarPlan,
  diaNuevo,
  ejerciciosDelDia,
  ejerciciosDelPlan,
  etiquetasGrupo,
  exLibre,
  kgDeCarga,
  nombreEjercicio,
  nombresDias,
  planDesdeEjercicios,
  filaNueva,
  minutosDia,
  normalizarPlan,
  planNuevo,
  planesIguales,
  resumenPlan,
  seriesSemanales,
  type Dia,
  type Fila,
  type Tecnica,
} from './planRutina';

const fila = (ex: string, o: Partial<Fila> = {}): Fila => ({ ...filaNueva(ex), ...o });
const dia = (bloques: Partial<Dia['bloques']>): Dia => ({ nombre: 'D', bloques: { ...diaNuevo().bloques, ...bloques } });

describe('biblioteca', () => {
  it('cada ejercicio tiene datos y pasos, y los ids no se repiten', () => {
    expect(new Set(BIBLIOTECA.map((e) => e.id)).size).toBe(BIBLIOTECA.length);
    for (const e of BIBLIOTECA) {
      expect(e.nombre && e.musculo && e.patron && e.equipo).toBeTruthy();
      expect(pasosDe(e)).toHaveLength(3);
    }
  });
  it('filtra por nombre, músculo, patrón y equipo, y los filtros se combinan', () => {
    expect(filtrarBiblioteca({ q: 'CURL' }).map((e) => e.id)).toEqual(['curl_biceps', 'curl_martillo', 'curl_femoral']);
    expect(filtrarBiblioteca({ musculo: 'Bíceps', equipo: 'Mancuernas' }).map((e) => e.id)).toEqual(['curl_martillo']);
    expect(filtrarBiblioteca({ q: 'zzz' })).toEqual([]);
    expect(filtrarBiblioteca({})).toHaveLength(BIBLIOTECA.length);
    expect(valoresDe('equipo')).toContain('Barra');
  });
});

describe('fila nueva y alternativas', () => {
  it('los valores iniciales dependen del músculo', () => {
    expect(filaNueva('bici')).toMatchObject({ series: 1, reps: '10 min', carga: 'Zona 2', descanso: 0 });
    expect(filaNueva('plancha')).toMatchObject({ series: 3, descanso: 45 });
    expect(filaNueva('press_banca')).toMatchObject({ series: 3, reps: '10–12', carga: 'RIR 2', descanso: 90 });
  });
  it('las alternativas son del mismo músculo, sin él mismo ni las ya elegidas', () => {
    const f = fila('curl_biceps');
    expect(alternativasPosibles(f)).toEqual(['curl_martillo']);
    expect(alternativasPosibles({ ...f, alt: ['curl_martillo'] })).toEqual([]);
    expect(MAX_ALTERNATIVAS).toBe(2);
  });
});

describe('superseries y circuitos', () => {
  const t = (ex: string, tecnica: Tecnica) => fila(ex, { tecnica, id: ex });
  it('las filas seguidas de la misma técnica forman un grupo con letra y número', () => {
    const d = dia({
      principal: [t('press_militar', 'superserie'), t('jalon', 'superserie'), t('remo_barra', 'normal')],
      accesorios: [t('elev_lat', 'circuito'), t('face_pull', 'circuito'), t('curl_biceps', 'circuito')],
    });
    const l = etiquetasGrupo(d);
    expect([l.get('press_militar')?.label, l.get('jalon')?.label]).toEqual(['A1', 'A2']);
    expect(l.get('jalon')?.ultima).toBe(true);
    expect(l.get('press_militar')?.ultima).toBe(false);
    expect([l.get('elev_lat')?.label, l.get('face_pull')?.label, l.get('curl_biceps')?.label]).toEqual(['B1', 'B2', 'B3']);
    expect(l.has('remo_barra')).toBe(false);
  });
  it('una técnica distinta corta el grupo', () => {
    const d = dia({ principal: [t('press_militar', 'superserie'), t('jalon', 'circuito'), t('remo_barra', 'superserie')] });
    expect(etiquetasGrupo(d).size).toBe(3);
    expect(etiquetasGrupo(d).get('remo_barra')?.label).toBe('C1');
  });
});

describe('duración y volumen', () => {
  it('suma series por (35 s + descanso), y los minutos de cardio al pie de la letra', () => {
    const d = dia({
      principal: [fila('press_banca', { series: 4, descanso: 150 })],
      cardio: [fila('bici', { reps: '10 min', series: 1 })],
    });
    // 4 × (35 + 150) = 740 s + 600 s = 1340 s ≈ 22 min
    expect(minutosDia(d)).toBe(22);
  });
  it('en una superserie solo se descansa al final del grupo', () => {
    const sola = dia({ principal: [fila('press_militar', { series: 3, descanso: 90 }), fila('jalon', { series: 3, descanso: 90 })] });
    const junta = dia({
      principal: [
        fila('press_militar', { series: 3, descanso: 90, tecnica: 'superserie' }),
        fila('jalon', { series: 3, descanso: 90, tecnica: 'superserie' }),
      ],
    });
    expect(minutosDia(junta)).toBeLessThan(minutosDia(sola));
  });
  it('las series por semana cuentan solo principal, accesorios y core, de todos los días', () => {
    const p = planNuevo();
    p.dias = [
      dia({
        principal: [fila('press_banca', { series: 4 })],
        calor: [fila('flexiones', { series: 2 })],
        core: [fila('plancha', { series: 3 })],
      }),
      dia({ accesorios: [fila('press_inc_manc', { series: 3 })] }),
    ];
    const w = seriesSemanales(p);
    expect(w.Pecho).toBe(7); // el calor no cuenta
    expect(w.Core).toBe(3);
    expect(w.Espalda).toBe(0);
  });
  it('avisa los grupos por debajo de 6 y por encima de 20 series', () => {
    const p = planNuevo();
    p.dias = [
      dia({ principal: [fila('press_banca', { series: 10 }), fila('press_inc_manc', { series: 10 }), fila('flexiones', { series: 3 })] }),
    ];
    const a = avisosVolumen(p);
    expect(a.find((x) => x.grupo === 'Pecho')).toEqual({ grupo: 'Pecho', series: 23, tipo: 'alto' });
    expect(a.find((x) => x.grupo === 'Espalda')?.tipo).toBe('bajo');
  });
});

describe('lo que ve el alumno', () => {
  it('se arma la lista simple con el primer día', () => {
    const p = planNuevo();
    p.dias = [
      dia({
        principal: [fila('press_banca', { series: 4, reps: '6–8', descanso: 150, id: 'a' })],
        core: [fila('plancha', { reps: '40 s', id: 'b' })],
      }),
      dia({ principal: [fila('sentadilla')] }),
    ];
    expect(ejerciciosDelPlan(p)).toMatchObject([
      { id: 'a', name: 'Press de banca con barra', sets: 4, reps: 6, kg: 0, rest: 150 },
      { id: 'b', name: 'Plancha frontal', sets: 3, reps: 40, kg: 0, rest: 45 },
    ]);
  });
  it('cada ejercicio lleva su bloque, reps, carga, técnica y nota para entrenar', () => {
    const p = planNuevo();
    p.dias = [
      dia({
        principal: [fila('press_banca', { reps: '6–8', carga: 'RIR 2', tecnica: 'drop', nota: 'Bajá lento', id: 'a' })],
        calma: [fila('plancha', { carga: '—', id: 'b' })],
      }),
    ];
    const [a, b] = ejerciciosDelDia(p, 0);
    expect(a.guia).toEqual({ bloque: 'Principal', reps: '6–8', carga: 'RIR 2', tecnica: 'Drop set', nota: 'Bajá lento' });
    expect(b.guia).toMatchObject({ bloque: 'Vuelta a la calma', carga: '', tecnica: '' });
  });
  it('una carga en peso arranca el entrenamiento con esos kg; RIR o RPE no', () => {
    expect(kgDeCarga('20 kg')).toBe(20);
    expect(kgDeCarga('22,5 kg')).toBe(22.5);
    expect(kgDeCarga('20/25 kg')).toBe(20);
    expect(kgDeCarga('45 lb')).toBeCloseTo(20.412, 3);
    expect(kgDeCarga('RIR 2')).toBe(0);
    expect(kgDeCarga('')).toBe(0);
  });
  it('los días se nombran con su número', () => {
    const p = planNuevo();
    p.dias = [
      { ...dia({}), nombre: 'Pecho' },
      { ...dia({}), nombre: '' },
    ];
    expect(nombresDias(p)).toEqual(['Día 1 · Pecho', 'Día 2']);
  });
  it('un texto sin números usa 10 repeticiones', () => {
    const p = planNuevo();
    p.dias = [dia({ principal: [fila('press_banca', { reps: 'al fallo' })] })];
    expect(ejerciciosDelPlan(p)[0].reps).toBe(10);
  });
  it('el resumen cuenta todos los días', () => {
    const p = planNuevo();
    p.dias = [
      dia({ principal: [fila('press_banca', { series: 4 })] }),
      dia({ principal: [fila('sentadilla', { series: 3 }), fila('prensa', { series: 3 })] }),
    ];
    expect(resumenPlan(p)).toEqual({ dias: 2, ejercicios: 3, series: 10 });
  });
});

describe('copiar y comparar', () => {
  it('copiar un día da filas con ids nuevos y no comparte listas', () => {
    const d = dia({ principal: [fila('press_banca', { id: 'x', alt: ['flexiones'] })] });
    const c = copiarDia(d);
    expect(c.nombre).toBe('D (copia)');
    expect(c.bloques.principal[0].id).not.toBe('x');
    c.bloques.principal[0].alt.push('otra');
    expect(d.bloques.principal[0].alt).toEqual(['flexiones']);
  });
  it('copiarPlan no comparte nada con el original', () => {
    const p = planNuevo();
    p.dias[0].bloques.principal.push(fila('press_banca'));
    const c = copiarPlan(p);
    expect(planesIguales(p, c)).toBe(true);
    c.dias[0].bloques.principal[0].series = 9;
    expect(planesIguales(p, c)).toBe(false);
    expect(p.dias[0].bloques.principal[0].series).toBe(3);
  });
});

describe('normalizarPlan (lo guardado no es de fiar)', () => {
  it('lo que no es un plan se rechaza', () => {
    expect(normalizarPlan(null)).toBeNull();
    expect(normalizarPlan('x')).toBeNull();
  });
  it('un plan guardado y vuelto a leer queda igual', () => {
    const p = planNuevo();
    p.estado = 'publicada';
    p.dias = [dia({ principal: [fila('press_banca', { tecnica: 'drop', nota: 'lento', alt: ['flexiones'] })], cardio: [fila('bici')] })];
    expect(normalizarPlan(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it('descarta ejercicios que no existen y corrige valores fuera de rango', () => {
    const r = normalizarPlan({
      dias: [
        {
          nombre: 'x'.repeat(100),
          bloques: {
            principal: [
              { id: 'a', ex: 'inventado', series: 3 },
              {
                id: 'b',
                ex: 'press_banca',
                series: 99,
                descanso: -5,
                tecnica: 'rara',
                alt: ['press_banca', 'flexiones', 'dominadas', 'jalon', 'nada'],
              },
            ],
          },
        },
      ],
      nivel: 9,
      minutos: 1,
    });
    expect(r?.dias[0].nombre).toHaveLength(40);
    expect(r?.dias[0].bloques.principal).toHaveLength(1);
    expect(r?.dias[0].bloques.principal[0]).toMatchObject({ series: 10, descanso: 0, tecnica: 'normal', alt: ['flexiones', 'dominadas'] });
    expect(r?.nivel).toBe(3);
    expect(r?.minutos).toBe(15);
  });
  it('sin días queda con uno vacío; ids repetidos se vuelven únicos', () => {
    expect(normalizarPlan({})?.dias).toHaveLength(1);
    const r = normalizarPlan({
      dias: [
        {
          nombre: 'a',
          bloques: {
            principal: [
              { id: 'z', ex: 'press_banca' },
              { id: 'z', ex: 'jalon' },
            ],
          },
        },
      ],
    });
    expect(new Set(r?.dias[0].bloques.principal.map((f) => f.id)).size).toBe(2);
  });
  it('corta en los máximos de días y de filas por bloque', () => {
    const dias = Array.from({ length: 12 }, () => ({
      nombre: 'd',
      bloques: { principal: Array.from({ length: 40 }, () => ({ ex: 'press_banca' })) },
    }));
    const r = normalizarPlan({ dias });
    expect(r?.dias).toHaveLength(7);
    expect(r?.dias[0].bloques.principal).toHaveLength(20);
    expect(ejercicioDe('press_banca')).toBeTruthy();
  });
});

describe('rutinas viejas del alumno (lista simple)', () => {
  it('se pasan a un día con los nombres de la biblioteca o como ejercicio libre', () => {
    const p = planDesdeEjercicios([
      { id: 'a', name: '  press de BANCA con barra ', sets: 4, reps: 8, kg: 60, rest: 120 },
      { id: 'b', name: 'Mi ejercicio raro', sets: 3, reps: 12, kg: 0 },
      {
        id: 'c',
        name: 'Curl',
        sets: 3,
        reps: 12,
        kg: 10,
        perSet: [
          { reps: 12, kg: 10 },
          { reps: 10, kg: 12.5 },
          { reps: 8, kg: 15 },
        ],
      },
    ]);
    expect(p.dias).toHaveLength(1);
    const [a, b, c] = p.dias[0].bloques.principal;
    expect(a).toMatchObject({ id: 'a', ex: 'press_banca', series: 4, reps: '8', carga: '60 kg', descanso: 120 });
    expect(b).toMatchObject({ ex: exLibre('Mi ejercicio raro'), carga: '', descanso: 90 });
    expect(nombreEjercicio(b.ex)).toBe('Mi ejercicio raro');
    expect(c).toMatchObject({ series: 3, reps: '12/10/8', carga: '10/12,5/15 kg' });
  });
  it('siempre da el mismo plan (no aparecen cambios sin guardar)', () => {
    const exs = [{ id: 'a', name: 'X', sets: 3, reps: 10, kg: 20 }];
    expect(planesIguales(planDesdeEjercicios(exs), planDesdeEjercicios(exs))).toBe(true);
  });
  it('más de 20 ejercicios siguen en Accesorios', () => {
    const exs = Array.from({ length: 25 }, (_, i) => ({ id: `e${i}`, name: `E${i}`, sets: 3, reps: 10, kg: 0 }));
    const d = planDesdeEjercicios(exs).dias[0];
    expect([d.bloques.principal.length, d.bloques.accesorios.length]).toEqual([20, 5]);
  });
  it('el ejercicio libre sobrevive a la validación y se entrena con su nombre', () => {
    const p = normalizarPlan(planDesdeEjercicios([{ id: 'a', name: 'Sentadilla sumo en multipower', sets: 3, reps: 10, kg: 40 }]));
    const [e] = ejerciciosDelDia(p!, 0);
    expect(e).toMatchObject({ name: 'Sentadilla sumo en multipower', kg: 40, reps: 10 });
    expect(normalizarPlan({ dias: [{ bloques: { principal: [{ ex: 'libre:' }] } }] })?.dias[0].bloques.principal).toEqual([]);
  });
});

describe('superseries al entrenar', () => {
  const t = (ex: string, tecnica: Tecnica) => fila(ex, { tecnica, id: ex });
  it('dos superseries seguidas en Principal: la primera enlaza con la segunda', () => {
    const p = planNuevo();
    p.dias = [dia({ principal: [t('press_militar', 'superserie'), t('jalon', 'superserie')] })];
    const [a, b] = ejerciciosDelDia(p, 0);
    expect(a.superset).toBe(true);
    expect(b.superset).not.toBe(true);
  });
  it('tres circuitos seguidos: las dos primeras enlazan y la última no', () => {
    const p = planNuevo();
    p.dias = [dia({ principal: [t('elev_lat', 'circuito'), t('face_pull', 'circuito'), t('curl_biceps', 'circuito')] })];
    const [a, b, c] = ejerciciosDelDia(p, 0);
    expect([a.superset, b.superset]).toEqual([true, true]);
    expect(c).not.toHaveProperty('superset');
  });
  it('una superserie en Principal y otra en Accesorios no se enlazan entre bloques', () => {
    const p = planNuevo();
    p.dias = [dia({ principal: [t('press_militar', 'superserie')], accesorios: [t('jalon', 'superserie')] })];
    const [a, b] = ejerciciosDelDia(p, 0);
    expect(a).not.toHaveProperty('superset');
    expect(b).not.toHaveProperty('superset');
  });
  it('una superserie seguida de un circuito son tandas distintas, y una fila sola no enlaza', () => {
    const p = planNuevo();
    p.dias = [dia({ principal: [t('press_militar', 'superserie'), t('elev_lat', 'circuito'), t('remo_barra', 'superserie')] })];
    const lista = ejerciciosDelDia(p, 0);
    expect(lista.map((e) => e.superset)).toEqual([undefined, undefined, undefined]);
  });
  it('una fila normal no lleva superset', () => {
    const p = planNuevo();
    p.dias = [dia({ principal: [fila('press_banca', { id: 'a' })] })];
    const [a] = ejerciciosDelDia(p, 0);
    expect(a).not.toHaveProperty('superset');
  });
});
