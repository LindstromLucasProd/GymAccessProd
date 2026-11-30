/**
 * Biblioteca de ejercicios del editor de rutinas. Por ahora es una lista fija en el código
 * (más adelante pasa a una tabla propia: ver el backlog). Todo puro, sin React.
 */

export type Ejercicio = {
  id: string;
  nombre: string;
  musculo: string;
  patron: string;
  equipo: string;
  /** Músculos que ayudan, separados por coma ('' si no hay). */
  secundarios: string;
};

const E = (id: string, nombre: string, musculo: string, patron: string, equipo: string, secundarios: string): Ejercicio => ({
  id,
  nombre,
  musculo,
  patron,
  equipo,
  secundarios,
});

export const BIBLIOTECA: Ejercicio[] = [
  E('press_banca', 'Press de banca con barra', 'Pecho', 'Empuje horizontal', 'Barra', 'Tríceps, Hombro anterior'),
  E('press_inc_manc', 'Press inclinado con mancuernas', 'Pecho', 'Empuje horizontal', 'Mancuernas', 'Hombro anterior, Tríceps'),
  E('flexiones', 'Flexiones de brazos', 'Pecho', 'Empuje horizontal', 'Peso corporal', 'Tríceps, Core'),
  E('remo_barra', 'Remo con barra', 'Espalda', 'Tracción horizontal', 'Barra', 'Bíceps, Deltoides posterior'),
  E('jalon', 'Jalón al pecho', 'Espalda', 'Tracción vertical', 'Máquina', 'Bíceps'),
  E('dominadas', 'Dominadas', 'Espalda', 'Tracción vertical', 'Peso corporal', 'Bíceps, Core'),
  E('press_militar', 'Press militar con mancuernas', 'Hombros', 'Empuje vertical', 'Mancuernas', 'Tríceps'),
  E('elev_lat', 'Elevaciones laterales', 'Hombros', 'Aislamiento', 'Mancuernas', 'Trapecio'),
  E('face_pull', 'Face pull en polea', 'Hombros', 'Tracción horizontal', 'Polea', 'Trapecio, Manguito rotador'),
  E('curl_biceps', 'Curl de bíceps con barra Z', 'Bíceps', 'Aislamiento', 'Barra', 'Antebrazo'),
  E('curl_martillo', 'Curl martillo', 'Bíceps', 'Aislamiento', 'Mancuernas', 'Braquiorradial'),
  E('ext_triceps', 'Extensión de tríceps en polea', 'Tríceps', 'Aislamiento', 'Polea', ''),
  E('fondos', 'Fondos en paralelas', 'Tríceps', 'Empuje vertical', 'Peso corporal', 'Pecho, Hombro anterior'),
  E('sentadilla', 'Sentadilla con barra', 'Piernas', 'Sentadilla', 'Barra', 'Glúteos, Core'),
  E('prensa', 'Prensa 45°', 'Piernas', 'Sentadilla', 'Máquina', 'Glúteos'),
  E('estocadas', 'Estocadas búlgaras', 'Piernas', 'Zancada', 'Mancuernas', 'Glúteos'),
  E('peso_muerto_rum', 'Peso muerto rumano', 'Isquios', 'Bisagra', 'Barra', 'Glúteos, Espalda baja'),
  E('curl_femoral', 'Curl femoral acostado', 'Isquios', 'Aislamiento', 'Máquina', 'Gemelos'),
  E('hip_thrust', 'Hip thrust', 'Glúteos', 'Bisagra', 'Barra', 'Isquios'),
  E('gemelos', 'Elevación de talones de pie', 'Gemelos', 'Aislamiento', 'Máquina', ''),
  E('plancha', 'Plancha frontal', 'Core', 'Anti-extensión', 'Peso corporal', 'Hombros'),
  E('dead_bug', 'Dead bug', 'Core', 'Anti-extensión', 'Peso corporal', ''),
  E('pallof', 'Press Pallof', 'Core', 'Anti-rotación', 'Polea', 'Oblicuos'),
  E('movilidad_hombro', 'Movilidad de hombros con banda', 'Movilidad', 'Movilidad', 'Banda', 'Hombros'),
  E('gato_camello', 'Gato–camello', 'Movilidad', 'Movilidad', 'Peso corporal', 'Columna'),
  E('estiramiento', 'Estiramiento de pecho y dorsales', 'Movilidad', 'Movilidad', 'Peso corporal', ''),
  E('bici', 'Bicicleta fija', 'Cardio', 'Cardio', 'Máquina', 'Piernas'),
  E('remo_erg', 'Remo ergómetro', 'Cardio', 'Cardio', 'Máquina', 'Espalda, Piernas'),
];

