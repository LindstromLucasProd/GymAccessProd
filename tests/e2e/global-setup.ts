import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { configLocal, crearAdminPrueba, crearIngreso1905, fijarZona, normalizarOrigen, ZONA_ARGENTINA } from './fixtures/local';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// La app se compila con VITE_SUPABASE_URL de .env.local (y del entorno, que gana). Si apunta a otra base,
// los E2E la tocarían por la UI: se corta acá, antes de crear nada.
// Se lee igual que Vite en `vite build` (modo production, mismo directorio, mismo prefijo).
function verificarAppApuntaALocal(): void {
  const urlApp = loadEnv('production', RAIZ, 'VITE_').VITE_SUPABASE_URL ?? '';
  if (!urlApp) {
    throw new Error('La app no tiene VITE_SUPABASE_URL (ni en .env.local ni en el entorno). Los E2E no corren: revisá .env.local.');
  }
  let origenApp: string;
  try {
    origenApp = normalizarOrigen(urlApp);
  } catch {
    throw new Error(`VITE_SUPABASE_URL no es una URL válida: "${urlApp}". Los E2E no corren.`);
  }
  const origenLocal = normalizarOrigen(configLocal().url);
  if (origenApp !== origenLocal) {
    throw new Error(
      `La app apunta a ${origenApp} (VITE_SUPABASE_URL) y los E2E solo corren contra Supabase local (${origenLocal}). ` +
        'Se cancela antes de tocar la base. Corregí VITE_SUPABASE_URL en .env.local.',
    );
  }
}

// Antes de todos los E2E: administrador de prueba, ingreso de las 19:05 de hoy y zona en Argentina.
// Todo es idempotente: se puede correr muchas veces seguidas.
export default async function globalSetup() {
  verificarAppApuntaALocal();
  await crearAdminPrueba();
  await crearIngreso1905();
  await fijarZona(ZONA_ARGENTINA);
}
