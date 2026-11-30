import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { ADMIN_E2E, configLocal } from './fixtures/local';

// Alumno de prueba con plan trimestral (supabase/datos-prueba.sql). El test no modifica la base: corre en paralelo
// en escritorio y celular. Si el seed cambia el plan de este alumno, el test falla con un mensaje claro.
const DNI_TRIMESTRAL = '99000003';

test.beforeAll(async () => {
  const { url, key } = configLocal();
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.from('alumnos').select('plan').eq('dni', DNI_TRIMESTRAL).single();
  if (error) throw error;
  expect(data.plan, `el alumno ${DNI_TRIMESTRAL} del seed tiene que tener plan trimestral`).toBe('trimestral');
});

async function entrarComoAdmin(page: Page) {
  await page.goto('/acceso');
  await page.locator('input[type="email"]').fill(ADMIN_E2E.email);
  await page.locator('input[type="password"]').fill(ADMIN_E2E.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/admin/);
}

test('el modal de cobro enfoca la opción marcada del plan, no la primera', async ({ page }) => {
  await entrarComoAdmin(page);
  await page.goto(`/admin/alumnos/${DNI_TRIMESTRAL}`);

  await page.getByRole('button', { name: 'Registrar cobro' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toBeVisible();

  // Trimestral es la opción marcada (parada de Tab). Mensual está antes en el DOM pero no es la marcada.
  const trimestral = dialogo.getByRole('radio', { name: /^Trimestral/ });
  await expect(trimestral).toHaveAttribute('aria-checked', 'true');
  await expect(trimestral).toBeFocused();
});
