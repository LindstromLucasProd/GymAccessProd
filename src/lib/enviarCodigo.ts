import type { PaisWa } from './caja';
import { linkWhatsApp, textoWhatsAppCodigo } from './credenciales';

export type ResultadoEnvio = 'enviado' | 'sin_telefono';

/**
 * Envío del código de activación por WhatsApp: abre el chat del alumno con el mensaje ya escrito, solo falta enviarlo. El código
 * viaja en la dirección de wa.me, así que queda en el historial del navegador de esa PC (sirve una sola vez y vence). Hay que
 * llamarla desde un clic.
 */
export function enviarCodigoPorWhatsApp(p: {
  telefono: string | undefined;
  pais: PaisWa;
  nombre: string;
  codigo: string;
  gimnasio: string;
  url: string;
}): ResultadoEnvio {
  const link = linkWhatsApp(
    p.telefono,
    p.pais,
    textoWhatsAppCodigo({ nombre: p.nombre, codigo: p.codigo, gimnasio: p.gimnasio, url: p.url }),
  );
  if (!link) return 'sin_telefono';
  window.open(link, '_blank', 'noopener');
  return 'enviado';
}
