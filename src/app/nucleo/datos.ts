import { Injectable, signal } from '@angular/core';
import type { MapEntry } from '../comparador/catalog';

export interface Lamina {
  id: string;
  titulo: string;
  anio: [number, number];
  aprox?: 1;
  tipo: string;
  autor?: string;
  fuente?: string;
  lic: string;
  lugar?: string;
  desc?: string;
  img: string;
  w?: number;
  h?: number;
  capa?: string;
  caja?: [number, number, number, number];
  paises: string[];
}
export interface Territorio {
  n: number;
  capas: number;
  geo: number;
  region: string | null;
  caja: [number, number, number, number] | null;
  centro: [number, number] | null;
  /** Recuentos [periodo, tipo, mapas]. */
  cubo: [number, number, number][];
}
export interface Resumen {
  cortes: number[];
  tipos: string[];
  tramos: [number, number][];
  mapas: number;
  capas: number;
  total: [number, number, number][];
  muestra: Record<string, string[]>;
  territorios: Record<string, Territorio>;
}
export type FilaIndice = [id: string, titulo: string, desde: number, hasta: number, tipo: number, paises: string, img: string, forma: number, autor: string];
/** Elemento que pinta la galería: un mapa escaneado o una capa del comparador. */
export interface Pieza {
  id: string;
  pais: string;
  titulo: string;
  anio: [number, number] | null;
  aprox: boolean;
  tipo: string;
  paises: string[];
  mini: string;
  forma: number;
  autor: string;
  superponible: boolean;
  capa?: MapEntry;
}
/** Mapa antiguo georreferenciado: [id, país, título, desde, hasta, oeste, sur, este, norte]. */
export type Superponible = [string, string, string, number, number, number, number, number, number];
export interface Celebre { img: string; w: number; h: number; lic: string; cred: string }

/** Año con el que un mapa entra en la cronología; la misma función está en catalogo/construir.py. */
export function referencia(id: string, [desde, hasta]: readonly [number, number]): number {
  if (hasta - desde < 50) return desde;
  let h = 0;
  for (const letra of id) h = (h * 31 + letra.codePointAt(0)!) % 1000003;
  return desde + h % (hasta - desde + 1);
}

const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/';
const IIIF = 'https://iiif.digitalcommonwealth.org/iiif/2/';
/** Anchos de miniatura que sirve Wikimedia. */
const ANCHOS = [250, 330, 500, 960, 1280, 1920, 3840];

async function json<T>(ruta: string): Promise<T> {
  const respuesta = await fetch(new URL('catalogo/' + ruta, document.baseURI));
  if (!respuesta.ok) throw new Error(`No se pudo leer ${ruta} (${respuesta.status}).`);
  return respuesta.json() as Promise<T>;
}

function urlCommons(img: string, ancho: number): string {
  const nombre = img.split('/').pop()!;
  const extension = nombre.split('.').pop()!.toLowerCase();
  // Wikimedia abrevia el nombre de la miniatura cuando el del archivo pasa de 160 bytes.
  const largo = new TextEncoder().encode(decodeURIComponent(nombre)).length > 160;
  const base = largo ? 'thumbnail.' + nombre.split('.').pop() : nombre;
  if (extension === 'tif' || extension === 'tiff') return `${COMMONS}thumb/${img}/lossy-page1-${ancho}px-${base}.jpg`;
  if (extension === 'svg') return `${COMMONS}thumb/${img}/${ancho}px-${base}.png`;
  return `${COMMONS}thumb/${img}/${ancho}px-${base}`;
}

const esVector = (img: string) => /\.svg$/i.test(img);
const esTiff = (img: string) => /\.tiff?$/i.test(img);

export function miniatura(img: string, ancho = 330, original?: number): string {
  if (img.startsWith('iiif:')) return `${IIIF}${img.slice(5)}/full/!${ancho},${ancho}/0/default.jpg`;
  const tamano = ANCHOS.find(valor => valor >= ancho) ?? 3840;
  if (original && original <= tamano && !esVector(img) && !esTiff(img)) return COMMONS + img;
  return urlCommons(img, tamano);
}

