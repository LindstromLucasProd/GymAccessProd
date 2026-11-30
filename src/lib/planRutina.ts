/**
 * El plan de una rutina: días, bloques y ejercicios con técnica, carga, descanso, notas y alternativas.
 * Todo puro (sin React ni base de datos) para poder probarlo.
 */
import { DEFAULT_REST, type Exercise } from '../data/types';
import { ejercicioDe, BIBLIOTECA } from './biblioteca';
import { LB_PER_KG, fmtPeso, type Unit } from './unidades';

export type BloqueId = 'calor' | 'principal' | 'accesorios' | 'core' | 'cardio' | 'calma';
export const BLOQUES: { id: BloqueId; label: string }[] = [
  { id: 'calor', label: 'Entrada en calor' },
  { id: 'principal', label: 'Principal' },
  { id: 'accesorios', label: 'Accesorios' },
  { id: 'core', label: 'Core' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'calma', label: 'Vuelta a la calma' },
];
export const nombreBloque = (id: BloqueId) => BLOQUES.find((b) => b.id === id)?.label ?? id;

export type Tecnica = 'normal' | 'superserie' | 'circuito' | 'drop';
/** Nombre y colores de cada técnica (los colores son variables del tema). */
export const TECNICAS: Record<Tecnica, { label: string; bg: string; fg: string; marca: string }> = {
  normal: { label: 'Normal', bg: 'var(--s1)', fg: 'var(--tx2)', marca: 'var(--s3)' },
  superserie: { label: 'Superserie', bg: 'var(--g-hipS)', fg: 'var(--g-hip)', marca: 'var(--sup)' },
  circuito: { label: 'Circuito', bg: 'var(--g-resS)', fg: 'var(--g-res)', marca: 'var(--cir)' },
  drop: { label: 'Drop set', bg: 'var(--ySoft)', fg: 'var(--yTx)', marca: 'var(--yLinea)' },
};
export const TECNICA_IDS = Object.keys(TECNICAS) as Tecnica[];

export type Objetivo = 'hip' | 'fue' | 'gra' | 'res' | 'sal';
export const OBJETIVOS: Record<Objetivo, string> = {
  hip: 'Hipertrofia',
  fue: 'Fuerza',
  gra: 'Bajar grasa',
  res: 'Resistencia',
  sal: 'Salud general',
};
export const NIVELES = [
  { id: 1, label: 'Principiante' },
  { id: 2, label: 'Intermedio' },
  { id: 3, label: 'Avanzado' },
] as const;
export const DIVISIONES = ['Full body', 'Torso / Pierna', 'Torso / Pierna / Full body', 'Empuje / Tracción / Pierna', 'Tren inferior'];
export const EQUIPAMIENTOS = ['Gimnasio completo', 'Peso libre', 'En casa'];

// ——— Ejercicios libres ———
/** Ejercicio que no está en la biblioteca (viene de una rutina vieja del alumno): el id es `libre:<nombre>`. */
export const PREFIJO_LIBRE = 'libre:';
export const MAX_NOMBRE_LIBRE = 60;
export const esLibre = (ex: string) => ex.startsWith(PREFIJO_LIBRE);
export const exLibre = (nombre: string) => PREFIJO_LIBRE + (nombre.trim() || 'Ejercicio').slice(0, MAX_NOMBRE_LIBRE);
/** Nombre para mostrar: el de la biblioteca o el que escribió el alumno. */
export const nombreEjercicio = (ex: string) => ejercicioDe(ex)?.nombre ?? (esLibre(ex) ? ex.slice(PREFIJO_LIBRE.length) : ex);
const exValido = (ex: string) =>
  !!ejercicioDe(ex) || (esLibre(ex) && ex.length > PREFIJO_LIBRE.length && ex.length <= PREFIJO_LIBRE.length + MAX_NOMBRE_LIBRE);

