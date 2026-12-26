# Maps

Un atlas de mapas de todos los países y todas las épocas: 54.455 mapas escaneados de 250 territorios, ordenados por año y por tipo, y 1.050 capas para comparar sobre el terreno. Hay beatos medievales, portulanos, planos de ciudad, cartas militares, mapas de ferrocarriles, geológicos, de población, fotografía aérea y ortofotos actuales.

Está publicado en <https://alejandropico.github.io/Maps/>.

## Qué se puede hacer

- **Mundo.** Un globo con los países coloreados según los mapas que tienen. Arrastra sobre la cronología para quedarte con una época.
- **Países.** El menú los agrupa por continente. Cada página ordena sus mapas por siglo y año, con filtros por tipo, periodo y texto.
- **Épocas y Tipos.** Los mismos mapas vistos por siglo o por clase, con una explicación de cada uno.
- **Célebres.** 84 mapas que cambiaron la manera de ver el mundo, explicados y con lectura en voz alta.
- **Buscar.** Por título, autor, lugar o año en todo el atlas.
- **Ficha.** Cada mapa se amplía hasta leer los nombres más pequeños, con su autor, fecha, procedencia, licencia y enlace al original.
- **Comparar.** De uno a cuatro mapas con el mismo encuadre: vuelos, ortofotos, topográficos y 5.725 mapas antiguos georreferenciados. Doble clic derecho vuelve al norte. **Compartir vista** copia un enlace.

La interfaz está en español, catalán, inglés, francés, alemán, portugués e italiano, con temas de día, tarde, noche y automático. Los textos largos de Épocas, Tipos y Célebres están de momento solo en español.

## Cómo está hecho

| Parte | Tecnología |
| --- | --- |
| Web | Angular 22, MapLibre GL 6 (globo y comparador), OpenSeadragon 6 (ampliación de los mapas) |
| Catálogo | Python 3.10 o posterior, solo con su biblioteca estándar |
| Base de datos | SQLite con búsqueda de texto completo, para consultar y validar |
| Publicación | GitHub Actions y GitHub Pages |

GitHub Pages no ejecuta Python ni SQLite. Por eso el catálogo vive en archivos JSON de `public/catalogo/`, Python los valida, construye la base `catalogo/maps.sqlite` y genera los índices que lee la web. Las imágenes no se copian al repositorio: se piden a la institución que las publica.

## Desarrollo

Requiere Node.js 24.15 o posterior y Python 3.10 o posterior.

```sh
npm ci
npm start                      # abre la web en modo desarrollo
npm run build                  # compila en dist/maps/browser
npm run preview -- 3000        # sirve la compilación en http://localhost:3000
npx playwright install chromium
npm test                       # prueba la compilación ya generada
python catalogo/construir.py   # valida el catálogo y regenera los índices
```

## Añadir mapas

Desde una categoría de Wikimedia Commons:

```sh
python catalogo/recolectar_commons.py ES "Old maps of Toledo, Spain"
python catalogo/construir.py
```

A mano, con una línea nueva en `public/catalogo/paises/XX.json` y después `python catalogo/construir.py`. Los campos son `id`, `titulo`, `anio` (`[desde, hasta]`), `tipo`, `lic`, `img`, `w`, `h` y `paises`; `aprox`, `autor`, `fuente`, `lugar` y `desc` son opcionales. En `img` va la ruta del archivo en Commons o `iiif:` con su identificador.

Las capas del comparador están en `public/catalogo/capas.json`. Para saber cuáles han dejado de responder:

```sh
python catalogo/comprobar_capas.py es-
```

## Consultar la base

```sh
sqlite3 catalogo/maps.sqlite "SELECT desde, titulo FROM mapa JOIN mapa_pais ON mapa = id WHERE pais = 'ES' AND tipo = 'nautico' ORDER BY desde LIMIT 20"
```

`maps.sqlite` no se sube al repositorio porque se genera en unos segundos.

## Procedencia

Los mapas vienen de Wikimedia Commons y de la Boston Public Library (Leventhal Map Center). Muchos de los de Commons proceden de la Bibliothèque nationale de France, la Library of Congress, la British Library, la colección David Rumsey y otras. Las capas son servicios públicos de institutos cartográficos, ayuntamientos y universidades, junto con el índice de capas de OpenStreetMap. Cada ficha conserva su enlace, sus créditos y su licencia; algunas licencias no permiten el uso comercial.

Las fechas, los tipos y los países se han asignado de forma automática a partir de los datos de cada archivo. Puede haber errores: se corrigen en la línea del mapa dentro de `public/catalogo/paises/`.
