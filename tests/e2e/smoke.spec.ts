import { expect, test } from '@playwright/test';

// Smoke: las pantallas de entrada cargan y hablan con Supabase local.
test('el alumno elige entre iniciar sesión y registrarse, y llega al DNI', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Registrarse' })).toBeVisible();
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  // Con mouse se escribe el DNI en un campo; en pantallas táctiles la app muestra su teclado numérico.
  if (isMobile) await expect(page.getByRole('button', { name: 'Seguir' })).toBeVisible();
  else await expect(page.getByLabel('Tu DNI')).toBeVisible();
});

test('el personal ve el formulario de ingreso', async ({ page }) => {
  await page.goto('/acceso');
  await expect(page.getByRole('heading', { name: 'Ingreso del personal' })).toBeVisible();
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();
});

test('una contraseña incorrecta muestra un error y no entra', async ({ page }) => {
  await page.goto('/acceso');
  await page.locator('input[type="email"]').fill('nadie@example.com');
  await page.locator('input[type="password"]').fill('una-clave-que-no-existe');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/acceso$/);
});

test('/admin sin sesión no muestra el panel', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).not.toHaveURL(/\/admin\/(cobros|alumnos)/);
  await expect(page.getByRole('heading', { name: 'Ingreso del personal' })).toBeVisible();
});
