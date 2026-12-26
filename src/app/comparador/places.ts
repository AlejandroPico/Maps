import { normalizar as normalize } from '../nucleo/i18n';
import type { Viewpoint } from './catalog';

export interface Place {
  name: string;
  detail: string;
  view: Viewpoint;
  aliases?: string;
}

export const PLACES: Place[] = [
  { name: 'Madrid', detail: 'España', view: [-3.7038, 40.4168, 12.35] },
  { name: 'Barcelona', detail: 'España', view: [2.1717, 41.3887, 12.5] },
  { name: 'Zaragoza', detail: 'España', view: [-0.88, 41.65, 12] },
  { name: 'París', detail: 'Francia', view: [2.347, 48.8566, 12], aliases: 'Paris' },
  { name: 'Lyon', detail: 'Francia', view: [4.8357, 45.764, 12] },
  { name: 'Tokio', detail: 'Japón', view: [139.75, 35.682, 12], aliases: 'Tokyo 東京' },
  { name: 'Nueva York', detail: 'Estados Unidos', view: [-73.985, 40.742, 12], aliases: 'New York NYC' },
  { name: 'San Francisco', detail: 'Estados Unidos', view: [-122.45, 37.77, 12] },
  { name: 'Berna', detail: 'Suiza', view: [7.4474, 46.948, 12], aliases: 'Bern' },
  { name: 'Ámsterdam', detail: 'Países Bajos', view: [4.8945, 52.3728, 12] },
  { name: 'Lisboa', detail: 'Portugal', view: [-9.139, 38.722, 12], aliases: 'Lisbon' },
  { name: 'Londres', detail: 'Reino Unido', view: [-0.1276, 51.5072, 12], aliases: 'London' },
  { name: 'Ciudad de México', detail: 'México', view: [-99.1332, 19.4326, 12], aliases: 'CDMX' },
  { name: 'Buenos Aires', detail: 'Argentina', view: [-58.3816, -34.6037, 12] },
  { name: 'El Cairo', detail: 'Egipto', view: [31.2357, 30.0444, 12], aliases: 'Cairo' },
  { name: 'Sídney', detail: 'Australia', view: [151.2093, -33.8688, 12], aliases: 'Sydney' },
];

export function localPlaces(query: string): Place[] {
  const text = query.trim();
  const coordinates = text.match(/^([+-]?\d+(?:\.\d+)?)\s*[,; ]\s*([+-]?\d+(?:\.\d+)?)$/);
  if (coordinates) {
    const [, latitude, longitude] = coordinates.map(Number);
    return Math.abs(latitude) <= 85.05 && Math.abs(longitude) <= 180
      ? [{ name: `${latitude}, ${longitude}`, detail: 'Coordenadas', view: [longitude, latitude, 13] }]
      : [];
  }
  const normalized = normalize(text);
  return PLACES.filter(p => normalize(`${p.name} ${p.detail} ${p.aliases ?? ''}`).includes(normalized)).slice(0, 7);
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; city?: string; state?: string; country?: string; type?: string };
}

export async function searchPlaces(query: string, signal: AbortSignal): Promise<Place[]> {
  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({ q: query.trim(), limit: '7' }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('El buscador no está disponible.');
  const result = await response.json() as { features: PhotonFeature[] };
  return result.features.flatMap(({ geometry, properties }) => {
    const [lng, lat] = geometry.coordinates;
    const name = properties.name ?? properties.city;
    if (!name || !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 85.05) return [];
    const detail = [...new Set([properties.city, properties.state, properties.country])]
      .filter(part => part && part !== name).join(', ');
    const zoom = properties.type === 'country' ? 5 : ['city', 'state'].includes(properties.type ?? '') ? 11 : 14;
    return [{ name, detail, view: [lng, lat, zoom] }];
  });
}
