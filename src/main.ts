import { bootstrapApplication } from '@angular/platform-browser';
import { addProtocol, setWorkerCount, setWorkerUrl } from 'maplibre-gl';
import { App } from './app/app';

setWorkerUrl(new URL('maplibre-gl-worker.mjs', document.baseURI).href);
setWorkerCount(2);
addProtocol('maps-ebro', async ({ url }, controller) => {
  const [z, x, y] = new URL(url).pathname.slice(1).split('/').map(Number);
  const { ebroTileImage } = await import('./app/ebro-cog');
  return { data: await ebroTileImage(z, x, y, controller.signal) };
});

bootstrapApplication(App).catch(error => console.error(error));
