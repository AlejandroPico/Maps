import { inject, provideAppInitializer } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { addProtocol, setWorkerCount, setWorkerUrl } from 'maplibre-gl';
import { App } from './app/app';
import { Datos } from './app/nucleo/datos';
import { I18n } from './app/nucleo/i18n';

setWorkerUrl(new URL('maplibre-gl-worker.mjs', document.baseURI).href);
setWorkerCount(2);
addProtocol('maps-ebro', async ({ url }, controller) => {
  const [z, x, y] = new URL(url).pathname.slice(1).split('/').map(Number);
  const { ebroTileImage } = await import('./app/comparador/ebro-cog');
  return { data: await ebroTileImage(z, x, y, controller.signal) };
});

bootstrapApplication(App, {
  providers: [provideAppInitializer(() => {
    void inject(Datos).iniciar();
    return inject(I18n).iniciar();
  })],
}).catch(error => console.error(error));

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => void navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).catch(() => undefined));
}
