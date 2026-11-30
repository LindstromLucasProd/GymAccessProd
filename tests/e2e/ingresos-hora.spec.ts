import { expect, test, type Page } from '@playwright/test';
import { ADMIN_E2E } from './fixtures/local';

// El navegador está en Tokio: la app tiene que mostrar las horas de la zona del gimnasio (Argentina), no las de la PC.
test.use({ timezoneId: 'Asia/Tokyo' });

async function entrarComoAdmin(page: Page) {
  await page.goto('/acceso');
  await page.locator('input[type="email"]').fill(ADMIN_E2E.email);
  await page.locator('input[type="password"]').fill(ADMIN_E2E.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/admin/);
}

/** Fila de la lista de ingresos del DNI de prueba (99000001 se muestra como 99.000.001). */
const filaDelIngreso = (page: Page) => page.getByRole('listitem').filter({ hasText: /DNI 99\.000\.001/ });

test.describe('Ingresos muestra la hora del gimnasio', () => {
  test('el ingreso de las 19:05 se ve a las 19:05 aunque el navegador esté en Tokio', async ({ page }) => {
    await entrarComoAdmin(page);
    await page.goto('/admin/ingresos');

    const fila = filaDelIngreso(page).filter({ hasText: '19:05' });
    await expect(fila.first()).toBeVisible();
  });

  test('la barra de las 19 cuenta el ingreso', async ({ page, isMobile }) => {
    // En celular no hay hover: el tooltip del gráfico solo aparece con el mouse encima. Este chequeo se hace solo en escritorio.
    test.skip(isMobile, 'El tooltip del gráfico se abre con el mouse encima; en celular no hay hover.');

    await entrarComoAdmin(page);
    await page.goto('/admin/ingresos');

    const tarjeta = page.locator('section', { has: page.getByRole('heading', { name: 'Por hora', exact: true }) });
    await expect(tarjeta).toBeVisible();

    // La etiqueta "19h" del eje queda en la columna de la barra de las 19. Se pasa el mouse un poco arriba,
    // dentro del área de barras, y el tooltip muestra "19:00 a 20:00" con la cantidad.
    const etiqueta = tarjeta.getByText('19h', { exact: true });
    await expect(etiqueta).toBeVisible();
    const caja = await etiqueta.boundingBox();
    if (!caja) throw new Error('La etiqueta 19h no tiene posición en pantalla');
    await page.mouse.move(caja.x + caja.width / 2, caja.y - 40);

    const tooltip = tarjeta.getByRole('status');
    await expect(tooltip).toContainText('19:00 a 20:00');
    const texto = (await tooltip.textContent()) ?? '';
    const cantidad = Number(/Ingresos\s*(\d+)/.exec(texto)?.[1] ?? 0);
    expect(cantidad, `la barra de las 19 tiene que contar al menos 1 (tooltip: "${texto}")`).toBeGreaterThanOrEqual(1);
  });
});
