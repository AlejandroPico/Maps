import data from './catalog.data.json';

export type Bounds = [number, number, number, number];
export type Viewpoint = [longitude: number, latitude: number, zoom: number];
export type Kind = 'street' | 'satellite' | 'flight' | 'historic' | 'terrain' | 'custom';
export type MapSource =
  | { type: 'tiles'; url: string; minZoom?: number; maxZoom: number; scheme?: 'xyz' | 'tms'; tileSize?: 256 | 512 }
  | { type: 'wms'; url: string; layer: string; version?: '1.1.1' | '1.3.0'; minZoom?: number; maxZoom: number }
  | { type: 'style' | 'geojson'; url: string };

export interface MapEntry {
  id: string;
  name: string;
  kind: Kind;
  country: string;
  coverage: string;
  provider: string;
  credit: string;
  license: string;
  reference: string;
  source: MapSource;
  years?: [number, number];
  dateLabel?: string;
  bounds?: Bounds;
  view?: Viewpoint;
  note?: string;
  sample?: string;
}

export const KINDS: Record<Kind, string> = {
  street: 'Cartografía actual',
  satellite: 'Imagen satelital y aérea',
  flight: 'Vuelos históricos',
  historic: 'Cartografía histórica',
  terrain: 'Relieve',
  custom: 'Mapas propios',
};

export const CATALOG = data as MapEntry[];
export const DEFAULT_MAPS = ['es-pnoa', 'es-ams', 'es-texeira', 'es-callejero'];
export const START_VIEW: Viewpoint = [-3.7038, 40.4168, 12.35];

export function period(entry: MapEntry): string {
  if (entry.dateLabel) return entry.dateLabel;
  if (!entry.years) return '';
  const [from, to] = entry.years;
  return from === to ? String(from) : `${from}–${to}`;
}

export function normalize(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
}

export function wmsTile(source: Extract<MapSource, { type: 'wms' }>): string {
  const url = new URL(source.url);
  const version = source.version ?? '1.3.0';
  for (const [key, value] of Object.entries({
    SERVICE: 'WMS', REQUEST: 'GetMap', VERSION: version, LAYERS: source.layer,
    STYLES: '', FORMAT: 'image/png', TRANSPARENT: 'TRUE', WIDTH: '256', HEIGHT: '256',
    [version === '1.3.0' ? 'CRS' : 'SRS']: 'EPSG:3857', BBOX: '{bbox-epsg-3857}',
  })) {
    for (const existing of [...url.searchParams.keys()]) {
      if (existing.toUpperCase() === key) url.searchParams.delete(existing);
    }
    url.searchParams.set(key, value);
  }
  return url.href.replace('%7Bbbox-epsg-3857%7D', '{bbox-epsg-3857}');
}

export function hasCoverage(entry: MapEntry, lng: number, lat: number): boolean {
  if (!entry.bounds) return true;
  const [west, south, east, north] = entry.bounds;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}
