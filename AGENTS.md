# Guía para continuar el proyecto

Lee también `README.md` (qué es y cómo se ejecuta) y `tareas.md` (qué falta).

## Estructura

- `src/app/app.*`: menú lateral, cajón de países, ficha y «Acerca de».
- `src/app/nucleo/`: `datos.ts` (tipos y carga del catálogo), `ruta.ts` (direcciones con `#/`), `i18n.ts`, `tema.ts`.
- `src/app/atlas/`: globo, páginas de país, época, tipo y búsqueda, galería, cronología, ficha y lectura en voz alta.
- `src/app/comparador/`: comparador de capas con MapLibre.
- `public/catalogo/paises/XX.json`: los mapas. **Es la fuente de verdad**, un mapa por línea y en orden cronológico.
- `public/catalogo/capas.json`, `celebres.json`: capas del comparador y mapas célebres. También se editan.
- `public/catalogo/resumen.json`, `superponibles.json`, `indice/`: los genera `construir.py`. No se editan.
- `public/i18n/<idioma>/`: `interfaz.json` (botones y rótulos) y `contenido.json` (textos largos).
- `catalogo/`: scripts de Python y lista de territorios. `maps.sqlite` se genera y no se sube.

## Normas

- Códigos de territorio: ISO de dos letras, `WW` para el mundo y `X-EU`, `X-AF`, `X-AS`, `X-NA`, `X-SA`, `X-OC`, `X-AR`, `X-AN` para las regiones. Un mapa puede estar en varios.
- Un mapa del que solo se conoce el siglo se reparte dentro de ese siglo en la cronología con `referencia()`. La función está en `construir.py` y en `datos.ts` y debe dar lo mismo en los dos sitios.
- Los tipos y los cortes de la cronología los define `construir.py`; la web los lee de `resumen.json`.
- No se copian imágenes al repositorio: se enlazan desde la institución que las publica, con su licencia.
- No se recolecta de sitios que lo prohíben en `robots.txt` o lo bloquean.
- Una capa nueva tiene que pasar `comprobar_capas.py` antes de entrar.
- Todo texto visible va en `public/i18n` y en los siete idiomas; una prueba compara las claves.
- Los enlaces antiguos del comparador (`#lng=…&maps=…`) tienen que seguir funcionando.
- `favicon.svg` está en `public/` y también en la raíz, porque el portafolio lo busca allí. Si cambia uno, cambia el otro.
- Al cerrar una fase: `python catalogo/construir.py`, `npm run build`, `npm test`, y actualizar `tareas.md`.