export function imagenOriginal(img: string): string {
  return img.startsWith('iiif:') ? `${IIIF}${img.slice(5)}/full/full/0/default.jpg` : COMMONS + img;
}

export function fichaOriginal(id: string, img: string): string {
  return img.startsWith('iiif:')
    ? `https://ark.digitalcommonwealth.org/ark:/50959/${id.slice(1)}`
    : `https://commons.wikimedia.org/wiki/File:${img.split('/').pop()}`;
}

/** Niveles de resolución para el visor de zoom profundo. */
export function fuenteVisor(img: string, w: number, h: number): string | object {
  if (img.startsWith('iiif:')) return `${IIIF}${img.slice(5)}/info.json`;
  const ancho = esVector(img) ? 3840 : w;
  const niveles = ANCHOS.filter(valor => valor >= 500 && valor < ancho)
    .map(valor => ({ url: urlCommons(img, valor), width: valor, height: Math.round(valor * h / w) }));
  if (esVector(img)) niveles.push({ url: urlCommons(img, 3840), width: 3840, height: Math.round(3840 * h / w) });
  else if (!esTiff(img) && (w * h <= 90e6 || !niveles.length)) niveles.push({ url: COMMONS + img, width: w, height: h });
  return { type: 'legacy-image-pyramid', levels: niveles };
}

export function teselas(capa: string): string {
  return capa.startsWith('w')
    ? `https://warper.wmflabs.org/maps/tile/${capa.slice(1)}/{z}/{x}/{y}.png`
    : `https://allmaps.xyz/images/${capa.slice(1)}/{z}/{x}/{y}.webp`;
}

export function idLamina(pais: string, id: string): string {
  return `lam.${pais}.${id}`;
}

/** Convierte un mapa georreferenciado en una capa del comparador. */
export function comoCapa(mapa: Lamina, pais: string): MapEntry {
  const [oeste, sur, este, norte] = mapa.caja!;
  const lado = Math.max(este - oeste, (norte - sur) * 1.3, 0.002);
  return {
    id: idLamina(pais, mapa.id), name: mapa.titulo, kind: 'historic', tipo: mapa.tipo, iso: pais,
    coverage: mapa.lugar ?? '', provider: mapa.fuente ?? 'Wikimedia Commons',
    credit: `${mapa.fuente ?? 'Wikimedia Commons'} · ${mapa.capa!.startsWith('w') ? 'Wikimaps Warper' : 'Allmaps'}`,
    license: mapa.lic === 'pd' ? 'Public Domain Mark' : licencia(mapa.lic)[0], reference: fichaOriginal(mapa.id, mapa.img),
    source: { type: 'tiles', url: teselas(mapa.capa!), minZoom: 1, maxZoom: 19 },
    years: mapa.anio, bounds: mapa.caja,
    view: [(oeste + este) / 2, (sur + norte) / 2, Math.min(16, Math.max(1.5, Math.log2(360 / lado) + 0.9))],
  };
}

export const LICENCIAS: Record<string, [nombre: string, url?: string]> = {
  // El nombre del dominio público se traduce en la ficha.
  pd: ['pd', 'https://creativecommons.org/publicdomain/mark/1.0/'],
  cc0: ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ign: ['CC BY 4.0 · IGN España', 'https://creativecommons.org/licenses/by/4.0/'],
  gfdl: ['GFDL', 'https://www.gnu.org/licenses/fdl-1.3.html'],
  ogl: ['Open Government Licence', 'https://www.nationalarchives.gov.uk/doc/open-government-licence/'],
  'by-nc': ['CC BY-NC'], 'by-nc-nd': ['CC BY-NC-ND'],
};

export function licencia(codigo: string): [nombre: string, url?: string] {
  if (LICENCIAS[codigo]) return LICENCIAS[codigo];
  const partes = codigo.match(/^(by(?:-sa)?)(?: (\d\.\d))?$/);
  if (!partes) return ['', undefined];
  const version = partes[2] ?? '4.0';
  return [`CC ${partes[1].toUpperCase()}${partes[2] ? ' ' + partes[2] : ''}`, `https://creativecommons.org/licenses/${partes[1]}/${version}/`];
}

