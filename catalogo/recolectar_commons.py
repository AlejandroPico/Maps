#!/usr/bin/env python3
"""Añade al atlas los mapas de una categoría de Wikimedia Commons.

Ejemplos:
  python catalogo/recolectar_commons.py ES "Old maps of Toledo, Spain"
  python catalogo/recolectar_commons.py PE "Old maps of Cusco" --limite 300
  python catalogo/recolectar_commons.py KE "Topographic maps of Kenya" --moderno

El primer argumento es el país (código ISO de dos letras), una región (X-EU, X-AF…) o WW para el mundo.
Recorre también las subcategorías, descarta lo que no es un mapa o no tiene fecha y licencia, y guarda el
resultado ordenado por año en public/catalogo/paises. Después hay que ejecutar construir.py.

Las peticiones van de una en una y con identificación, como pide la política de uso de Wikimedia.
"""
import argparse
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from limpiar import ficha

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PAISES = RAIZ / 'public' / 'catalogo' / 'paises'
API = 'https://commons.wikimedia.org/w/api.php'
AGENTE = 'MapsAtlas/0.2 (https://github.com/AlejandroPico/Maps; catalogo cartografico)'
CATEGORIA = re.compile(r'\[\[\s*[Cc]ategory\s*:\s*([^\]|]+)')
ORDEN = ['id', 'titulo', 'anio', 'aprox', 'tipo', 'autor', 'fuente', 'lic', 'lugar', 'desc', 'img', 'w', 'h', 'capa', 'caja', 'paises']


def api(**datos) -> dict:
    datos.update(format='json', formatversion='2', maxlag='8')
    cuerpo = urllib.parse.urlencode(datos).encode()
    for intento in range(8):
        espera = 3 + 2 * intento
        try:
            pedido = urllib.request.Request(API, cuerpo, {'User-Agent': AGENTE})
            respuesta = json.load(urllib.request.urlopen(pedido, timeout=60))
            if 'error' not in respuesta:
                return respuesta
            print('  Wikimedia responde', respuesta['error'].get('code'), '· se reintenta')
        except urllib.error.HTTPError as error:
            espera = max(espera, int(error.headers.get('Retry-After') or 0))
        except (urllib.error.URLError, TimeoutError) as error:
            print('  sin conexión:', error)
        time.sleep(espera)
    raise SystemExit('Wikimedia no responde; prueba más tarde.')


def descargar(categoria: str, limite: int):
    busqueda = f'deepcat:"{categoria}" filetype:bitmap|drawing filew:>900 -intitle:crop -intitle:detail'
    for inicio in range(0, limite, 50):
        paginas = api(action='query', generator='search', gsrsearch=busqueda, gsrnamespace='6', gsrlimit='50',
                      gsroffset=str(inicio), prop='imageinfo|revisions', iiprop='url|size|mime', rvprop='content',
                      rvslots='main').get('query', {}).get('pages', [])
        for p in paginas:
            if not p.get('imageinfo'):
                continue
            info = p['imageinfo'][0]
            texto = p['revisions'][0]['slots']['main']['content']
            yield {'p': p['pageid'], 't': p['title'][5:], 'u': info['url'].split('?')[0], 'w': info['width'], 'h': info['height'],
                   'm': info['mime'], 'c': [c.strip() for c in CATEGORIA.findall(texto)], 'x': CATEGORIA.sub('', texto)[:2600]}
        print(f'  {inicio + len(paginas)} archivos leídos')
        if len(paginas) < 50:
            return
        time.sleep(0.5)


def leer(pais: str) -> list[dict]:
    ruta = PAISES / f'{pais}.json'
    return json.loads(ruta.read_text(encoding='utf-8')) if ruta.exists() else []


def guardar(pais: str, mapas: list[dict]) -> None:
    """Escribe un mapa por línea y en orden cronológico, para que git muestre cambios legibles."""
    mapas.sort(key=lambda m: (m['anio'][0], m['anio'][1], m['titulo']))
    lineas = (json.dumps({k: m[k] for k in ORDEN if k in m}, ensure_ascii=False, separators=(',', ':')) for m in mapas)
    (PAISES / f'{pais}.json').write_text('[\n' + ',\n'.join(lineas) + '\n]\n', encoding='utf-8', newline='\n')


def main() -> int:
    argumentos = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    argumentos.add_argument('pais')
    argumentos.add_argument('categoria')
    argumentos.add_argument('--limite', type=int, default=200)
    argumentos.add_argument('--moderno', action='store_true', help='acepta mapas posteriores a 1995')
    a = argumentos.parse_args()
    validos = json.loads((RAIZ / 'catalogo' / 'paises.json').read_text(encoding='utf-8'))
    if a.pais not in validos['paises'] and a.pais not in {r['code'] for r in validos['regiones']}:
        raise SystemExit(f'No conozco el territorio {a.pais}.')

    mapas = leer(a.pais)
    conocidos = {m['id'] for m in mapas}
    nuevos, descartes = 0, {}
    for bruto in descargar(a.categoria, a.limite):
        mapa, motivo = ficha(bruto, a.moderno)
        if not mapa:
            descartes[motivo] = descartes.get(motivo, 0) + 1
        elif mapa['id'] not in conocidos:
            mapa['paises'] = [a.pais]
            mapas.append(mapa)
            conocidos.add(mapa['id'])
            nuevos += 1
    guardar(a.pais, mapas)
    print(f'{nuevos} mapas nuevos en {a.pais}, {len(mapas)} en total. Descartados: {descartes or "ninguno"}.')
    print('Ahora ejecuta: python catalogo/construir.py')
    return 0


if __name__ == '__main__':
    sys.exit(main())
