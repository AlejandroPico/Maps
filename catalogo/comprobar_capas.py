#!/usr/bin/env python3
"""Pide una tesela real de cada capa del comparador y avisa de las que han dejado de responder.

Uso:  python catalogo/comprobar_capas.py [texto]      (el texto filtra por identificador, por ejemplo «es-»)

Una capa sirve si su dirección de muestra devuelve una imagen y permite leerla desde otra web (CORS).
"""
import collections
import concurrent.futures
import json
import pathlib
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
CABECERAS = {'User-Agent': 'Mozilla/5.0 MapsAtlas/0.2 (+https://github.com/AlejandroPico/Maps)',
             'Origin': 'https://alejandropico.github.io', 'Referer': 'https://alejandropico.github.io/Maps/'}
turnos = collections.defaultdict(lambda: threading.Semaphore(3))


def comprobar(capa: dict) -> tuple[str, str]:
    url = capa.get('sample') or capa['source']['url']
    if url.startswith('maps-') or '{z}' in url:
        return capa['id'], ''
    with turnos[urllib.parse.urlsplit(url).netloc]:
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=CABECERAS), timeout=25) as r:
                tipo = r.headers.get('Content-Type', '')
                if not r.headers.get('Access-Control-Allow-Origin'):
                    return capa['id'], 'no permite CORS'
                if not tipo.startswith('image/') and capa['source']['type'] in ('tiles', 'wms'):
                    return capa['id'], f'devuelve {tipo or "contenido desconocido"}'
                return capa['id'], ''
        except urllib.error.HTTPError as error:
            return capa['id'], f'error {error.code}'
        except OSError as error:
            return capa['id'], str(error)[:70]


def main() -> int:
    filtro = sys.argv[1] if len(sys.argv) > 1 else ''
    capas = [c for c in json.loads((RAIZ / 'public/catalogo/capas.json').read_text(encoding='utf-8')) if filtro in c['id']]
    with concurrent.futures.ThreadPoolExecutor(16) as grupo:
        fallos = [(i, motivo) for i, motivo in grupo.map(comprobar, capas) if motivo]
    for identificador, motivo in fallos:
        print(f'{identificador}: {motivo}')
    print(f'{len(capas) - len(fallos)} de {len(capas)} capas responden.')
    return 1 if fallos else 0


if __name__ == '__main__':
    sys.exit(main())
