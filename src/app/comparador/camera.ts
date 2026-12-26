import { Injectable, signal } from '@angular/core';
import type { Map as LibreMap } from 'maplibre-gl';
import { START_VIEW, type Viewpoint } from './catalog';

export interface CameraPosition {
  lng: number;
  lat: number;
  zoom: number;
  bearing: number;
  pitch: number;
}

export const START_CAMERA = fromView(START_VIEW);

export function fromView([lng, lat, zoom]: Viewpoint): CameraPosition {
  return { lng, lat, zoom, bearing: 0, pitch: 0 };
}

@Injectable({ providedIn: 'root' })
export class Camera {
  readonly position = signal<CameraPosition>(START_CAMERA);
  private readonly maps = new Map<number, LibreMap>();
  private syncing = false;

  connect(index: number, map: LibreMap): () => void {
    this.maps.set(index, map);
    const sync = () => {
      if (this.syncing) return;
      const center = map.getCenter().wrap();
      this.update({
        lng: center.lng,
        lat: center.lat,
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
      }, map);
    };
    map.on('move', sync);
    return () => {
      map.off('move', sync);
      this.maps.delete(index);
    };
  }

  update(position: CameraPosition, origin?: LibreMap): void {
    const previous = this.position();
    if (previous.lng === position.lng && previous.lat === position.lat && previous.zoom === position.zoom
      && previous.bearing === position.bearing && previous.pitch === position.pitch) return;
    this.syncing = true;
    try {
      this.position.set(position);
      for (const map of this.maps.values()) {
        if (map !== origin) {
          map.jumpTo({
            center: [position.lng, position.lat], zoom: position.zoom,
            bearing: position.bearing, pitch: position.pitch,
          });
        }
      }
    } finally {
      this.syncing = false;
    }
  }

  go(view: Viewpoint): void {
    const camera = this.position();
    this.update({ ...camera, lng: view[0], lat: view[1], zoom: view[2] });
  }

  zoomBy(amount: number): void {
    const camera = this.position();
    this.update({ ...camera, zoom: Math.min(20, Math.max(1, camera.zoom + amount)) });
  }
}
