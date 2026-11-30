/**
 * Color de acento configurable con contraste garantizado (WCAG 2.x).
 * El dueño elige un color; esta lógica deriva, para cada tema, los tonos que la interfaz necesita para que
 * texto, indicadores y botones cumplan AA sin depender de que la persona elija bien.
 * Todo contraste se calcula y se afirma sobre el hex final (ya recortado a sRGB), nunca sobre el valor OKLCH.
 */

/** El amarillo de siempre: el acento cuando el dueño no elige otro. */
export const AMARILLO = '#ffc700';

type Rgb = [number, number, number];

/** Superficies de cada tema (iguales a los tokens de styles.css). */
const SUPERFICIES = {
  oscuro: { bg: '#0a0a0a', s1: '#141414', s2: '#1d1d1d' },
  claro: { bg: '#f6f6f3', s1: '#ffffff', s2: '#efeeea' },
} as const;
/** Opacidad de `--ySoft` en cada tema (styles.css). */
const ALFA_SOFT = { oscuro: 0.14, claro: 0.28 } as const;
/** Textos posibles sobre el relleno, en orden de preferencia: Tinta del diseño, negro y blanco. */
const TEXTOS_SOBRE_RELLENO = ['#0b0b0b', '#000000', '#ffffff'] as const;
/** Colores de estado con los que el acento no debería confundirse. */
const ESTADOS = [
  { hex: '#e5261c', nombre: 'rojo', margen: 20 },
  { hex: '#2fd26b', nombre: 'verde', margen: 20 },
  { hex: '#ff9a1f', nombre: 'naranja de aviso', margen: 12 },
] as const;

const HEX = /^#[0-9a-f]{6}$/i;

export function esHexValido(hex: unknown): hex is string {
  return typeof hex === 'string' && HEX.test(hex);
}

