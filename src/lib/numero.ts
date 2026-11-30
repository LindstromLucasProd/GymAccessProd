/**
 * Lee un número escrito a mano: acepta coma o punto decimal y espacios alrededor.
 * No acepta negativos, notación científica ni más de un separador decimal.
 * Devuelve null si el texto no es un número válido.
 */
export function leerNumero(texto: string): number | null {
  const limpio = texto.trim();
  if (!/^(\d+([.,]\d+)?|[.,]\d+)$/.test(limpio)) return null;
  const n = Number(limpio.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