const POR_ID = new Map(BIBLIOTECA.map((e) => [e.id, e]));
export const ejercicioDe = (id: string): Ejercicio | undefined => POR_ID.get(id);

/** Sigla de tres letras que se muestra en la miniatura. */
export const ABREVIATURA: Record<string, string> = {
  Pecho: 'PEC',
  Espalda: 'ESP',
  Hombros: 'HOM',
  Bíceps: 'BÍC',
  Tríceps: 'TRÍ',
  Piernas: 'PIE',
  Isquios: 'ISQ',
  Glúteos: 'GLÚ',
  Gemelos: 'GEM',
  Core: 'CORE',
  Movilidad: 'MOV',
  Cardio: 'CAR',
};
export const abreviaturaDe = (musculo: string) => ABREVIATURA[musculo] ?? musculo.slice(0, 3).toUpperCase();

/** Cómo se hace cada tipo de ejercicio (tres pasos), según su patrón de movimiento. */
export const PASOS: Record<string, string[]> = {
  'Empuje horizontal': [
    'Juntá los omóplatos y apoyá firme los pies.',
    'Bajá controlado hasta rozar el pecho, codos a unos 45°.',
    'Empujá fuerte sin despegar la cadera del banco.',
  ],
  'Empuje vertical': [
    'Parate firme con glúteos y abdomen activos.',
    'Empujá por encima de la cabeza sin arquear la espalda.',
    'Bajá controlado hasta la altura del mentón.',
  ],
  'Tracción horizontal': [
    'Inclinate con la espalda neutra.',
    'Tirá llevando los codos atrás y juntá los omóplatos.',
    'Volvé estirando por completo sin perder la postura.',
  ],
  'Tracción vertical': [
    'Agarrá un poco más abierto que los hombros.',
    'Tirá con los codos hacia las costillas, pecho arriba.',
    'Bajá lento hasta estirar los brazos.',
  ],
  Sentadilla: [
    'Pies al ancho de hombros, la carga firme.',
    'Bajá con el pecho alto hasta romper el paralelo.',
    'Subí empujando el piso, rodillas alineadas con los pies.',
  ],
  Bisagra: [
    'Rodillas apenas flexionadas, espalda neutra.',
    'Llevá la cadera atrás hasta sentir los isquios.',
    'Volvé apretando glúteos, sin hiperextender.',
  ],
  Zancada: [
    'Pie de atrás apoyado en el banco.',
    'Bajá vertical hasta que la rodilla de atrás casi toque.',
    'Subí empujando con el talón de adelante.',
  ],
  Aislamiento: [
    'Ajustá la máquina o el agarre a tu altura.',
    'Mové solo la articulación que trabaja, sin impulso.',
    'Pausá en la contracción y bajá lento.',
  ],
  'Anti-extensión': [
    'Apoyá antebrazos y puntas de pie.',
    'Meté la pelvis y apretá abdomen y glúteos.',
    'Respirá corto sin dejar caer la cadera.',
  ],
  'Anti-rotación': ['Parate de costado a la polea.', 'Empujá el agarre al frente sin dejar que te gire.', 'Sostené 1 s y volvé al pecho.'],
  Movilidad: ['Movete lento, sin rebotes.', 'Llevá cada posición al rango cómodo máximo.', 'Respirá profundo en cada repetición.'],
  Cardio: [
    'Ajustá el asiento y arrancá suave 2 minutos.',
    'Mantené un ritmo en el que puedas hablar (zona 2).',
    'Bajá la intensidad el último minuto.',
  ],
};
export const pasosDe = (e: Ejercicio): string[] => PASOS[e.patron] ?? PASOS.Aislamiento;

/** Valores distintos de un campo de la biblioteca (para los filtros). */
export const valoresDe = (campo: 'musculo' | 'patron' | 'equipo'): string[] => [...new Set(BIBLIOTECA.map((e) => e[campo]))];

export type FiltroBiblioteca = { q?: string; musculo?: string | null; patron?: string | null; equipo?: string | null };
/** Ejercicios que cumplen todos los filtros (buscar por nombre, sin importar mayúsculas). */
export function filtrarBiblioteca(f: FiltroBiblioteca): Ejercicio[] {
  const q = (f.q ?? '').trim().toLowerCase();
  return BIBLIOTECA.filter(
    (e) =>
      (!q || e.nombre.toLowerCase().includes(q)) &&
      (!f.musculo || e.musculo === f.musculo) &&
      (!f.patron || e.patron === f.patron) &&
      (!f.equipo || e.equipo === f.equipo),
  );
}
