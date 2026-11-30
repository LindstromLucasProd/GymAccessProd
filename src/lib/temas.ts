/**
 * Temas de color de la app: el amarillo de siempre y los de la carpeta de diseño. Cada uno trae su color de acento y sus logos.
 * Se guarda solo el color (`gimnasio.acento`; null = amarillo): los logos salen de él. Los archivos de `public/temas` se arman
 * con `python scripts/logos-temas.py`.
 */
export type Tema = {
  id: string;
  nombre: string;
  /** `#rrggbb`, o null para el amarillo de siempre. */
  acento: string | null;
  logoClaro: string;
  logoOscuro: string;
  simbolo: string;
  /** Texto blanco sobre el color (como en su logo). Sin esto lo elige la app según el contraste. */
  textoBlanco?: boolean;
};

const conLogos = (id: string, nombre: string, acento: string, textoBlanco = false): Tema => ({
  textoBlanco,
  id,
  nombre,
  acento,
  logoClaro: `/temas/${id}/logo-claro.png`,
  logoOscuro: `/temas/${id}/logo-oscuro.png`,
  simbolo: `/temas/${id}/simbolo.png`,
});

export const TEMA_AMARILLO: Tema = {
  id: 'amarillo',
  nombre: 'Amarillo',
  acento: null,
  logoClaro: '/logo-claro.png',
  logoOscuro: '/logo-oscuro.png',
  simbolo: '/simbolo.png',
};

export const TEMAS: readonly Tema[] = [
  TEMA_AMARILLO,
  conLogos('naranja-fuego', 'Naranja fuego', '#ff6a13'),
  conLogos('rojo-energia', 'Rojo energía', '#e5261c', true),
  conLogos('verde-lima', 'Verde lima', '#b8f000'),
  conLogos('turquesa', 'Turquesa', '#14c8b4'),
  conLogos('azul-electrico', 'Azul eléctrico', '#2e6aff', true), // un punto más oscuro que el logo (#2f6bff) para llegar a 4,5 con blanco
  conLogos('violeta', 'Violeta', '#7c4dff', true),
];

/** El tema de un color guardado. Un color que no es de ningún tema (elegido antes) usa los logos amarillos. */
export const temaDe = (acento: string | null): Tema => TEMAS.find((t) => t.acento === (acento?.toLowerCase() ?? null)) ?? TEMA_AMARILLO;