function aRgb(hex: string): Rgb {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function aHex([r, g, b]: Rgb): string {
  return (
    '#' +
    [r, g, b]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

const aLineal = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const deLineal = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function luminancia(rgb: Rgb): number {
  const [r, g, b] = rgb.map(aLineal) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrasteRgb(a: Rgb, b: Rgb): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Contraste WCAG 2.x entre dos colores `#rrggbb` (de 1 a 21). */
export function contraste(a: string, b: string): number {
  return contrasteRgb(aRgb(a), aRgb(b));
}

/** Compone `color` con opacidad `alfa` sobre `fondo`. */
function componer(color: string, alfa: number, fondo: string): string {
  const c = aRgb(color);
  const f = aRgb(fondo);
  return aHex([0, 1, 2].map((i) => c[i] * alfa + f[i] * (1 - alfa)) as Rgb);
}

// ── OKLCH (Björn Ottosson) ─────────────────────────────────────────────────────────────────────────

function aOklch(hex: string): [number, number, number] {
  const [r, g, b] = aRgb(hex).map(aLineal) as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = (Math.atan2(bb, a) * 180) / Math.PI;
  return [L, Math.hypot(a, bb), (h + 360) % 360];
}

/** sRGB lineal (sin recortar) de un OKLCH. */
function deOklchLineal(L: number, C: number, h: number): Rgb {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Hex de un OKLCH. Si queda fuera de sRGB se baja el croma hasta que entre (recorte de gamut). */
function oklchAHex(L: number, C: number, h: number): string {
  const entra = (c: number) => deOklchLineal(L, c, h).every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  let c = C;
  if (!entra(c)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (entra(mid)) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  return aHex(deOklchLineal(L, c, h).map((v) => deLineal(Math.max(0, Math.min(1, v)))) as Rgb);
}

/**
 * Mueve solo la luminosidad (mismo tono y croma) hacia `direccion` (1 = más claro, -1 = más oscuro) hasta
 * que `cumple(hex)` sea verdadero, lo más cerca posible del color original. Si ya cumple, lo devuelve igual.
 */
function moverLuminosidad(hex: string, direccion: 1 | -1, cumple: (hex: string) => boolean): string {
  const original = hex.toLowerCase();
  if (cumple(original)) return original;
  const [L, C, h] = aOklch(original);
  let lo = L;
  let hi = direccion > 0 ? 1 : 0;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (cumple(oklchAHex(mid, C, h))) hi = mid;
    else lo = mid;
  }
  return oklchAHex(hi, C, h);
}

/**
 * Variante del color que llega a `minimo`:1 contra `fondo`, moviendo la luminosidad (hacia el lado que se aleja del
 * fondo). La usa el Excel, donde el título va sobre un fondo fijo.
 */
export function acentoSobre(hex: string, fondo: string, minimo: number): string {
  const direccion = luminancia(aRgb(fondo)) < 0.18 ? 1 : -1;
  return moverLuminosidad(hex, direccion, (c) => contraste(c, fondo) >= minimo);
}

export type TemaAcento = {
  /** Relleno de botones y fichas. Es el color elegido, salvo que se confundiría con el fondo. */
  y: string;
  /** Texto sobre el relleno (4,5:1). */
  yOn: string;
  /** El acento como texto (4,5:1 contra las superficies). */
  yTx: string;
  /** El acento como indicador no textual: foco, selección, gráficos (3:1). */
  yLinea: string;
  /** Fondo suave del acento. */
  ySoft: string;
};

export type AcentoDerivado = {
  oscuro: TemaAcento & { foco: string };
  claro: TemaAcento;
  /** Advertencias para mostrar al dueño. No bloquean el guardado. */
  avisos: string[];
};

function derivarTema(hex: string, tema: 'oscuro' | 'claro'): { tema: TemaAcento; relleno: boolean; movioTexto: boolean } {
  const { bg, s1, s2 } = SUPERFICIES[tema];
  const direccion = tema === 'oscuro' ? 1 : -1;
  const rgb = aRgb(hex);
  const ySoft = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${ALFA_SOFT[tema]})`;

  // Relleno: se deja el color elegido salvo que casi no se distinga del fondo (menos de 1,25:1).
  const sinFondo = contraste(hex, bg) < 1.25 || contraste(hex, s1) < 1.25;
  const y = sinFondo ? moverLuminosidad(hex, direccion, (c) => contraste(c, bg) >= 3 && contraste(c, s1) >= 3) : hex.toLowerCase();

  const yOn = TEXTOS_SOBRE_RELLENO.find((t) => contraste(y, t) >= 4.5) ?? '#000000';

  const soft = [bg, s1, s2].map((f) => componer(hex, ALFA_SOFT[tema], f));
  const yTx = moverLuminosidad(hex, direccion, (c) => [bg, s1, s2, ...soft].every((f) => contraste(c, f) >= 4.5));
  const yLinea = moverLuminosidad(hex, direccion, (c) => contraste(c, bg) >= 3 && contraste(c, s1) >= 3);

  const L0 = aOklch(hex)[0];
  const movioTexto = Math.abs(aOklch(yTx)[0] - L0) > 0.15 || Math.abs(aOklch(yLinea)[0] - L0) > 0.15;
  return { tema: { y, yOn, yTx, yLinea, ySoft }, relleno: sinFondo, movioTexto };
}

/** Deriva los tonos de cada tema a partir del acento elegido. Un hex inválido da null. */
export function derivarAcento(hex: string): AcentoDerivado | null {
  if (!esHexValido(hex)) return null;
  const o = derivarTema(hex, 'oscuro');
  const c = derivarTema(hex, 'claro');
  const avisos: string[] = [];

  const [, C, h] = aOklch(hex);
  if (C > 0.04) {
    for (const e of ESTADOS) {
      const he = aOklch(e.hex)[2];
      const d = Math.abs(((h - he + 540) % 360) - 180);
      if (d <= e.margen) {
        avisos.push(`El color se parece al ${e.nombre} que usa la app para avisos de estado: puede confundirse.`);
      }
    }
  }
  if (o.relleno) avisos.push('En tema oscuro el botón se aclara para que se distinga del fondo.');
  if (c.relleno) avisos.push('En tema claro el botón se oscurece para que se distinga del fondo.');
  if (o.movioTexto) avisos.push('En tema oscuro el color se va a ver más claro en los textos y los detalles.');
  if (c.movioTexto) avisos.push('En tema claro el color se va a ver más oscuro en los textos y los detalles.');

  return { oscuro: { ...o.tema, foco: o.tema.yLinea }, claro: c.tema, avisos };
}

/** CSS que pisa los tokens del acento. Se inyecta solo cuando hay un acento elegido. */
export function cssAcento(d: AcentoDerivado): string {
  const o = d.oscuro;
  const c = d.claro;
  return (
    `:root{--y:${o.y};--yOn:${o.yOn};--yTx:${o.yTx};--yLinea:${o.yLinea};--ySoft:${o.ySoft};--foco:${o.foco}}` +
    `html[data-mode='light']{--y:${c.y};--yOn:${c.yOn};--yTx:${c.yTx};--yLinea:${c.yLinea};--ySoft:${c.ySoft}}`
  );
}
