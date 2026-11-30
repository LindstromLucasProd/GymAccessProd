import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import {
  ADMIN_E2E,
  ZONA_ARGENTINA,
  configLocal,
  fechaIngreso1905,
  fijarZona,
  quitarCajasCerradas,
  restaurarCajas,
  type FilaCaja,
} from './fixtures/local';

// Cambia la zona de la base, que es una sola para todos los tests: por eso va en serie y en proyectos aparte
// (ver playwright.config.ts). Al terminar deja la zona en Argentina, pase lo que pase.
test.describe.configure({ mode: 'serial' });
test.use({ timezoneId: 'Asia/Tokyo' });

// Con cajas cerradas la base no deja cambiar la zona: se sacan las del seed mientras corre este archivo.
let cajasCerradas: FilaCaja[] = [];
test.beforeAll(async () => {
  cajasCerradas = await quitarCajasCerradas();
});

test.afterAll(async () => {
  await fijarZona(ZONA_ARGENTINA);
  await restaurarCajas(cajasCerradas);
  cajasCerradas = [];
});

async function entrarComoAdmin(page: Page) {
  await page.goto('/acceso');
  await page.locator('input[type="email"]').fill(ADMIN_E2E.email);
  await page.locator('input[type="password"]').fill(ADMIN_E2E.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/admin/);
}

/** La tarjeta «Zona horaria» de Configuración (una sección con título). */
const tarjetaZona = (page: Page) => page.getByRole('region', { name: 'Zona horaria', exact: true });

/** Zona que hay guardada en la base, leída con la service key (no pasa por la app ni por su caché). */
async function zonaEnBase(): Promise<string> {
  const { url, key } = configLocal();
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.from('gimnasio').select('zona_horaria').eq('id', true).single();
  if (error) throw error;
  return data.zona_horaria;
}

// Fechas y horas en una zona, con Intl (no fijadas a mano: cambian con el horario de verano).
const enZona = (zona: string, d: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zona, ...opts }).format(d);
const diaEn = (zona: string, d: Date) => enZona(zona, d, { year: 'numeric', month: '2-digit', day: '2-digit' });
const horaEn = (zona: string, d: Date) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const diasEntre = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);

test('Configuración marca Argentina como zona actual', async ({ page }) => {
  await entrarComoAdmin(page);
  await page.goto('/admin/configuracion');

  const tarjeta = tarjetaZona(page);
  await expect(tarjeta).toBeVisible();
  const grupo = tarjeta.getByRole('radiogroup', { name: 'Zona horaria del gimnasio' });
  await expect(grupo.getByRole('radio', { name: /^Argentina/ })).toHaveAttribute('aria-checked', 'true');
});

test('elegir España, guardar y ver el aviso', async ({ page }) => {
  await entrarComoAdmin(page);
  await page.goto('/admin/configuracion');

  const tarjeta = tarjetaZona(page);
  await tarjeta.getByRole('radio', { name: /^España/ }).click();
  await tarjeta.getByRole('button', { name: 'Guardar', exact: true }).click();

  await expect(page.getByText('Zona horaria guardada')).toBeVisible();
  await expect(tarjeta.getByRole('radio', { name: /^España/ })).toHaveAttribute('aria-checked', 'true');
});

test('Ingresos muestra el ingreso a la hora de Madrid', async ({ page }) => {
  const ingreso = new Date(fechaIngreso1905());
  const diaIngreso = diaEn('Europe/Madrid', ingreso);
  const hoyMadrid = diaEn('Europe/Madrid', new Date());
  // El ingreso es de "hoy en Argentina a las 19:05". En Madrid cae en el mismo día o en el siguiente (si es verano y
  // ya pasaron las 19 en Argentina). Un día futuro no se puede abrir desde la pantalla: en ese caso no hay nada que mirar.
  test.skip(
    diaIngreso > hoyMadrid,
    `En Madrid el ingreso cae el ${diaIngreso}, después de hoy (${hoyMadrid}); la pantalla no deja abrir días futuros.`,
  );

  await entrarComoAdmin(page);
  await page.goto('/admin/ingresos');

  // Si en Madrid el ingreso es de un día anterior a hoy, se retrocede hasta ese día.
  for (let n = diasEntre(hoyMadrid, diaIngreso); n > 0; n--) {
    await page.getByRole('button', { name: 'Día anterior' }).click();
  }

  const hora = horaEn('Europe/Madrid', ingreso);
  expect(hora).toMatch(/^\d{2}:\d{2}$/);
  const fila = page
    .getByRole('listitem')
    .filter({ hasText: /DNI 99\.000\.001/ })
    .filter({ hasText: hora });
  await expect(fila.first()).toBeVisible();
});

