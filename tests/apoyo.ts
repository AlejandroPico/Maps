import type { Page } from '@playwright/test';

const tesela = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGMMz41mIAUwkaR6VMOohiGlAQCg6wE/qEbeIQAAAABJRU5ErkJggg==', 'base64');

/** Sustituye a los proveedores externos para que una caída ajena no cambie el resultado. */
export async function sinRed(page: Page): Promise<void> {
  await page.route(url => url.hostname !== '127.0.0.1', route =>
    route.fulfill({ contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: tesela }));
}
