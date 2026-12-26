import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { sinRed } from './apoyo';

const leer = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf8'));

test('la portada cuenta los mapas, filtra por tipo y lleva a una región', async ({ page }) => {
  await sinRed(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Atlas de mapas' })).toBeVisible();
  const cifra = page.locator('.mundo-cifra strong');
  const total = await cifra.textContent();
  await page.getByRole('group', { name: 'Tipos de mapa' }).getByRole('button', { name: /Cartas náuticas/ }).click();
  await expect(cifra).not.toHaveText(total!);
  await expect(page).toHaveURL(/tipo=nautico/);
  await page.getByRole('link', { name: /^Europa/ }).click();
  await expect(page.getByRole('heading', { name: 'Europa', level: 1 })).toBeVisible();
  await expect(page.locator('.pieza').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /^España/ })).toBeVisible();
});

test('el menú de países abre España en orden cronológico y la ficha pasa de un mapa a otro', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/mundo');
  await page.getByRole('button', { name: 'Países' }).click();
  await page.getByRole('searchbox', { name: 'Buscar un país' }).fill('espa');
  await page.locator('.cajon-paises').getByRole('link', { name: /^España/ }).click();
  await expect(page.getByRole('heading', { name: 'España', level: 1 })).toBeVisible();
  await expect(page.locator('.galeria-titulo').first()).toHaveText(/Siglo X\b/);

  await page.locator('.pieza').first().click();
  const ficha = page.getByRole('dialog');
  await expect(ficha).toBeVisible();
  const titulo = await ficha.getByRole('heading').textContent();
  await page.keyboard.press('ArrowRight');
  await expect(ficha.getByRole('heading')).not.toHaveText(titulo!);
  await expect(ficha.getByRole('link', { name: 'Ver la ficha original' })).toHaveAttribute('href', /commons\.wikimedia|digitalcommonwealth/);
  await page.keyboard.press('Escape');
  await expect(ficha).toBeHidden();
  await expect(page.getByRole('heading', { name: 'España', level: 1 })).toBeVisible();
});

test('la página de un país filtra por periodo, por tipo y por texto', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/pais/ES?desde=1700&hasta=1799&tipo=militar');
  await expect(page.locator('.galeria-titulo')).not.toHaveCount(0);
  const fechas = await page.locator('.pieza-pie b').allTextContents();
  expect(fechas.length).toBeGreaterThan(10);
  for (const fecha of fechas) expect(fecha).toMatch(/1[78]\d\d|XVIII/);
  await page.getByRole('searchbox', { name: 'Título, autor o año' }).fill('zzzz');
  await expect(page.getByText('No hay mapas con estos filtros.')).toBeVisible();
  await page.getByRole('button', { name: 'Quitar filtros' }).click();
  await expect(page.locator('.pieza').first()).toBeVisible();
});

test('la búsqueda mundial encuentra mapas por autor y muestra su país', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/buscar');
  await page.getByRole('searchbox', { name: 'Buscar en el atlas' }).fill('ortelius hispaniae');
  await page.keyboard.press('Enter');
  await expect(page.locator('.pieza').first()).toContainText('España');
});

test('los mapas célebres tienen texto, imagen y ficha', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/celebres');
  await expect(page.locator('.lista-celebres li')).toHaveCount(Object.keys(leer('public/i18n/es/contenido.json').celebres).length);
  await page.getByRole('link', { name: /Mapamundi de Juan de la Cosa/ }).click();
  await expect(page.getByRole('dialog')).toContainText('El Puerto de Santa María');
});

test('la ficha insiste si la biblioteca rechaza la imagen y avisa si no llega', async ({ page }) => {
  await sinRed(page);
  let rechazos = 2;
  await page.route(/upload\.wikimedia\.org/, route => rechazos-- > 0 ? route.fulfill({ status: 429 }) : route.fallback());
  await page.goto('/#/mapa/celebres/teixeira');
  const aviso = page.locator('.ficha-aviso');
  const pintado = () => page.locator('.ficha-visor canvas').first().evaluate((lienzo: HTMLCanvasElement) =>
    lienzo.getContext('2d')!.getImageData(lienzo.width / 2, lienzo.height / 2, 1, 1).data[3]);
  await expect.poll(pintado, { timeout: 20_000 }).toBeGreaterThan(0);
  await expect(aviso).toBeHidden();

  rechazos = Infinity;
  await page.goto('/#/mapa/celebres/cassini');
  await expect(aviso).toBeVisible({ timeout: 20_000 });
});

test('las siete lenguas tienen los mismos textos de interfaz', () => {
  const claves = Object.keys(leer('public/i18n/es/interfaz.json')).sort();
  for (const idioma of readdirSync('public/i18n')) {
    const textos = leer(`public/i18n/${idioma}/interfaz.json`) as Record<string, string>;
    expect(Object.keys(textos).sort(), idioma).toEqual(claves);
    expect(Object.values(textos).every(Boolean), idioma).toBe(true);
  }
});

test('cambia de idioma y de tema desde el menú', async ({ page }) => {
  await sinRed(page);
  await page.goto('/#/tipo');
  await page.getByRole('button', { name: 'Idioma' }).click();
  await page.getByRole('menuitemradio', { name: 'Català' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tipus de mapa');
  await page.getByRole('button', { name: 'Tema' }).click();
  await page.getByRole('menuitemradio', { name: 'Tarda' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'afternoon');
});
