/**
 * Plan semanal del gimnasio: qué sesión (un día de una rutina) toca cada día de la semana, para todos o separada
 * por género. Todo puro (sin React ni base de datos) para poder probarlo.
 */
import type { Exercise, Routine } from '../data/types';
import { addDays, diaSemana } from './dates';
import { filasDe, minutosDia, ejerciciosDelDia, type Objetivo } from './planRutina';

/** Una sesión: el día `dia` (desde 0) de la rutina `rutina`. Las rutinas de lista simple tienen un solo día (0). */
export type Sesion = { rutina: string; dia: number };
export type Modo = 'todos' | 'genero' | 'descanso' | 'cerrado';
export type Hueco = 'todos' | 'h' | 'm';
/** Un día del plan. En modo «genero», `todos` es la sesión de quien no cargó su género. */
export type DiaPlan = { modo: Modo; todos: Sesion | null; h: Sesion | null; m: Sesion | null };
export type Semana = DiaPlan[];

export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const DIAS_LARGOS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export const diaVacio = (modo: Modo = 'todos', todos: Sesion | null = null, h: Sesion | null = null, m: Sesion | null = null): DiaPlan => ({
  modo,
  todos,
  h,
  m,
});
export const semanaVacia = (): Semana => Array.from({ length: 7 }, () => diaVacio());
export const copiarSemana = (s: Semana): Semana =>
  s.map((d) => ({ ...d, todos: d.todos && { ...d.todos }, h: d.h && { ...d.h }, m: d.m && { ...d.m } }));
export const mismaSesion = (a: Sesion | null, b: Sesion | null) =>
  a === null ? b === null : b !== null && a.rutina === b.rutina && a.dia === b.dia;
export const mismoDia = (a: DiaPlan, b: DiaPlan) =>
  a.modo === b.modo && mismaSesion(a.todos, b.todos) && mismaSesion(a.h, b.h) && mismaSesion(a.m, b.m);

// ——— Semanas ———

/** El lunes de la semana del día `k` (AAAA-MM-DD). */
export const lunesDe = (k: string) => addDays(k, -((diaSemana(k) + 6) % 7));
/** Índice del día dentro de la semana (lunes = 0 … domingo = 6). */
export const indiceDia = (k: string) => (diaSemana(k) + 6) % 7;

/** Lo que se guardó de una semana. */
export type FilaSemana = { semana: string; borrador: Semana; publicado: Semana | null; repetir: boolean };

/**
 * El plan que rige una semana: el suyo si tiene, o el de la última semana anterior marcada «repetir».
 * `cual` elige el borrador (lo que se está armando) o lo publicado (lo que ven los alumnos).
 */
export function planDeSemana(
  filas: FilaSemana[],
  semana: string,
  cual: 'borrador' | 'publicado',
): { plan: Semana; desde: string | null; repetir: boolean } {
  const propia = filas.find((f) => f.semana === semana);
  const elegir = (f: FilaSemana) => (cual === 'borrador' ? f.borrador : f.publicado);
  if (propia && elegir(propia)) return { plan: copiarSemana(elegir(propia)!), desde: semana, repetir: propia.repetir };
  const anterior = filas.filter((f) => f.semana < semana && f.repetir && elegir(f)).sort((a, b) => (a.semana < b.semana ? 1 : -1))[0];
  if (anterior) return { plan: copiarSemana(elegir(anterior)!), desde: anterior.semana, repetir: true };
  return { plan: semanaVacia(), desde: null, repetir: propia?.repetir ?? true };
}

/** Cuántos días cambiaron respecto de lo publicado. */
export const cambiosEntre = (a: Semana, b: Semana) => a.reduce((n, d, i) => n + (mismoDia(d, b[i]) ? 0 : 1), 0);

// ——— Editar ———

/** Lo que se suelta sobre un día: una sesión de la biblioteca, una ya puesta en otro día (se mueve) o un día especial. */
export type Pieza =
  | { tipo: 'sesion'; sesion: Sesion }
  | { tipo: 'mover'; sesion: Sesion; dia: number; hueco: Hueco }
  | { tipo: 'descanso' }
  | { tipo: 'cerrado' };

/** Pone una pieza en el día `dia`, hueco `hueco`. Devuelve una semana nueva (no toca la de entrada). */
export function poner(s: Semana, dia: number, hueco: Hueco, p: Pieza): Semana {
  const out = copiarSemana(s);
  if (p.tipo === 'descanso' || p.tipo === 'cerrado') {
    out[dia] = diaVacio(p.tipo === 'descanso' ? 'descanso' : 'cerrado');
    return out;
  }
  const d = out[dia];
  if (d.modo === 'descanso' || d.modo === 'cerrado') out[dia] = diaVacio('todos', p.sesion);
  else out[dia] = { ...d, [hueco]: { ...p.sesion } };
  if (p.tipo === 'mover' && !(p.dia === dia && p.hueco === hueco)) out[p.dia] = { ...out[p.dia], [p.hueco]: null };
  return out;
}
export function quitar(s: Semana, dia: number, hueco: Hueco): Semana {
  const out = copiarSemana(s);
  out[dia] = { ...out[dia], [hueco]: null };
  return out;
}
/** Pasa un día a «todos» o a «por género», sin perder lo que tenía. */
export function cambiarModo(s: Semana, dia: number, modo: 'todos' | 'genero'): Semana {
  const out = copiarSemana(s);
  const d = out[dia];
  out[dia] = modo === 'genero' ? diaVacio('genero', d.todos, d.h ?? d.todos, d.m ?? d.todos) : diaVacio('todos', d.todos ?? d.h ?? d.m);
  return out;
}
export function vaciarDia(s: Semana, dia: number): Semana {
  const out = copiarSemana(s);
  out[dia] = diaVacio();
  return out;
}

