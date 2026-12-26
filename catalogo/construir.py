#!/usr/bin/env python3
"""Construye la base SQLite del catálogo y los índices que usa la web.

Entrada (texto, editable a mano o con recolectar_commons.py):
  public/catalogo/paises/XX.json   mapas escaneados, uno por línea, ordenados por año
  public/catalogo/capas.json       capas georreferenciadas del comparador
  catalogo/paises.json             países y regiones

Salida:
  catalogo/maps.sqlite             base completa con búsqueda FTS5 (no se sube a git)
  public/catalogo/resumen.json     recuentos por territorio, periodo y tipo
  public/catalogo/indice/*.json    índice compacto por periodos, para la búsqueda mundial
  public/catalogo/superponibles.json  mapas antiguos georreferenciados, para el comparador

Uso:  python catalogo/construir.py
Solo necesita la biblioteca estándar de Python 3.10 o posterior.
"""
import collections
import json
import pathlib
import shutil
import sqlite3
import sys
import tempfile

RAIZ = pathlib.Path(__file__).resolve().parent.parent
WEB = RAIZ / 'public' / 'catalogo'
BASE = RAIZ / 'catalogo' / 'maps.sqlite'
TIPOS = ['general', 'mapamundi', 'topografico', 'ciudad', 'nautico', 'militar', 'transporte', 'catastral',
         'sociedad', 'economia', 'geologico', 'clima', 'celeste', 'pictorico', 'aereo', 'satelite', 'relieve', 'callejero']
# Cortes de los periodos: siglos hasta 1500 y décadas desde entonces.
CORTES = [-9999, 500, 1000, 1200, 1300, 1400, *range(1500, 2030, 10)]
# Fragmentos del índice mundial.
TRAMOS = [(-9999, 1499), (1500, 1599), (1600, 1649), (1650, 1699), (1700, 1739), (1740, 1769), (1770, 1799),
          (1800, 1829), (1830, 1849), (1850, 1869), (1870, 1884), (1885, 1899), (1900, 1914), (1915, 1929),
          (1930, 1944), (1945, 1969), (1970, 9999)]

ESQUEMA = """
CREATE TABLE pais (codigo TEXT PRIMARY KEY, nombre TEXT, nombre_en TEXT, region TEXT);
CREATE TABLE mapa (
  id TEXT PRIMARY KEY, titulo TEXT NOT NULL, desde INTEGER, hasta INTEGER, aproximado INTEGER,
  tipo TEXT, autor TEXT, fuente TEXT, licencia TEXT, lugar TEXT, descripcion TEXT,
  imagen TEXT, ancho INTEGER, alto INTEGER, capa TEXT, oeste REAL, sur REAL, este REAL, norte REAL);
CREATE TABLE mapa_pais (mapa TEXT REFERENCES mapa(id), pais TEXT REFERENCES pais(codigo), PRIMARY KEY (mapa, pais));
CREATE TABLE capa (id TEXT PRIMARY KEY, nombre TEXT, clase TEXT, tipo TEXT, pais TEXT REFERENCES pais(codigo), cobertura TEXT,
  proveedor TEXT, creditos TEXT, licencia TEXT, referencia TEXT, desde INTEGER, hasta INTEGER, servicio TEXT, url TEXT);
CREATE INDEX mapa_fecha ON mapa(desde, hasta);
CREATE INDEX mapa_tipo ON mapa(tipo);
CREATE INDEX mapa_pais_pais ON mapa_pais(pais);
CREATE VIRTUAL TABLE buscador USING fts5(id UNINDEXED, titulo, autor, descripcion, lugar, fuente, tokenize='unicode61 remove_diacritics 2');
"""


def periodo(anio: int) -> int:
    """Índice del periodo al que pertenece un año."""
    i = 0
    while i + 1 < len(CORTES) and anio >= CORTES[i + 1]:
        i += 1
    return i


def referencia(clave: str, desde: int, hasta: int) -> int:
    """Año con el que un mapa entra en la cronología.

    Los fechados solo por siglo se reparten dentro de su intervalo, siempre en el mismo punto para cada
    mapa, para que no se acumulen en el primer año. La web usa la misma función (datos.ts).
    """
    if hasta - desde < 50:
        return desde
    h = 0
    for letra in clave:
        h = (h * 31 + ord(letra)) % 1000003
    return desde + h % (hasta - desde + 1)


def leer(ruta: pathlib.Path):
    return json.loads(ruta.read_text(encoding='utf-8'))


