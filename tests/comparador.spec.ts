import { expect, test, type Page } from '@playwright/test';
import { sinRed } from './apoyo';

async function coordinates(page: Page) {
  return page.locator('maps-pane').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-center')));
}

test('arrastra, amplía y conserva el encuadre de los mapas comparados', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/comparar');
  const panes = page.locator('maps-pane');
  await expect(panes).toHaveCount(2);
  await expect(panes.nth(1)).toContainText('Vuelo Americano');
  await expect(panes.nth(1)).toHaveAttribute('data-map-ready', 'true');
  await page.getByRole('button', { name: 'Cuatro mapas', exact: true }).click();
  await expect(panes).toHaveCount(4);
  await expect(panes.nth(3)).toHaveAttribute('data-map-ready', 'true');

  const start = (await coordinates(page))[0];
  const canvas = await panes.nth(1).locator('canvas').boundingBox();
  if (!canvas) throw new Error('Falta el lienzo del segundo mapa.');
  const x = canvas.x + canvas.width / 2;
  const y = canvas.y + canvas.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 70, y + 32, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await coordinates(page))[0]).not.toBe(start);
  await expect.poll(async () => new Set(await coordinates(page)).size).toBe(1);

  const zoom = (await coordinates(page))[0]?.split(',')[2];
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => (await coordinates(page))[3]?.split(',')[2]).not.toBe(zoom);
  await expect.poll(async () => new Set(await coordinates(page)).size).toBe(1);

  await page.getByRole('button', { name: 'Un mapa', exact: true }).click();
  const current = (await coordinates(page))[0];
  await expect(panes).toHaveCount(1);
  await page.getByRole('button', { name: 'Dos mapas', exact: true }).click();
  await expect.poll(async () => coordinates(page)).toEqual([current, current]);
});

test('filtra por país y año, cambia solo el mapa elegido y abre la ficha', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/comparar');
  await page.getByRole('button', { name: 'Cambiar mapa 2' }).click();
  const drawer = page.getByRole('complementary', { name: 'Todas las capas' });
  await drawer.getByRole('combobox', { name: 'País', exact: true }).selectOption('FR');
  await drawer.getByLabel('Año', { exact: true }).fill('1956');
  await drawer.getByRole('button', { name: 'Fotografías aéreas IGN France Francia · 1950–1965' }).click();
  await expect(page.locator('maps-pane').nth(0)).toContainText('Ortofoto PNOA');
  await expect(page.locator('maps-pane').nth(1)).toContainText('1950–1965');
  await drawer.getByRole('button', { name: 'Ficha de la capa' }).click();
  await expect(page.getByRole('dialog')).toContainText('Licence Ouverte Etalab');
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await drawer.getByRole('button', { name: 'Ir a la cobertura de Fotografías aéreas IGN France' }).click();
  await expect.poll(async () => (await coordinates(page))[0]).toMatch(/^2\.34700,48\.85660/);
});

test('busca coordenadas, añade una capa propia y conserva el catálogo local', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/comparar');
  await page.getByRole('button', { name: 'Ir a un lugar', exact: true }).click();
  await page.getByLabel('Lugar o coordenadas').fill('35.68, 139.75');
  await page.getByRole('button', { name: 'Buscar lugares' }).click();
  await expect.poll(async () => (await coordinates(page))[0]).toMatch(/^139\.75000,35\.68000/);
  await page.getByRole('button', { name: 'Añadir mapa', exact: true }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Mapa de prueba');
  await page.getByLabel('URL HTTPS').fill('https://tiles.example.com/{z}/{x}/{y}.png');
  await page.getByLabel('Atribución').fill('Fuente de prueba');
  await page.getByRole('button', { name: 'Añadir al mapa 1' }).click();
  await expect(page.locator('maps-pane').first()).toContainText('Mapa de prueba');
  await page.reload();
  await page.getByRole('button', { name: 'Añadir mapa', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mapa de prueba', exact: true })).toBeVisible();
});

test('organiza dos mapas en vertical en móvil y restaura una vista compartida', async ({ page }) => {
  await sinRed(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/#lng=-3.704&lat=40.416&z=14&layout=2&maps=es-texeira,es-callejero');
  const panes = page.locator('maps-pane');
  await expect(panes.first()).toContainText('Texeira');
  await expect(panes.last()).toContainText('Callejero IGN');
  await expect(panes.last()).toHaveAttribute('data-center', '-3.70400,40.41600,14.000');
  const first = await panes.first().boundingBox();
  const second = await panes.last().boundingBox();
  expect(second?.x).toBe(first?.x);
  expect(second?.y).toBeGreaterThan(first?.y ?? 0);
  await page.evaluate(() => { location.hash = 'lng=2.347&lat=48.8566&z=12&layout=1&maps=es-callejero'; });
  await expect(panes).toHaveCount(1);
  await expect(panes.first()).toHaveAttribute('data-center', '2.34700,48.85660,12.000');
});

test('superpone un mapa antiguo del atlas y conserva el enlace compartido', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/comparar');
  const panes = page.locator('maps-pane');
  await expect(panes).toHaveCount(2);
  await page.getByRole('button', { name: 'Mapas antiguos de este lugar' }).click();
  await page.locator('.con-anio').first().click();
  const titulo = await page.locator('.con-anio strong').first().textContent();
  await expect(panes.nth(1)).toContainText(titulo!.slice(0, 30));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Compartir vista' }).click();
  const enlace = await page.evaluate(() => navigator.clipboard.readText());
  expect(enlace).toContain('lam.ES.');
  await page.goto('about:blank');
  await page.goto(enlace);
  await expect(panes.nth(1)).toContainText(titulo!.slice(0, 30));
});

test('el doble clic derecho vuelve a orientar los mapas al norte', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#lng=-3.7&lat=40.4&z=12&bearing=60&layout=1&maps=es-pnoa');
  const pane = page.locator('maps-pane').first();
  await expect(pane).toHaveAttribute('data-map-ready', 'true');
  const rumbo = async () => {
    await page.getByRole('button', { name: 'Compartir vista' }).click();
    return new URLSearchParams((await page.evaluate(() => navigator.clipboard.readText())).split('#')[1]).get('bearing');
  };
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  expect(Number(await rumbo())).toBe(60);
  await pane.locator('canvas').click({ button: 'right', clickCount: 1, position: { x: 400, y: 300 } });
  await pane.locator('canvas').click({ button: 'right', clickCount: 1, position: { x: 400, y: 300 } });
  await expect.poll(async () => Number(await rumbo())).toBe(0);
});
