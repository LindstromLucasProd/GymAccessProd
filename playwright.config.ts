import { defineConfig, devices } from '@playwright/test';

// E2E contra el build de producción servido en local (vite preview) y Supabase local.
// Antes: `supabase start` y .env.local con la URL y la anon key locales (ver docs/calidad.md).
const PORT = 4173;
export default defineConfig({
  testDir: 'tests/e2e',
  // Crea el administrador de prueba, el ingreso de las 19:05 y deja la zona en Argentina (solo Supabase local).
  globalSetup: './tests/e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' },
  // Los tests de zona horaria cambian la zona de la base (es una sola para todos): corren después de todo lo demás,
  // uno por uno (escritorio y luego celular), así ningún otro test ve la zona en España.
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] }, testIgnore: /zona-horaria/ },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testIgnore: /zona-horaria/ },
    {
      name: 'zona-escritorio',
      testMatch: /zona-horaria/,
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['escritorio', 'celular'],
    },
    
    {
      name: 'zona-celular',
      testMatch: /zona-horaria/,
      use: { ...devices['Pixel 7'] },
      dependencies: ['zona-escritorio'],
    },
  ],
  webServer: {
    // --host 127.0.0.1: sin esto vite escucha solo en localhost (IPv6) y la URL de arriba no responde.
    command: `pnpm build && pnpm preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    // Siempre false: un vite preview ya levantado en :4173 podría estar compilado con otra VITE_SUPABASE_URL.
    // Playwright 1.49 no permite reuseExistingServer por proyecto, así que vale para todos.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