def escribir(ruta: pathlib.Path, datos) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(json.dumps(datos, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')


def main() -> int:
    paises = leer(RAIZ / 'catalogo' / 'paises.json')
    # Se construye fuera del proyecto y se copia terminada: así nunca queda una base a medias.
    taller = pathlib.Path(tempfile.mkdtemp())
    db = sqlite3.connect(taller / 'maps.sqlite')
    db.executescript(ESQUEMA)
    db.executemany('INSERT INTO pais VALUES (?,?,?,?)',
                   [(c, p['es'], p['en'], p['region']) for c, p in paises['paises'].items()]
                   + [(r['code'], r['es'], r['en'], None) for r in paises['regiones']])

    errores, vistos = [], {}
    for ruta in sorted((WEB / 'paises').glob('*.json')):
        pais = ruta.stem
        previo = -99999
        for m in leer(ruta):
            for campo in ('id', 'titulo', 'anio', 'tipo', 'lic', 'img'):
                if not m.get(campo):
                    errores.append(f'{ruta.name}: falta {campo} en {m.get("id")}')
            if m['tipo'] not in TIPOS:
                errores.append(f'{ruta.name}: tipo desconocido {m["tipo"]} en {m["id"]}')
            if m['anio'][0] < previo:
                errores.append(f'{ruta.name}: {m["id"]} no está en orden cronológico')
            previo = m['anio'][0]
            if m['id'] not in vistos:
                vistos[m['id']] = m
                caja = m.get('caja') or [None] * 4
                db.execute('INSERT INTO mapa VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                           (m['id'], m['titulo'], m['anio'][0], m['anio'][1], m.get('aprox', 0), m['tipo'], m.get('autor'),
                            m.get('fuente'), m['lic'], m.get('lugar'), m.get('desc'), m['img'], m.get('w'), m.get('h'),
                            m.get('capa'), *caja))
                db.execute('INSERT INTO buscador VALUES (?,?,?,?,?,?)', (m['id'], m['titulo'], m.get('autor'), m.get('desc'),
                                                                       m.get('lugar'), m.get('fuente')))
            db.execute('INSERT OR IGNORE INTO mapa_pais VALUES (?,?)', (m['id'], pais))

    capas = leer(WEB / 'capas.json')
    for c in capas:
        a = c.get('years') or [None, None]
        db.execute('INSERT INTO capa VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                   (c['id'], c['name'], c['kind'], c['tipo'], c['iso'], c.get('coverage'), c['provider'], c['credit'], c['license'],
                    c['reference'], a[0], a[1], c['source']['type'], c['source']['url']))
    db.commit()
    if errores:
        print('\n'.join(errores[:40]), f'\n{len(errores)} errores', file=sys.stderr)
        return 1

    # Resumen: cubo territorio × periodo × tipo.
    cubo = collections.defaultdict(collections.Counter)
    geo = collections.Counter()
    for pais, clave, desde, hasta, tipo, capa in db.execute(
            'SELECT p.pais, m.id, m.desde, m.hasta, m.tipo, m.capa FROM mapa m JOIN mapa_pais p ON p.mapa = m.id'):
        cubo[pais][(periodo(referencia(clave, desde, hasta)), TIPOS.index(tipo))] += 1
        geo[pais] += bool(capa)
    ncapas = collections.Counter(c['iso'] for c in capas)
    total = collections.Counter()
    for clave, desde, hasta, tipo in db.execute('SELECT id, desde, hasta, tipo FROM mapa'):
        total[(periodo(referencia(clave, desde, hasta)), TIPOS.index(tipo))] += 1
    muestra = {}
    for tipo in TIPOS:
        filas = db.execute('''SELECT img FROM (SELECT imagen AS img, fuente, ancho*alto AS px, desde FROM mapa
            WHERE tipo = ? AND imagen NOT LIKE 'iiif:%' AND ancho BETWEEN alto AND alto*1.8 AND descripcion IS NOT NULL AND autor IS NOT NULL
            AND fuente IS NOT NULL AND ancho > 3000 ORDER BY (CAST(substr(id, 2) AS INTEGER) * 7919) % 1000003 LIMIT 6)''', (tipo,)).fetchall()
        muestra[tipo] = [f[0] for f in filas]
    territorios = {}
    for codigo in sorted(set(cubo) | set(ncapas)):
        p = paises['paises'].get(codigo)
        territorios[codigo] = {
            'n': sum(cubo[codigo].values()), 'capas': ncapas[codigo], 'geo': geo[codigo],
            'region': p['region'] if p else None, 'caja': p['bbox'] if p else None, 'centro': p['label'] if p else None,
            'cubo': [[a, b, n] for (a, b), n in sorted(cubo[codigo].items())],
        }
    escribir(WEB / 'resumen.json', {
        'cortes': CORTES, 'tipos': TIPOS, 'tramos': TRAMOS, 'mapas': len(vistos), 'capas': len(capas),
        'total': [[a, b, n] for (a, b), n in sorted(total.items())], 'muestra': muestra, 'territorios': territorios,
    })

    # Índice mundial por tramos: columnas compactas, un mapa por fila.
    for i, (a, b) in enumerate(TRAMOS):
        filas = []
        for f in db.execute('''SELECT m.id, m.titulo, m.desde, m.hasta, m.tipo, group_concat(p.pais, ' '), m.imagen, m.ancho, m.alto, m.autor
                               FROM mapa m JOIN mapa_pais p ON p.mapa = m.id WHERE m.desde BETWEEN ? AND ?
                               GROUP BY m.id ORDER BY m.desde, m.hasta, m.titulo''', (a, b)):
            forma = round(f[7] / f[8], 2) if f[7] and f[8] else 0
            filas.append([f[0], f[1][:110], f[2], f[3], TIPOS.index(f[4]), f[5], f[6], forma, (f[9] or '')[:40]])
        escribir(WEB / 'indice' / f'{i:02d}.json', filas)
    # Mapas georreferenciados, para «Mapas antiguos de este lugar» del comparador.
    escribir(WEB / 'superponibles.json', [
        [f[0], f[1], f[2][:100], *f[3:5], *(round(v, 3) for v in f[5:9])]
        for f in db.execute('''SELECT m.id, min(p.pais), m.titulo, m.desde, m.hasta, m.oeste, m.sur, m.este, m.norte
                               FROM mapa m JOIN mapa_pais p ON p.mapa = m.id WHERE m.capa IS NOT NULL
                               GROUP BY m.id ORDER BY m.desde, m.titulo''')])
    db.execute('VACUUM')
    db.close()
    shutil.copyfile(taller / 'maps.sqlite', BASE)
    shutil.rmtree(taller, ignore_errors=True)
    print(f'{len(vistos)} mapas, {len(capas)} capas, {len(territorios)} territorios · {BASE.relative_to(RAIZ)} '
          f'({BASE.stat().st_size / 1e6:.1f} MB)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
