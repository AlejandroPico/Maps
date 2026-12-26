import { AfterViewInit, Component, ElementRef, OnDestroy, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Map as LibreMap, type StyleSpecification, type RasterSourceSpecification } from 'maplibre-gl';
import {
  LucideDynamicIcon,
  LucideChevronDown as ChevronDown,
  LucideMapPin as MapPin,
  LucideTriangleAlert as TriangleAlert,
} from '@lucide/angular';
import { hasCoverage, period, wmsTile, type MapEntry } from './catalog';
import { Camera } from './camera';
import { I18n } from '../nucleo/i18n';

const LABELS_ID = 'maps-reference-labels';
const TERRAIN_ID = 'maps-terrain';

function mapStyle(entry: MapEntry): StyleSpecification | string {
  const { source } = entry;
  if (source.type === 'style') return source.url;
  const style: StyleSpecification = {
    version: 8,
    sources: {},
    layers: [{ id: 'paper', type: 'background', paint: { 'background-color': '#252e2b' } }],
    transition: { duration: 0, delay: 0 },
  };
  if (source.type === 'geojson') {
    style.sources['basemap'] = { type: 'geojson', data: source.url };
    style.layers.push(
      { id: 'features-fill', source: 'basemap', type: 'fill', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#b9cc94', 'fill-opacity': 0.4 } },
      { id: 'features-line', source: 'basemap', type: 'line', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': '#d7eaa1', 'line-width': 2 } },
      { id: 'features-point', source: 'basemap', type: 'circle', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#d7eaa1', 'circle-radius': 5 } },
    );
    return style;
  }
  if (source.type !== 'wms' && source.type !== 'tiles') return style;
  const raster: RasterSourceSpecification = {
    type: 'raster',
    tiles: [source.type === 'wms' ? wmsTile(source) : source.url],
    tileSize: source.type === 'tiles' ? source.tileSize ?? 256 : 256,
    minzoom: source.minZoom ?? 0,
    maxzoom: source.maxZoom,
    ...(entry.bounds ? { bounds: entry.bounds } : {}),
    ...(source.type === 'tiles' && source.scheme === 'tms' ? { scheme: 'tms' } : {}),
  };
  style.sources['basemap'] = raster;
  style.layers.push({ id: 'imagery', type: 'raster', source: 'basemap', paint: { 'raster-fade-duration': 0 } });
  return style;
}

interface AttributionEntry {
  attribution: string;
  coverageAreas: { zoomMin: number; zoomMax: number; score: number; bbox: [number, number, number, number] }[];
}

let esriContributors: Promise<AttributionEntry[]> | undefined;

@Component({
  selector: 'maps-pane',
  imports: [LucideDynamicIcon],
  templateUrl: './map-pane.html',
  host: {
    '[attr.aria-label]': 'i18n.t("comparador.mapa_n", { n: index() + 1 }) + " · " + entry().name',
    '[attr.data-map-index]': 'index()',
    '[attr.data-center]': 'coordinates()',
    '[attr.data-map-ready]': 'ready()',
  },
})
export class MapPane implements AfterViewInit, OnDestroy {
  readonly entry = input.required<MapEntry>();
  readonly index = input.required<number>();
  readonly active = input(false);
  readonly labels = input(false);
  readonly terrain = input(false);
  readonly crosshair = input(false);
  readonly opacity = input(1);
  readonly choose = output<void>();
  readonly activate = output<void>();
  readonly locate = output<void>();
  readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  readonly camera = inject(Camera);
  readonly i18n = inject(I18n);
  readonly ready = signal(false);
  readonly problem = signal('');
  readonly imageryCredits = signal('');
  readonly ChevronDown = ChevronDown;
  readonly MapPin = MapPin;
  readonly TriangleAlert = TriangleAlert;
  readonly entryPeriod = computed(() => period(this.entry()));
  readonly kind = computed(() => this.i18n.t('clase.' + this.entry().kind));
  private readonly renderedPosition = signal(this.camera.position());
  readonly coordinates = computed(() => {
    const { lng, lat, zoom } = this.renderedPosition();
    return `${lng.toFixed(5)},${lat.toFixed(5)},${zoom.toFixed(3)}`;
  });
  readonly coverageMessage = computed(() => {
    const entry = this.entry();
    const { lng, lat, zoom } = this.camera.position();
    if (!hasCoverage(entry, lng, lat)) return this.i18n.t('comparador.fuera');
    const { source } = entry;
    if ((source.type === 'wms' || source.type === 'tiles') && zoom + 1 < (source.minZoom ?? 0)) {
      return this.i18n.t('comparador.acerca');
    }
    return '';
  });
  private map?: LibreMap;
  private currentEntry?: MapEntry;
  private disconnect?: () => void;
  private resize?: ResizeObserver;
  private updateTimer?: ReturnType<typeof setTimeout>;
  private alive = true;
  private tileErrors = 0;
  private sawTile = false;

  constructor() {
    effect(() => {
      const current = this.entry();
      if (this.map && current !== this.currentEntry) this.setLayer(current);
    });
    effect(() => {
      const options = { labels: this.labels(), terrain: this.terrain(), opacity: this.opacity() };
      if (this.ready()) this.decorate(options);
    });
  }

  ngAfterViewInit(): void {
    const { lng, lat, zoom, bearing, pitch } = this.camera.position();
    const element = this.canvas().nativeElement;
    try {
      const map = new LibreMap({
        container: element,
        style: mapStyle(this.entry()),
        center: [lng, lat], zoom, bearing, pitch,
        minZoom: 1, maxZoom: 20, maxPitch: 65,
        attributionControl: false, fadeDuration: 0,
        maxTileCacheSize: 85, canvasContextAttributes: { antialias: false },
      });
      this.map = map;
      this.currentEntry = this.entry();
      this.renderedPosition.set({ lng, lat, zoom, bearing, pitch });
      this.disconnect = this.camera.connect(this.index(), map);
      map.on('move', () => {
        const center = map.getCenter().wrap();
        this.renderedPosition.set({ lng: center.lng, lat: center.lat, zoom: map.getZoom(),
          bearing: map.getBearing(), pitch: map.getPitch() });
      });
      this.resize = new ResizeObserver(() => map.resize());
      this.resize.observe(element);
      map.on('style.load', () => {
        this.ready.set(true);
        this.decorate({ labels: this.labels(), terrain: this.terrain(), opacity: this.opacity() });
        this.refreshCredits();
      });
      map.on('sourcedata', event => {
        if (event.sourceId === 'basemap' && event.sourceDataType === 'content' && event.tile) {
          this.sawTile = true;
          this.problem.set('');
        }
      });
      map.on('error', event => {
        if ('sourceId' in event && event.sourceId !== 'basemap') return;
        this.tileErrors += 1;
        if (!this.ready() || (!this.sawTile && this.tileErrors >= 3)) {
          this.problem.set(this.i18n.t('comparador.error_mapa'));
        }
      });
      map.on('moveend', () => {
        clearTimeout(this.updateTimer);
        this.updateTimer = setTimeout(() => this.refreshCredits(), 130);
      });
      element.addEventListener('pointerdown', this.markActive);
      element.addEventListener('focusin', this.markActive);
      element.addEventListener('contextmenu', this.northUp);
    } catch {
      this.problem.set(this.i18n.t('comparador.webgl'));
    }
  }

  ngOnDestroy(): void {
    this.alive = false;
    clearTimeout(this.updateTimer);
    this.resize?.disconnect();
    this.disconnect?.();
    this.map?.remove();
    const element = this.canvas().nativeElement;
    element.removeEventListener('pointerdown', this.markActive);
    element.removeEventListener('focusin', this.markActive);
    element.removeEventListener('contextmenu', this.northUp);
  }

  private readonly markActive = () => this.activate.emit();
  private lastRightClick = 0;

  /** Doble clic derecho: vuelve a orientar todos los mapas al norte. */
  private readonly northUp = (event: Event) => {
    event.preventDefault();
    const now = performance.now();
    if (now - this.lastRightClick < 400) this.camera.update({ ...this.camera.position(), bearing: 0, pitch: this.terrain() ? 45 : 0 });
    this.lastRightClick = now;
  };

  private setLayer(entry: MapEntry): void {
    this.currentEntry = entry;
    this.ready.set(false);
    this.problem.set('');
    this.imageryCredits.set('');
    this.tileErrors = 0;
    this.sawTile = false;
    this.map?.setStyle(mapStyle(entry), { diff: false });
  }

  private decorate(options: { labels: boolean; terrain: boolean; opacity: number }): void {
    const map = this.map;
    if (!map || !map.getStyle()) return;
    if (map.getLayer('imagery')) map.setPaintProperty('imagery', 'raster-opacity', options.opacity);
    if (options.labels && !map.getLayer(LABELS_ID)) {
      map.addSource(LABELS_ID, {
        type: 'raster', tileSize: 256, maxzoom: 19,
        tiles: ['https://basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}.png'],
      });
      map.addLayer({ id: LABELS_ID, type: 'raster', source: LABELS_ID, paint: { 'raster-fade-duration': 0 } });
    }
    if (!options.labels && map.getLayer(LABELS_ID)) {
      map.removeLayer(LABELS_ID);
      map.removeSource(LABELS_ID);
    }
    if (options.terrain && !map.getSource(TERRAIN_ID)) {
      map.addSource(TERRAIN_ID, {
        type: 'raster-dem', tileSize: 256, maxzoom: 14, encoding: 'terrarium',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      });
      map.setTerrain({ source: TERRAIN_ID, exaggeration: 1 });
    }
    if (!options.terrain && map.getSource(TERRAIN_ID)) {
      map.setTerrain(null);
      map.removeSource(TERRAIN_ID);
    }
  }

  private async refreshCredits(): Promise<void> {
    const entry = this.entry();
    if (entry.id !== 'world-esri') return;
    esriContributors ??= fetch('https://static.arcgis.com/attribution/World_Imagery?f=json')
      .then(async response => {
        if (!response.ok) throw new Error('No se pudieron consultar los créditos.');
        return (await response.json() as { contributors: AttributionEntry[] }).contributors;
      }).catch(() => {
        esriContributors = undefined;
        return [];
      });
    const contributors = await esriContributors;
    if (!this.alive || this.entry() !== entry || !this.map) return;
    const bounds = this.map.getBounds();
    const zoom = Math.min(19, Math.floor(this.map.getZoom()) + 1);
    const west = bounds.getWest();
    const east = bounds.getEast();
    const south = bounds.getSouth();
    const north = bounds.getNorth();
    const matched = contributors.flatMap(({ attribution, coverageAreas }) => {
      const hits = coverageAreas.filter(({ zoomMin, zoomMax, bbox: [s, w, n, e] }) =>
        zoom >= zoomMin && zoom <= zoomMax && s < north && n > south
        && [-360, 0, 360].some(offset => w + offset < east && e + offset > west));
      return hits.length ? [{ attribution, score: Math.max(...hits.map(area => area.score)) }] : [];
    }).sort((a, b) => b.score - a.score);
    this.imageryCredits.set([...new Set(['Esri', ...matched.map(item => item.attribution)])].join(', '));
  }
}
