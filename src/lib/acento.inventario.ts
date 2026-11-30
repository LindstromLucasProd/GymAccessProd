/**
 * Inventario de los usos del acento (`var(--y)` y el amarillo literal) que quedan en `src/` y por qué.
 *
 * El acento lo elige el dueño, así que `--y` solo puede quedar donde es un RELLENO con texto o glifo encima (el texto
 * va en `--yOn`) o un adorno. El acento como texto va en `--yTx` (o `--yTxInk` sobre Tinta) y como indicador o dato de
 * gráfico en `--yLinea` (3:1): cualquier otro uso de `var(--y)` hace fallar acento.inventario.test.ts.
 * Se compara por archivo y fragmento de la línea (no por número), para que no se rompa al mover código.
 */
export type Destino = 'relleno' | 'decorativo' | 'token';

export type UsoAcento = { archivo: string; fragmento: string; destino: Destino; cantidad: number };

/** Usos de `var(--y)` permitidos. Rutas relativas a `src/`. */
export const USOS_VAR_Y: UsoAcento[] = [
  { archivo: 'effects.css', fragmento: 'box-shadow: 0 4px 12px -8px var(--y);', destino: 'decorativo', cantidad: 1 },
  { archivo: 'styles.css', fragmento: '--yLinea: var(--y);', destino: 'token', cantidad: 1 },
  { archivo: 'styles.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 1 },
  { archivo: 'components/keypad.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 2 },
  { archivo: 'pages/door.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 2 },
  { archivo: 'pages/instalar.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 1 },
  { archivo: 'pages/admin/admin.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 6 },
  { archivo: 'pages/admin/alumnos.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 1 },
  { archivo: 'pages/admin/asistenteRutina.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 5 },
  { archivo: 'pages/admin/estadisticasIngresos.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 2 },
  { archivo: 'pages/admin/inicio.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 2 },
  { archivo: 'pages/admin/planSemanal.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 8 },
  { archivo: 'pages/admin/marca.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 2 },
  { archivo: 'pages/admin/rutinaPlan.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 11 },
  { archivo: 'pages/admin/caja/caja.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 1 },
  { archivo: 'pages/admin/widgets/widgets.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 13 },
  { archivo: 'pages/admin/widgets/inicioWidgets.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 1 },
  { archivo: 'pages/student/entrenar/entrenar.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 1 },
  { archivo: 'pages/student/propias.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 6 },
  { archivo: 'pages/student/student.css', fragmento: 'background: var(--y);', destino: 'relleno', cantidad: 7 },
];

/** Usos permitidos del amarillo literal `#ffc700` (en cualquier mayúscula) fuera de la derivación. */
export const USOS_AMARILLO: { archivo: string; fragmento: string; cantidad: number }[] = [
  {
    archivo: 'styles.css',
    fragmento: '/* GymAccess — tokens. Oscuro (negro + amarillo #FFC700) por defecto, claro como alternativa.',
    cantidad: 1,
  },
  { archivo: 'styles.css', fragmento: '--y: #ffc700;', cantidad: 1 },
  { archivo: 'styles.css', fragmento: '--yTx: #ffc700;', cantidad: 1 },
  { archivo: 'styles.css', fragmento: '--yTxInk: #ffc700;', cantidad: 1 },
  { archivo: 'lib/informeCobros.ts', fragmento: "const AMARILLO = 'FFFFC700'; // acento por defecto", cantidad: 1 },
];
