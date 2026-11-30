import { expect, test, type Page } from '@playwright/test';
import { crearAlumnoEntrenando, entrenamientosDe, PIN_ENTRENA } from './fixtures/local';

// Entrenar de punta a punta: login del alumno, empezar la rutina asignada y usar la pantalla de entrenar.
// Cada test crea su propio alumno (DNI distinto por test y por proyecto) porque corren en paralelo.
// El storage es nuevo en cada test (contexto nuevo), así que no queda ningún entrenamiento en curso de otro.

const BANCA = 'Press de banca con barra';
const INCLINADO = /Press inclinado con mancuernas/;

/** DNI de cada caso: 99000082… para escritorio y 99000092… para celular. Nunca el del seed (99000001…40). */
function dniDe(caso: number, isMobile: boolean): string {
  return String(99000081 + caso + (isMobile ? 10 : 0));
}

/** Teclado numérico grande (celular): toca cada dígito. */
async function tecleo(page: Page, numero: string) {
  for (const d of numero) await page.getByRole('button', { name: d, exact: true }).click();
}

/** Login del alumno con DNI + PIN, por la pantalla de ingreso (teclado en celular, caja en PC). */
async function entrarComoAlumno(page: Page, dni: string, isMobile: boolean) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  if (isMobile) {
    await tecleo(page, dni);
    await page.getByRole('button', { name: 'Seguir', exact: true }).click();
    await tecleo(page, PIN_ENTRENA);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  } else {
    await page.getByLabel('Tu DNI').fill(dni);
    await page.getByRole('button', { name: 'Seguir', exact: true }).click();
    await page.getByLabel('Tu PIN').fill(PIN_ENTRENA);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  }
  await expect(page.getByRole('button', { name: /Empezar/ })).toBeVisible();
}

/** Crea el alumno, entra y empieza la rutina asignada: queda en /entrenar con la banca como primer ejercicio. */
async function empezarRutina(page: Page, dni: string, isMobile: boolean) {
  crearAlumnoEntrenando(dni);
  await entrarComoAlumno(page, dni, isMobile);
  await page.getByRole('button', { name: /Empezar/ }).click();
  await expect(page).toHaveURL(/\/entrenar$/);
  await expect(page.getByRole('heading', { name: BANCA })).toBeVisible();
}

/** Abre la lista «Ejercicios» (barra de arriba) y lleva al ejercicio que tenga ese nombre. */
async function irAEjercicio(page: Page, nombre: RegExp) {
  await page.getByRole('button', { name: /^Ejercicios: / }).click();
  await page.getByRole('button', { name: nombre }).click();
}

/** Segundos de un texto de reloj «m:ss». */
function segundos(texto: string | null): number {
  const [m, s] = (texto ?? '').trim().split(':').map(Number);
  return m * 60 + s;
}

