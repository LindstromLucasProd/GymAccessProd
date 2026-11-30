// Zonas horarias que puede elegir un gimnasio. Tiene que coincidir con el check de la base.
export const ZONA_DEFAULT = 'America/Argentina/Buenos_Aires';

export const ZONAS = [
  { id: 'America/Argentina/Buenos_Aires', pais: 'Argentina' },
  { id: 'America/Montevideo', pais: 'Uruguay' },
  { id: 'America/Santiago', pais: 'Chile' },
  { id: 'America/Asuncion', pais: 'Paraguay' },
  { id: 'America/La_Paz', pais: 'Bolivia' },
  { id: 'America/Sao_Paulo', pais: 'Brasil' },
  { id: 'America/Lima', pais: 'Perú' },
  { id: 'America/Bogota', pais: 'Colombia' },
  { id: 'America/Mexico_City', pais: 'México' },
  { id: 'Europe/Madrid', pais: 'España' },
] as const;

export type ZonaId = (typeof ZONAS)[number]['id'];

/** true si `z` es una de las zonas de ZONAS. */
export function esZonaValida(z: unknown): z is ZonaId {
  return ZONAS.some((x) => x.id === z);
}
