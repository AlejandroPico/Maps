// Permite instalar la aplicación y volver a abrir sin conexión lo ya visitado del propio sitio.
// Las imágenes de los archivos externos las gestiona la caché normal del navegador.
const CACHE = 'maps-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', evento => evento.waitUntil(
  caches.keys().then(nombres => Promise.all(nombres.filter(nombre => nombre !== CACHE).map(nombre => caches.delete(nombre))))
    .then(() => self.clients.claim()),
));

self.addEventListener('fetch', evento => {
  const { request } = evento;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // Primero la red, para no enseñar un catálogo atrasado; la copia guardada queda de reserva.
  evento.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const respuesta = await fetch(request);
      if (respuesta.ok) await cache.put(request, respuesta.clone());
      return respuesta;
    } catch (error) {
      const guardada = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
      if (guardada) return guardada;
      throw error;
    }
  })());
});