/** Avisos antes de publicar: días sin sesión o con un género sin sesión. */
export function avisosSemana(s: Semana): string[] {
  const out: string[] = [];
  s.forEach((d, i) => {
    if (d.modo === 'todos' && !d.todos) out.push(`${DIAS_LARGOS[i]} sin rutina`);
    if (d.modo === 'genero') {
      if (!d.h || !d.m) out.push(`${DIAS_LARGOS[i]}: falta ${!d.h ? 'Hombres' : 'Mujeres'}`);
      if (!d.todos) out.push(`${DIAS_LARGOS[i]}: sin rutina para alumnos sin género`);
    }
  });
  return out;
}

// ——— Qué ve cada alumno ———

export type Genero = 'h' | 'm' | null;
/** El género del alumno según lo que cargó en su app ('masculino' / 'femenino'; lo demás cuenta como sin género). */
export const generoDe = (sexo: string | null | undefined): Genero => (sexo === 'masculino' ? 'h' : sexo === 'femenino' ? 'm' : null);

/** La sesión que le toca a un alumno ese día. Quien no cargó su género recibe la de «todos». */
export function sesionPara(d: DiaPlan, g: Genero): Sesion | null {
  if (d.modo === 'descanso' || d.modo === 'cerrado') return null;
  if (d.modo === 'genero' && g) return d[g];
  return d.todos;
}

// ——— Las sesiones que se pueden elegir (sale de las rutinas) ———

export type InfoSesion = {
  sesion: Sesion;
  rutina: string;
  nombre: string;
  minutos: number;
  ejercicios: number;
  objetivo: Objetivo;
  nivel: 1 | 2 | 3 | null;
};

const minutosLista = (ex: Exercise[]) => Math.round(ex.reduce((s, e) => s + e.sets * (35 + (e.rest ?? 90)), 0) / 60);

/** Cada día de cada rutina publicada es una sesión. Las de lista simple son una sesión «Rutina completa». */
export function sesionesDe(rutinas: Routine[]): InfoSesion[] {
  const out: InfoSesion[] = [];
  for (const r of rutinas) {
    if (r.plan) {
      if (r.plan.estado === 'borrador' && !r.exercises.length) continue; // nunca se publicó
      r.plan.dias.forEach((d, i) => {
        if (!filasDe(d).length) return;
        out.push({
          sesion: { rutina: r.id, dia: i },
          rutina: r.title,
          nombre: d.nombre || `Día ${i + 1}`,
          minutos: minutosDia(d),
          ejercicios: filasDe(d).length,
          objetivo: r.plan!.objetivo,
          nivel: r.plan!.nivel,
        });
      });
    } else if (r.exercises.length && !r.draft) {
      out.push({
        sesion: { rutina: r.id, dia: 0 },
        rutina: r.title,
        nombre: 'Rutina completa',
        minutos: minutosLista(r.exercises),
        ejercicios: r.exercises.length,
        objetivo: r.goal ?? 'sal',
        nivel: r.level ?? null,
      });
    }
  }
  return out;
}
export const infoDe = (sesiones: InfoSesion[], s: Sesion | null) => (s ? sesiones.find((x) => mismaSesion(x.sesion, s)) : undefined);

/** La rutina que entrena el alumno para una sesión del plan (el día elegido, en la lista simple que usa la app). */
export function rutinaDeSesion(r: Routine, dia: number): Routine {
  if (!r.plan) return r;
  const d = r.plan.dias[dia];
  return {
    id: r.id,
    title: `${r.title} · ${d?.nombre || `Día ${dia + 1}`}`,
    exercises: ejerciciosDelDia(r.plan, dia),
    level: r.plan.nivel,
  };
}

// ——— Validación de lo guardado ———
const esModo = (x: unknown): x is Modo => x === 'todos' || x === 'genero' || x === 'descanso' || x === 'cerrado';
function sesionValida(x: unknown): Sesion | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (typeof o.rutina !== 'string' || !o.rutina) return null;
  const dia = typeof o.dia === 'number' && Number.isInteger(o.dia) && o.dia >= 0 && o.dia < 7 ? o.dia : 0;
  return { rutina: o.rutina, dia };
}
/** Valida una semana que viene de la base: siempre devuelve 7 días. */
export function normalizarSemana(raw: unknown): Semana {
  const arr = Array.isArray(raw) ? raw : [];
  return Array.from({ length: 7 }, (_, i) => {
    const o = (arr[i] && typeof arr[i] === 'object' ? arr[i] : {}) as Record<string, unknown>;
    const modo = esModo(o.modo) ? o.modo : 'todos';
    if (modo === 'descanso' || modo === 'cerrado') return diaVacio(modo);
    return diaVacio(
      modo,
      sesionValida(o.todos),
      modo === 'genero' ? sesionValida(o.h) : null,
      modo === 'genero' ? sesionValida(o.m) : null,
    );
  });
}
