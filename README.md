# Maps

Explorador cartográfico para comparar mapas históricos y actuales del mundo. Abre Madrid con la ortofoto actual del PNOA y el Vuelo Americano de 1956–1957 en paralelo.

- Elige uno, dos o cuatro mapas. Arrastra, amplía o gira cualquiera para mover todos juntos.
- Cambia la capa desde el selector de cada mapa o desde **Mapa base** en el lateral. **Ir a la cobertura** centra toda la comparación en una zona representativa de la edición elegida.
- Busca lugares o coordenadas en orden latitud, longitud. Desde **Filtros** puedes añadir rótulos actuales a todos los mapas.
- En **Visualización** puedes marcar el centro, activar el relieve en 3D y cambiar de tema. **Compartir vista** copia un enlace con las capas del catálogo y la posición.
- **Añadir mapa** admite URL HTTPS de teselas XYZ/TMS, WMTS con matriz compatible, WMS en EPSG:3857, estilos MapLibre y GeoJSON. Las fuentes deben permitir CORS. Los mapas propios se guardan en el navegador.

## Catálogo inicial

Incluye 123 capas en seis países y tres fondos mundiales. España aporta las campañas del IGN, planos de Madrid, fotografía municipal y regional y los fotoplanos del Ebro de 1927. Francia aporta, entre otras, el mapa de Cassini y series aéreas del IGN. También se incluyen ortofotos y mapas de Suiza, Países Bajos, Japón y Estados Unidos.

El catálogo inicial se apoya en la cartografía recopilada en [País](https://github.com/AlejandroPico/Pais) y en los servicios originales de cada proveedor. En **Fuentes** se puede consultar el periodo, la cobertura, los créditos y las condiciones. La cobertura de una campaña puede tener huecos. El visor muestra los datos tal como los sirven las fuentes, con la escala y georreferenciación de cada documento.

## Desarrollo

Requiere Node.js 24 LTS (24.15 o posterior). Angular 22 y MapLibre GL JS 6 compilan a un sitio estático. El visor solicita las teselas directamente a sus proveedores. Los GeoTIFF del Ebro se leen por rangos y se reproyectan en el navegador. La consulta del catálogo y la comparación no requieren un servidor de aplicación ni una base de datos.

```sh
npm ci
npm start
npm run build
npx playwright install chromium
npm test
```

`npm test` sirve la compilación ya generada con Python 3. Para ejecutarla de forma manual, usa `npm run preview -- 3000`. La salida de producción está en `dist/maps/browser/` y admite un prefijo de ruta como `/Maps/`.

## Incorporar nuevas fuentes

Cada entrada de [catalog.data.json](src/app/catalog.data.json) incluye país, tipo, periodo, proveedor, licencia, URL original, configuración de mapas, una muestra y, cuando procede, límites y vista de apertura. Al incorporar un país, prioriza el organismo cartográfico nacional y las cartotecas regionales y municipales. Comprueba los permisos, que las muestras devuelvan imágenes útiles con CORS y que la vista de apertura caiga en la huella de cada edición. Para una hoja histórica sin georreferenciar, registra el documento original antes de preparar la transformación. En las ortofotos con huecos, conserva el alcance real y una localización de ejemplo.

Las pruebas de GitHub Actions cubren la sincronización de cámara, los filtros, el cambio de capa por panel, la búsqueda por coordenadas, la configuración móvil y las capas propias. Las pruebas simulan los proveedores para que una caída externa no cambie el resultado.