test.describe('entrenar de punta a punta', () => {
  test('1. completar la serie 1 abre el descanso a pantalla completa; +15 suma; Saltar vuelve a la serie 2', async ({ page, isMobile }) => {
    await empezarRutina(page, dniDe(1, isMobile), isMobile);
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();

    const descanso = page.getByRole('dialog', { name: 'Descanso' });
    await expect(descanso).toBeVisible();
    // El descanso a pantalla completa toma el foco y deja lo de atrás inactivo.
    await expect(descanso.getByRole('button', { name: /^Achicar/ })).toBeFocused();
    await expect(page.locator('[inert] button', { hasText: 'Descansando' })).toHaveCount(1);

    const cuenta = descanso.getByRole('timer');
    const antes = segundos(await cuenta.textContent());
    await page.getByRole('button', { name: 'Sumar 15 segundos' }).click();
    // Se descuenta el tiempo real que pasó entre las dos lecturas: alcanza con que suba casi 15 s.
    await expect.poll(async () => segundos(await cuenta.textContent())).toBeGreaterThanOrEqual(antes + 13);

    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await expect(descanso).toBeHidden();
    await expect(page.getByRole('button', { name: 'Serie 2 de 2 lista', exact: true })).toBeVisible();
  });

  test('2. achicar el descanso deja una barra arriba y la pantalla sigue usable', async ({ page, isMobile }) => {
    await empezarRutina(page, dniDe(2, isMobile), isMobile);
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Descanso' })).toBeVisible();

    await page.getByRole('button', { name: 'Achicar el descanso y seguir usando la app' }).click();
    await expect(page.getByRole('group', { name: 'Descanso' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Descanso' })).toHaveCount(0);
    // Achicado, el botón principal vuelve a estar disponible pero bloqueado mientras corre el descanso.
    await expect(page.getByRole('button', { name: /^Descansando/ })).toBeDisabled();

    // Se puede seguir usando la app: abrir la lista de ejercicios funciona con la barra puesta.
    await page.getByRole('button', { name: /^Ejercicios: / }).click();
    await expect(page.getByRole('dialog', { name: 'Ejercicios' })).toBeVisible();
    await expect(page.getByText('¿Máquina ocupada?')).toBeVisible();
  });

  test('3. superserie: desde la lista va al A1; A1 pasa a A2 sin descanso; A2 cierra la vuelta y abre el descanso', async ({
    page,
    isMobile,
  }) => {
    await empezarRutina(page, dniDe(3, isMobile), isMobile);
    await irAEjercicio(page, INCLINADO);
    await expect(page.getByRole('heading', { name: 'Superserie A' })).toBeVisible();
    await expect(page.getByText('Ahora: A1 · Press inclinado con mancuernas')).toBeVisible();

    // A1 → A2: sin descanso (el aviso de abajo lo dice antes de tocar).
    await expect(page.getByText('Sin descanso · sigue A2 Remo con barra')).toBeVisible();
    await page.getByRole('button', { name: 'Lista · sigue A2' }).click();
    await expect(page.getByRole('dialog', { name: 'Descanso' })).toHaveCount(0);
    await expect(page.getByText('Descansando')).toHaveCount(0);
    await expect(page.getByText('Ahora: A2 · Remo con barra')).toBeVisible();

    // A2 cierra la vuelta: ahora sí hay descanso.
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Descanso' })).toBeVisible();
  });

  test('4. orden libre: la superserie antes que la banca; al terminar sus dos vueltas vuelve a la banca', async ({ page, isMobile }) => {
    await empezarRutina(page, dniDe(4, isMobile), isMobile);
    await irAEjercicio(page, INCLINADO);

    // Vuelta 1: A1 serie 1, A2 serie 1 (cierra la vuelta: descanso).
    await page.getByRole('button', { name: 'Lista · sigue A2' }).click();
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Descanso' })).toBeVisible();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();

    // Vuelta 2: A1 serie 2, A2 serie 2. Al cerrar el bloque la app vuelve a la banca, con descanso.
    await page.getByRole('button', { name: 'Lista · sigue A2' }).click();
    await page.getByRole('button', { name: 'Serie 2 de 2 lista', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Descanso' })).toBeVisible();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();

    await expect(page.getByRole('heading', { name: BANCA })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true })).toBeVisible();
  });

  test('5. deshacer saca la última serie; corregir una serie hecha cambia sus kilos', async ({ page, isMobile }) => {
    await empezarRutina(page, dniDe(5, isMobile), isMobile);
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Serie 2 de 2 lista', exact: true })).toBeVisible();

    // Deshacer: vuelve a la serie anterior y ya no figura como hecha.
    await page.getByRole('button', { name: 'Deshacer', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Serie 1: / })).toHaveCount(0);

    // Hacer la serie 1 de nuevo (40 kg) y corregirla a 45.
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await page.getByRole('button', { name: /^Serie 1: 5 por 40 kg/ }).click();

    const hoja = page.getByRole('dialog', { name: 'Corregir la serie 1' });
    await expect(hoja).toBeVisible();
    await hoja.getByRole('button', { name: /^Kilos: 40/ }).click();
    await page.getByRole('textbox', { name: 'Kilos' }).fill('45');
    await page.getByRole('textbox', { name: 'Kilos' }).press('Enter');
    await page.getByRole('button', { name: 'Guardar la corrección', exact: true }).click();

    await expect(hoja).toBeHidden();
    await expect(page.getByRole('button', { name: /^Serie 1: 5 por 45 kg/ })).toBeVisible();
  });

  test('6. tocar los kilos y escribir «42,5» muestra 42,5', async ({ page, isMobile }) => {
    await empezarRutina(page, dniDe(6, isMobile), isMobile);
    await page.getByRole('button', { name: /^Kilos: 40/ }).click();
    const campo = page.getByRole('textbox', { name: 'Kilos' });
    await campo.fill('42,5');
    await campo.press('Enter');
    await expect(page.getByRole('button', { name: /^Kilos: 42,5/ })).toBeVisible();
  });

  test('7. menú: «Barra arriba» hace que el próximo descanso aparezca como barra', async ({ page, isMobile }) => {
    await empezarRutina(page, dniDe(7, isMobile), isMobile);
    await page.getByRole('button', { name: 'Más opciones' }).click();
    const modo = page.getByRole('group', { name: 'Cómo ver el descanso' }).getByRole('button', { name: 'Barra arriba' });
    await modo.click();
    await expect(modo).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Entrenamiento' })).toBeHidden();

    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Descanso' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Descanso' })).toHaveCount(0);
  });

  test('8. ajustes: apagar «Pantalla siempre encendida» se guarda y sigue apagado al recargar', async ({ page, isMobile }) => {
    const dni = dniDe(8, isMobile);
    crearAlumnoEntrenando(dni);
    await entrarComoAlumno(page, dni, isMobile);

    await page.goto('/ajustes');
    const pantalla = page.getByRole('switch', { name: 'Pantalla siempre encendida mientras entrenás' });
    await expect(pantalla).toHaveAttribute('aria-checked', 'true');
    await pantalla.click();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sin cambios', exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('switch', { name: 'Pantalla siempre encendida mientras entrenás' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  test('9. terminar todas las series muestra el fin y guarda el entrenamiento en la base', async ({ page, isMobile }) => {
    const dni = dniDe(9, isMobile);
    await empezarRutina(page, dni, isMobile);

    // Banca (2 series, con descanso entre ellas), después la superserie (2 vueltas, descanso al cerrar cada una).
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await page.getByRole('button', { name: 'Serie 2 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await page.getByRole('button', { name: 'Lista · sigue A2' }).click();
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await page.getByRole('button', { name: 'Lista · sigue A2' }).click();
    await page.getByRole('button', { name: 'Terminar rutina', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Rutina guardada' })).toBeVisible();
    // 2 series de banca + 4 de la superserie = 6 series. Volumen: 2×5×40 + 2×10×20 + 2×10×40 = 1600 kg.
    await expect.poll(() => entrenamientosDe(dni).then((filas) => filas.length)).toBe(1);
    const [fila] = await entrenamientosDe(dni);
    expect(fila.series).toBe(6);
    expect(Number(fila.volumen)).toBe(1600);
  });

  test('10. «Barra arriba» con un descanso corriendo: elegir «Pantalla completa» en el menú lo deja usable y al cerrarlo el descanso toma el foco', async ({
    page,
    isMobile,
  }) => {
    await empezarRutina(page, dniDe(10, isMobile), isMobile);
    await page.getByRole('button', { name: 'Más opciones' }).click();
    const modos = page.getByRole('group', { name: 'Cómo ver el descanso' });
    await modos.getByRole('button', { name: 'Barra arriba' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Entrenamiento' })).toBeHidden();

    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Descanso' })).toBeVisible();

    await page.getByRole('button', { name: 'Más opciones' }).click();
    const menu = page.getByRole('dialog', { name: 'Entrenamiento' });
    await expect(menu).toBeVisible();
    // Con un descanso activo la hoja no es modal: lo de atrás es inerte y la barra sigue accesible.
    await expect(menu).not.toHaveAttribute('aria-modal', 'true');
    const completa = modos.getByRole('button', { name: 'Pantalla completa' });
    await completa.click();
    // El menú responde (no quedó inerte) y el descanso sigue como barra mientras haya hoja.
    await expect(completa).toHaveAttribute('aria-pressed', 'true');
    await expect(modos.getByRole('button', { name: 'Barra arriba' })).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('dialog', { name: 'Descanso' })).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    const descanso = page.getByRole('dialog', { name: 'Descanso' });
    await expect(descanso).toBeVisible();
    await expect(descanso.getByRole('button', { name: /^Achicar/ })).toBeFocused();
  });

  test('11. ejercicio completo: «Ir a» cambia de ejercicio sin errores y con todo hecho «Terminar rutina» termina', async ({
    page,
    isMobile,
  }) => {
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    await empezarRutina(page, dniDe(11, isMobile), isMobile);

    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await page.getByRole('button', { name: 'Serie 2 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();

    // Banca completa: se vuelve a ella desde la lista. El botón lleva al próximo pendiente, sin contadores de reps/kg.
    await irAEjercicio(page, /Press de banca con barra/);
    await expect(page.getByRole('heading', { name: BANCA })).toBeVisible();
    await expect(page.getByText('Hiciste todas las series.')).toHaveCount(0);
    await expect(page.getByText('Este ejercicio ya está completo.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Repeticiones: / })).toHaveCount(0);
    const ir = page.getByRole('button', { name: /^Ir a A1 · Press inclinado con mancuernas/ });
    await ir.click();
    await expect(page.getByRole('heading', { name: 'Superserie A' })).toBeVisible();

    // Superserie completa (2 vueltas) y «Terminar rutina».
    await page.getByRole('button', { name: 'Lista · sigue A2' }).click();
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await page.getByRole('button', { name: 'Lista · sigue A2' }).click();
    // Queda una sola serie: el botón la completa y termina la rutina.
    await expect(page.getByText('Es la última serie de la rutina.')).toBeVisible();
    await page.getByRole('button', { name: 'Terminar rutina', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Rutina guardada' })).toBeVisible();
    expect(errores.filter((e) => /removeChild/.test(e))).toEqual([]);
  });

  test('12. con una hoja abierta y el descanso corriendo, el pie es inerte y la barra no; al cerrar nada queda inerte', async ({
    page,
    isMobile,
  }) => {
    await empezarRutina(page, dniDe(12, isMobile), isMobile);
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Achicar el descanso y seguir usando la app' }).click();
    const botonLista = page.getByRole('button', { name: /^Ejercicios: / });
    await botonLista.click();
    await expect(page.getByRole('dialog', { name: 'Ejercicios' })).toBeVisible();

    await expect(page.locator('.en-pie')).toHaveAttribute('inert', '');
    await expect(page.locator('.en-rest-bar')).not.toHaveAttribute('inert', '');
    await expect(page.locator('.en-rest-bar [inert]')).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Ejercicios' })).toBeHidden();
    await expect(page.locator('.en [inert], .en[inert]')).toHaveCount(0);
  });

  test('13. «Ejercicios» + Escape devuelve el foco al botón «Ejercicios»', async ({ page, isMobile }) => {
    await empezarRutina(page, dniDe(13, isMobile), isMobile);
    const boton = page.getByRole('button', { name: /^Ejercicios: / });
    await boton.click();
    await expect(page.getByRole('dialog', { name: 'Ejercicios' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Ejercicios' })).toBeHidden();
    await expect(boton).toBeFocused();
  });

  test('14. al saltar el descanso desde la barra el foco nunca queda en el body', async ({ page, isMobile }) => {
    await empezarRutina(page, dniDe(14, isMobile), isMobile);
    await page.getByRole('button', { name: 'Serie 1 de 2 lista', exact: true }).click();
    await page.getByRole('button', { name: 'Achicar el descanso y seguir usando la app' }).click();
    await page.getByRole('button', { name: 'Saltar descanso', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Descanso' })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
    await expect(page.getByRole('button', { name: 'Serie 2 de 2 lista', exact: true })).toBeFocused();
  });
});