test('la tarjeta de Zona horaria no hace scroll horizontal en 375 px', async ({ page }) => {
  await entrarComoAdmin(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/admin/configuracion');

  await expect(tarjetaZona(page)).toBeVisible();
  const sinScrollHorizontal = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(sinScrollHorizontal, 'la página tiene scroll horizontal en 375 px').toBe(true);
});

// Arreglos de UX de la tarjeta: teclado, nombres, botón, error al guardar y precios sin guardar.
// Cada test arranca con Argentina en la base (los de arriba la cambian).
test.describe('Zona horaria: teclado, nombres, botón, errores y precios', () => {
  test.beforeEach(async () => {
    await fijarZona(ZONA_ARGENTINA);
  });

  test('teclado: Tab entra al grupo en la opción marcada y las flechas, Home y End la mueven', async ({ page, isMobile }) => {
    test.skip(isMobile, 'La navegación con teclado se prueba solo en escritorio.');
    await entrarComoAdmin(page);
    await page.goto('/admin/configuracion');

    const grupo = tarjetaZona(page).getByRole('radiogroup', { name: 'Zona horaria del gimnasio' });
    const radio = (pais: string) => grupo.getByRole('radio', { name: pais, exact: true });

    // Foco en un elemento anterior al grupo: el último precio. El botón de Precios está deshabilitado (sin cambios) y se saltea.
    const ultimoPrecio = page.getByRole('textbox', { name: 'Precio del plan Día suelto' });
    await expect(ultimoPrecio).toBeVisible();
    await ultimoPrecio.click();
    await expect(ultimoPrecio).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(radio('Argentina')).toBeFocused();

    await page.keyboard.press('ArrowRight');
    await expect(radio('Uruguay')).toBeFocused();
    await expect(radio('Uruguay')).toHaveAttribute('aria-checked', 'true');

    await page.keyboard.press('End');
    await expect(radio('España')).toBeFocused();
    await expect(radio('España')).toHaveAttribute('aria-checked', 'true');

    await page.keyboard.press('Home');
    await expect(radio('Argentina')).toBeFocused();
    await expect(radio('Argentina')).toHaveAttribute('aria-checked', 'true');

    // El siguiente Tab sale del grupo: el foco ya no es un radio.
    await page.keyboard.press('Tab');
    await expect(radio('Argentina')).not.toBeFocused();
    expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).not.toBe('radio');

    // Nada se guardó.
    expect(await zonaEnBase()).toBe(ZONA_ARGENTINA);
  });

  test('cada opción se llama solo por su país', async ({ page }) => {
    await entrarComoAdmin(page);
    await page.goto('/admin/configuracion');

    const grupo = tarjetaZona(page).getByRole('radiogroup', { name: 'Zona horaria del gimnasio' });
    await expect(grupo.getByRole('radio', { name: 'Argentina', exact: true })).toBeVisible();
  });

  test('el botón dice «Sin cambios» y se habilita al elegir otra zona', async ({ page }) => {
    await entrarComoAdmin(page);
    await page.goto('/admin/configuracion');

    const tarjeta = tarjetaZona(page);
    await expect(tarjeta.getByRole('button', { name: 'Sin cambios', exact: true })).toBeDisabled();

    await tarjeta.getByRole('radio', { name: 'Uruguay', exact: true }).click();
    await expect(tarjeta.getByRole('button', { name: 'Guardar', exact: true })).toBeEnabled();
  });

  test('si guardar falla, queda la zona elegida y Guardar sigue habilitado', async ({ page }) => {
    await entrarComoAdmin(page);
    await page.goto('/admin/configuracion');

    const tarjeta = tarjetaZona(page);
    const chile = tarjeta.getByRole('radio', { name: 'Chile', exact: true });
    const guardar = tarjeta.getByRole('button', { name: 'Guardar', exact: true });

    await page.route('**/rest/v1/rpc/fijar_zona_gimnasio**', (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'x' }) }),
    );
    try {
      await chile.click();
      await guardar.click();

      await expect(page.getByRole('alert').filter({ hasText: 'No se pudo guardar' })).toBeVisible();
      await expect(chile).toHaveAttribute('aria-checked', 'true');
      await expect(guardar).toBeEnabled();
    } finally {
      await page.unroute('**/rest/v1/rpc/fijar_zona_gimnasio**');
    }

    expect(await zonaEnBase()).toBe(ZONA_ARGENTINA);
  });

  test('con precios sin guardar, guardar la zona pide confirmación y acepta o cancela', async ({ page }) => {
    const aviso = 'Tenés precios sin guardar. Si seguís, se descartan.';
    await entrarComoAdmin(page);
    await page.goto('/admin/configuracion');

    const tarjeta = tarjetaZona(page);
    await page.getByRole('textbox', { name: 'Precio del plan Mensual pase libre' }).fill('987654');
    await tarjeta.getByRole('radio', { name: 'Uruguay', exact: true }).click();
    const guardar = tarjeta.getByRole('button', { name: 'Guardar', exact: true });

    // Cancelar: no se guarda nada.
    const mensajeCancelado = new Promise<string>((resolver) =>
      page.once('dialog', (d) => {
        resolver(d.message());
        void d.dismiss();
      }),
    );
    await guardar.click();
    expect(await mensajeCancelado).toBe(aviso);
    await expect(guardar).toBeEnabled();
    expect(await zonaEnBase()).toBe(ZONA_ARGENTINA);

    // Aceptar: se guarda la zona.
    const mensajeAceptado = new Promise<string>((resolver) =>
      page.once('dialog', (d) => {
        resolver(d.message());
        void d.accept();
      }),
    );
    await guardar.click();
    expect(await mensajeAceptado).toBe(aviso);
    await expect(page.getByText('Zona horaria guardada')).toBeVisible();

    await fijarZona(ZONA_ARGENTINA);
  });
});
