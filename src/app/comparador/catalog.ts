export type Bounds = [number, number, number, number];
export type Viewpoint = [longitude: number, latitude: number, zoom: number];
export type Kind = 'street' | 'satellite' | 'flight' | 'historic' | 'terrain' | 'thematic' | 'custom';
export type MapSource =
  | { type: 'tiles'; url: string; minZoom?: number; maxZoom: number; scheme?: 'xyz' | 'tms'; tileSize?: 256 | 512 }
  | { type: 'wms'; url: string; layer: string; version?: '1.1.1' | '1.3.0'; format?: string; minZoom?: number; maxZoom: number }
  | { type: 'style' | 'geojson'; url: string };

export interface MapEntry {
  id: string;
  name: string;
  kind: Kind;
  /** Tipo de mapa del atlas: topografico, ciudad, aereo… */
  tipo: string;
  /** País ISO, región X-… o WW para el mundo. */
  iso: string;
  coverage?: string;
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

export const KINDS: Kind[] = ['street', 'satellite', 'flight', 'historic', 'thematic', 'terrain', 'custom'];
/** Mapa actual con el que se compara cada país. */
export const ACTUALES: Record<string, string> = {
  ES: 'es-pnoa', FR: 'fr-orthoimagery-orthophotos', JP: 'jp-seamlessphoto', CH: 'ch-swissimage-product-current',
  NL: 'nl-ortho-actueel', US: 'us-imagery', AT: 'at-bmaporthofoto30cm',
};
export const DEFAULT_MAPS = ['es-pnoa', 'es-ams', 'es-texeira', 'es-callejero'];
export const START_VIEW: Viewpoint = [-3.7038, 40.4168, 12.35];

export function period(entry: MapEntry): string {
  if (entry.dateLabel) return entry.dateLabel;
  if (!entry.years) return '';
  const [from, to] = entry.years;
  return from === to ? String(from) : `${from}–${to}`;
}

export function wmsTile(source: Extract<MapSource, { type: 'wms' }>): string {
  const url = new URL(source.url);
  const version = source.version ?? '1.3.0';
  for (const [key, value] of Object.entries({
    SERVICE: 'WMS', REQUEST: 'GetMap', VERSION: version, LAYERS: source.layer,
    STYLES: '', FORMAT: source.format ?? 'image/png', TRANSPARENT: 'TRUE', WIDTH: '256', HEIGHT: '256',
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