/** Una fila del día: un ejercicio de la biblioteca (o libre) con lo que hay que hacer. */
export type Fila = {
  id: string;
  /** Id del ejercicio en la biblioteca. */
  ex: string;
  series: number;
  /** Repeticiones: texto libre ('10', '6–8', '40 s', '10 min'). */
  reps: string;
  /** Carga: texto libre ('RIR 2', 'RPE 7', 'Zona 2'). */
  carga: string;
  /** Descanso en segundos (0 = sin descanso). */
  descanso: number;
  tecnica: Tecnica;
  nota: string;
  /** Hasta dos ejercicios que lo pueden reemplazar. */
  alt: string[];
};
export type Dia = { nombre: string; bloques: Record<BloqueId, Fila[]> };

export type EstadoPlan = 'borrador' | 'publicada';
export type PlanRutina = {
  estado: EstadoPlan;
  /** 1 la primera vez; sube cuando se publica «solo para nuevas asignaciones». */
  version: number;
  descripcion: string;
  objetivo: Objetivo;
  nivel: 1 | 2 | 3;
  diasPorSemana: number;
  minutos: number;
  semanas: number;
  division: string;
  equipamiento: string;
  paraQuien: string;
  noParaQuien: string;
  dias: Dia[];
};

// ——— Límites (los hace cumplir también la base) ———
export const MAX_DIAS = 7;
export const MAX_FILAS_BLOQUE = 20;
export const MAX_SERIES = 10;
export const MAX_ALTERNATIVAS = 2;
export const MAX_DESCANSO = 600;
export const MAX_TEXTO = 400;
export const MAX_CORTO = 40;

