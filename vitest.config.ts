import { defineConfig } from 'vitest/config';

// Tests unitarios (lógica pura de src/ y api/). Los e2e van con Playwright y los de SQL con pgTAP.
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'api/**/*.test.ts'],
    environment: 'node',
    // Zona horaria del gimnasio: los tests de fechas tienen que dar igual en cualquier máquina o CI.
    env: { TZ: 'America/Argentina/Buenos_Aires' },
  },
});