@Injectable({ providedIn: 'root' })
export class Datos {
  readonly resumen = signal<Resumen | null>(null);
  readonly fallo = signal(false);
  /** Capas del comparador, disponibles cuando se ha leído su catálogo. */
  readonly capasCargadas = signal<MapEntry[]>([]);
  private readonly paises = new Map<string, Promise<Lamina[]>>();
  private readonly tramos = new Map<number, Promise<FilaIndice[]>>();
  private capasPendientes?: Promise<MapEntry[]>;
  private superponiblesPendientes?: Promise<Superponible[]>;
  private celebresPendientes?: Promise<Record<string, Celebre>>;

  async iniciar(): Promise<void> {
    try { this.resumen.set(await json<Resumen>('resumen.json')); } catch { this.fallo.set(true); }
  }

  pais(codigo: string): Promise<Lamina[]> {
    return this.recordar(this.paises, codigo, () => this.resumen()?.territorios[codigo]?.n === 0
      ? Promise.resolve([]) : json<Lamina[]>(`paises/${codigo}.json`));
  }

  tramo(indice: number): Promise<FilaIndice[]> {
    return this.recordar(this.tramos, indice, () => json<FilaIndice[]>(`indice/${String(indice).padStart(2, '0')}.json`));
  }

  capas(): Promise<MapEntry[]> {
    return this.capasPendientes ??= json<MapEntry[]>('capas.json').then(lista => {
      this.capasCargadas.set(lista);
      return lista;
    }).catch(error => {
      this.capasPendientes = undefined;
      throw error;
    });
  }

  celebres(): Promise<Record<string, Celebre>> {
    return this.celebresPendientes ??= json<Record<string, Celebre>>('celebres.json');
  }

  superponibles(): Promise<Superponible[]> {
    return this.superponiblesPendientes ??= json<Superponible[]>('superponibles.json');
  }

  async lamina(pais: string, id: string): Promise<Lamina | undefined> {
    return (await this.pais(pais)).find(mapa => mapa.id === id);
  }

  piezaDeLamina(mapa: Lamina, pais: string): Pieza {
    const forma = mapa.w && mapa.h ? mapa.w / mapa.h : 1.3;
    return {
      id: mapa.id, pais, titulo: mapa.titulo, anio: mapa.anio, aprox: !!mapa.aprox, tipo: mapa.tipo, paises: mapa.paises,
      mini: miniatura(mapa.img, forma > 1.7 ? 500 : 330, mapa.w), forma, autor: mapa.autor ?? '', superponible: !!mapa.capa,
    };
  }

  piezaDeFila(fila: FilaIndice, tipos: string[]): Pieza {
    const [id, titulo, desde, hasta, tipo, paises, img, forma, autor] = fila;
    const lista = paises.split(' ');
    return {
      id, pais: lista[0], titulo, anio: [desde, hasta], aprox: hasta !== desde, tipo: tipos[tipo], paises: lista,
      mini: miniatura(img, forma > 1.7 ? 500 : 330), forma: forma || 1.3, autor, superponible: false,
    };
  }

  piezaDeCapa(capa: MapEntry): Pieza {
    return {
      id: capa.id, pais: capa.iso, titulo: capa.name, anio: capa.years ?? null, aprox: false, tipo: capa.tipo, paises: [capa.iso],
      mini: capa.sample && !/\.tif$/.test(capa.sample) ? capa.sample : '', forma: 1.25, autor: capa.provider, superponible: true, capa,
    };
  }

  private recordar<K, V>(mapa: Map<K, Promise<V>>, clave: K, pedir: () => Promise<V>): Promise<V> {
    let pendiente = mapa.get(clave);
    if (!pendiente) {
      pendiente = pedir().catch(error => {
        mapa.delete(clave);
        throw error;
      });
      mapa.set(clave, pendiente);
    }
    return pendiente;
  }
}