let cont = 0;
export const idFila = () => `f${Date.now().toString(36)}${(cont++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const bloquesVacios = (): Record<BloqueId, Fila[]> => ({
  calor: [],
  principal: [],
  accesorios: [],
  core: [],
  cardio: [],
  calma: [],
});
export const diaNuevo = (nombre = 'Nuevo'): Dia => ({ nombre, bloques: bloquesVacios() });

export function planNuevo(): PlanRutina {
  return {
    estado: 'borrador',
    version: 1,
    descripcion: '',
    objetivo: 'hip',
    nivel: 2,
    diasPorSemana: 3,
    minutos: 60,
    semanas: 8,
    division: DIVISIONES[0],
    equipamiento: EQUIPAMIENTOS[0],
    paraQuien: '',
    noParaQuien: '',
    dias: [diaNuevo('Entrenamiento')],
  };
}

/** Valores que se proponen al sumar un ejercicio, según su músculo. */
export function filaNueva(exId: string): Fila {
  const m = ejercicioDe(exId)?.musculo;
  const [series, reps, carga, descanso] =
    m === 'Cardio'
      ? [1, '10 min', 'Zona 2', 0]
      : m === 'Movilidad'
        ? [2, '10', '—', 0]
        : m === 'Core'
          ? [3, '12', 'RPE 6', 45]
          : [3, '10–12', 'RIR 2', 90];
  return { id: idFila(), ex: exId, series, reps, carga, descanso, tecnica: 'normal', nota: '', alt: [] };
}

export const copiarFila = (f: Fila): Fila => ({ ...f, id: idFila(), alt: [...f.alt] });
export const copiarDia = (d: Dia, nombre = `${d.nombre} (copia)`): Dia => ({
  nombre,
  bloques: Object.fromEntries(BLOQUES.map((b) => [b.id, d.bloques[b.id].map(copiarFila)])) as Record<BloqueId, Fila[]>,
});
export const copiarPlan = (p: PlanRutina): PlanRutina => ({
  ...p,
  dias: p.dias.map((d) => ({
    nombre: d.nombre,
    bloques: Object.fromEntries(BLOQUES.map((b) => [b.id, d.bloques[b.id].map((f) => ({ ...f, alt: [...f.alt] }))])) as Record<
      BloqueId,
      Fila[]
    >,
  })),
});

export const filasDe = (d: Dia): Fila[] => BLOQUES.flatMap((b) => d.bloques[b.id]);

/** Letra y número de cada fila que forma parte de una superserie o un circuito (A1, A2, B1…). */
export type EtiquetaGrupo = { label: string; color: string; ultima: boolean };
export function etiquetasGrupo(d: Dia): Map<string, EtiquetaGrupo> {
  const out = new Map<string, EtiquetaGrupo>();
  let letra = 0;
  for (const b of BLOQUES) {
    const filas = d.bloques[b.id];
    let i = 0;
    while (i < filas.length) {
      const t = filas[i].tecnica;
      if (t === 'superserie' || t === 'circuito') {
        let j = i;
        while (j < filas.length && filas[j].tecnica === t) j++;
        const L = 'ABCDEFGH'[letra++ % 8];
        for (let k = i; k < j; k++) out.set(filas[k].id, { label: `${L}${k - i + 1}`, color: TECNICAS[t].marca, ultima: k === j - 1 });
        i = j;
      } else i++;
    }
  }
  return out;
}

/** Minutos que lleva el día: lo que dura cada serie más el descanso (en una superserie, solo se descansa al final del grupo). */
export function minutosDia(d: Dia): number {
  const lab = etiquetasGrupo(d);
  let s = 0;
  for (const f of filasDe(d)) {
    const m = /(\d+)\s*min/.exec(f.reps);
    if (m) {
      s += parseInt(m[1], 10) * 60 * f.series;
      continue;
    }
    const l = lab.get(f.id);
    s += f.series * (35 + (l && !l.ultima ? 15 : f.descanso));
  }
  return Math.round(s / 60);
}

export const totalSeries = (d: Dia) => filasDe(d).reduce((a, f) => a + f.series, 0);

/** Grupos que se muestran en el gráfico semanal (orden y sigla). */
export const GRUPOS_SEMANA: [string, string][] = [
  ['Pecho', 'Pec'],
  ['Espalda', 'Esp'],
  ['Hombros', 'Hom'],
  ['Bíceps', 'Bíc'],
  ['Tríceps', 'Trí'],
  ['Piernas', 'Pie'],
  ['Isquios', 'Isq'],
  ['Glúteos', 'Glú'],
  ['Gemelos', 'Gem'],
  ['Core', 'Core'],
];
/** Rango recomendado de series por semana y por grupo. */
export const SERIES_MIN = 6;
export const SERIES_MAX = 20;

/** Series de cada semana por grupo muscular (solo cuentan los bloques de trabajo: principal, accesorios y core). */
export function seriesSemanales(p: PlanRutina): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(GRUPOS_SEMANA.map(([m]) => [m, 0]));
  for (const d of p.dias)
    for (const b of ['principal', 'accesorios', 'core'] as const)
      for (const f of d.bloques[b]) {
        const m = ejercicioDe(f.ex)?.musculo;
        if (m && m in out) out[m] += f.series;
      }
  return out;
}

export type AvisoVolumen = { grupo: string; series: number; tipo: 'bajo' | 'alto' };
export function avisosVolumen(p: PlanRutina): AvisoVolumen[] {
  const w = seriesSemanales(p);
  const out: AvisoVolumen[] = [];
  for (const [m] of GRUPOS_SEMANA) if (w[m] < SERIES_MIN) out.push({ grupo: m, series: w[m], tipo: 'bajo' });
  for (const [m] of GRUPOS_SEMANA) if (w[m] > SERIES_MAX) out.push({ grupo: m, series: w[m], tipo: 'alto' });
  return out;
}

/** Ejercicios del mismo músculo que se pueden sugerir como alternativa (que no sean él mismo ni ya estén). */
export const alternativasPosibles = (f: Fila): string[] => {
  const m = ejercicioDe(f.ex)?.musculo;
  return BIBLIOTECA.filter((e) => e.musculo === m && e.id !== f.ex && !f.alt.includes(e.id)).map((e) => e.id);
};

// ——— Lo que ve el alumno ———

/** El primer número de un texto ('6–8' → 6, '40 s' → 40). */
const primerNumero = (t: string, porDefecto: number) => {
  const m = /\d+/.exec(t);
  return m ? Math.max(1, Math.min(999, parseInt(m[0], 10))) : porDefecto;
};
/** Si la carga es un peso ('20 kg', '22,5 kg', '45 lb' o '20/25 kg': el primero), los kg para arrancar; si no (RIR, RPE…), 0. */
export const kgDeCarga = (t: string): number => {
  const m = /^\s*(\d+(?:[.,]\d+)?)(?:\s*\/\s*[\d.,]+)*\s*(kg|lb)\b/i.exec(t);
  if (!m) return 0;
  const n = parseFloat(m[1].replace(',', '.'));
  return Math.round((m[2].toLowerCase() === 'lb' ? n / LB_PER_KG : n) * 1000) / 1000;
};

/**
 * Los ejercicios del primer día, en el formato que lee la app del alumno (lista simple).
 * La app del alumno todavía no distingue días ni bloques: ve el Día 1.
 */
export function ejerciciosDelPlan(p: PlanRutina): Exercise[] {
  return ejerciciosDelDia(p, 0);
}

/**
 * Qué filas de un bloque quedan enlazadas con la siguiente: una superserie o circuito enlaza cada fila con la
 * siguiente de su misma técnica. La última de cada tanda (y una fila sola) no enlaza nada.
 */
const enlazadas = (filas: Fila[]): boolean[] =>
  filas.map(
    (f, k) => (f.tecnica === 'superserie' || f.tecnica === 'circuito') && k < filas.length - 1 && filas[k + 1].tecnica === f.tecnica,
  );

/** Los ejercicios de un día del plan, en la lista simple que lee la app del alumno. */
export function ejerciciosDelDia(p: PlanRutina, dia: number): Exercise[] {
  const d = p.dias[dia];
  if (!d) return [];
  return BLOQUES.flatMap((b) => {
    const enlaza = enlazadas(d.bloques[b.id]);
    return d.bloques[b.id].map((f, k) => ({
      id: f.id,
      name: nombreEjercicio(f.ex),
      sets: f.series,
      reps: primerNumero(f.reps, 10),
      kg: kgDeCarga(f.carga),
      rest: f.descanso,
      ...(enlaza[k] ? { superset: true } : {}),
      guia: {
        bloque: b.label,
        reps: f.reps,
        carga: f.carga === '—' ? '' : f.carga,
        tecnica: f.tecnica === 'normal' ? '' : TECNICAS[f.tecnica].label,
        nota: f.nota,
      },
    }));
  });
}

/** Nombre corto de cada día ('Día 1 · Pecho') para elegir cuál entrenar. */
export const nombresDias = (p: PlanRutina): string[] => p.dias.map((d, i) => `Día ${i + 1}${d.nombre ? ` · ${d.nombre}` : ''}`);

/** Cantidad de ejercicios y series de todo el plan (para las listas). */
export function resumenPlan(p: PlanRutina): { dias: number; ejercicios: number; series: number } {
  let ejercicios = 0;
  let series = 0;
  for (const d of p.dias) {
    ejercicios += filasDe(d).length;
    series += totalSeries(d);
  }
  return { dias: p.dias.length, ejercicios, series };
}

// ——— Validación de lo guardado ———
const esNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const texto = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
const entero = (x: unknown, min: number, max: number, def: number) => (esNum(x) ? Math.max(min, Math.min(max, Math.round(x))) : def);
const esTecnica = (x: unknown): x is Tecnica => typeof x === 'string' && x in TECNICAS;
const esObjetivo = (x: unknown): x is Objetivo => typeof x === 'string' && x in OBJETIVOS;

function normalizarFila(raw: unknown, usados: Set<string>): Fila | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.ex !== 'string' || !exValido(o.ex)) return null;
  let id = typeof o.id === 'string' && o.id.length > 0 && o.id.length <= 40 ? o.id : idFila();
  while (usados.has(id)) id = idFila();
  usados.add(id);
  const alt = Array.isArray(o.alt)
    ? [...new Set(o.alt.filter((a): a is string => typeof a === 'string' && !!ejercicioDe(a) && a !== o.ex))].slice(0, MAX_ALTERNATIVAS)
    : [];
  return {
    id,
    ex: o.ex,
    series: entero(o.series, 1, MAX_SERIES, 3),
    reps: texto(o.reps, MAX_CORTO),
    carga: texto(o.carga, MAX_CORTO),
    descanso: entero(o.descanso, 0, MAX_DESCANSO, 0),
    tecnica: esTecnica(o.tecnica) ? o.tecnica : 'normal',
    nota: texto(o.nota, MAX_TEXTO),
    alt,
  };
}

/** Valida un plan que viene de la base (no se confía en su forma). Devuelve null si no es un plan. */
export function normalizarPlan(raw: unknown): PlanRutina | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const base = planNuevo();
  const usados = new Set<string>();
  const dias: Dia[] = [];
  for (const d of (Array.isArray(o.dias) ? o.dias : []).slice(0, MAX_DIAS)) {
    if (!d || typeof d !== 'object') continue;
    const dd = d as Record<string, unknown>;
    const bl = (dd.bloques && typeof dd.bloques === 'object' ? dd.bloques : {}) as Record<string, unknown>;
    const bloques = bloquesVacios();
    for (const b of BLOQUES) {
      const filas = Array.isArray(bl[b.id]) ? (bl[b.id] as unknown[]) : [];
      bloques[b.id] = filas
        .slice(0, MAX_FILAS_BLOQUE)
        .map((f) => normalizarFila(f, usados))
        .filter((f): f is Fila => f !== null);
    }
    dias.push({ nombre: texto(dd.nombre, MAX_CORTO), bloques });
  }
  return {
    estado: o.estado === 'publicada' ? 'publicada' : 'borrador',
    version: entero(o.version, 1, 99, 1),
    descripcion: texto(o.descripcion, MAX_TEXTO),
    objetivo: esObjetivo(o.objetivo) ? o.objetivo : base.objetivo,
    nivel: entero(o.nivel, 1, 3, 2) as 1 | 2 | 3,
    diasPorSemana: entero(o.diasPorSemana, 1, 7, base.diasPorSemana),
    minutos: entero(o.minutos, 15, 150, base.minutos),
    semanas: entero(o.semanas, 1, 52, base.semanas),
    division: texto(o.division, MAX_CORTO) || base.division,
    equipamiento: texto(o.equipamiento, MAX_CORTO) || base.equipamiento,
    paraQuien: texto(o.paraQuien, MAX_TEXTO),
    noParaQuien: texto(o.noParaQuien, MAX_TEXTO),
    dias: dias.length ? dias : base.dias,
  };
}

// ——— Rutinas viejas (lista simple) ———
const clave = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const POR_NOMBRE = new Map(BIBLIOTECA.map((e) => [clave(e.nombre), e.id]));
const entre = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)));

/**
 * Pasa una rutina de lista simple a un plan de un día (bloque Principal; si no entra, sigue en Accesorios).
 * Los nombres que coinciden con la biblioteca pasan a ser de la biblioteca; los demás quedan como ejercicio libre.
 * Los kg van a la carga ('20 kg') y las series divididas a texto ('12/10/8'). Usa los ids de los ejercicios: siempre da lo mismo.
 */
export function planDesdeEjercicios(exs: Exercise[], unit: Unit = 'kg'): PlanRutina {
  const p = planNuevo();
  const filas: Fila[] = exs.map((e, i) => {
    const series = e.perSet?.length ? e.perSet : Array.from({ length: Math.max(1, e.sets) }, () => ({ reps: e.reps, kg: e.kg }));
    const reps = new Set(series.map((x) => x.reps)).size === 1 ? String(series[0].reps) : series.map((x) => x.reps).join('/');
    const kgs = series.map((x) => x.kg);
    const carga = kgs.every((k) => !k)
      ? ''
      : `${new Set(kgs).size === 1 ? fmtPeso(kgs[0], unit) : kgs.map((k) => fmtPeso(k, unit)).join('/')} ${unit}`;
    return {
      id: (e.id || `v${i}`).slice(0, 40),
      ex: POR_NOMBRE.get(clave(e.name)) ?? exLibre(e.name),
      series: entre(series.length, 1, MAX_SERIES),
      reps: reps.slice(0, MAX_CORTO),
      carga: carga.slice(0, MAX_CORTO),
      descanso: entre(e.rest ?? DEFAULT_REST, 0, MAX_DESCANSO),
      tecnica: 'normal',
      nota: '',
      alt: [],
    };
  });
  p.dias[0].bloques.principal = filas.slice(0, MAX_FILAS_BLOQUE);
  p.dias[0].bloques.accesorios = filas.slice(MAX_FILAS_BLOQUE, MAX_FILAS_BLOQUE * 2);
  return p;
}

/** Los dos planes son el mismo (para saber si hay cambios sin guardar). */
export const planesIguales = (a: PlanRutina, b: PlanRutina) => JSON.stringify(a) === JSON.stringify(b);
