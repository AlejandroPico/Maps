// Sirve la compilación de dist/ en local. Uso: npm run preview -- 3000
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const raiz = resolve('dist/maps/browser');
const puerto = Number(process.argv[2]) || 3000;
const tipos = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
};

createServer(async (peticion, respuesta) => {
  const camino = normalize(decodeURIComponent(new URL(peticion.url, 'http://local').pathname));
  const ruta = join(raiz, camino.endsWith('/') || camino.endsWith('\\') ? camino + 'index.html' : camino);
  const datos = ruta.startsWith(raiz) && await stat(ruta).catch(() => null);
  if (!datos || !datos.isFile()) {
    respuesta.writeHead(404).end('No encontrado');
    return;
  }
  respuesta.writeHead(200, { 'Content-Type': tipos[extname(ruta)] ?? 'application/octet-stream', 'Content-Length': datos.size });
  createReadStream(ruta).pipe(respuesta);
}).listen(puerto, () => console.log(`Maps en http://localhost:${puerto}`));
