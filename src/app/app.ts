import { Component, OnDestroy, computed, effect, inject, signal, viewChild, type ElementRef } from '@angular/core';
import {
  LucideDynamicIcon,
  LucideArrowUpRight as ArrowUpRight,
  LucideCheck as Check,
  LucideChevronRight as ChevronRight,
  LucideColumns2 as Columns2,
  LucideCompass as Compass,
  LucideCrosshair as Crosshair,
  LucideDatabase as Database,
  LucideEye as Eye,
  LucideGlobe as Globe,
  LucideGrid2X2 as Grid2X2,
  LucideHistory as History,
  LucideInfo as Info,
  LucideLayers as Layers,
  LucideLink2 as Link2,
  LucideLocateFixed as LocateFixed,
  LucideMap as MapIcon,
  LucideMapPin as MapPin,
  LucideMaximize as Maximize,
  LucideMinus as Minus,
  LucideMountain as Mountain,
  LucidePlus as Plus,
  LucideSatellite as Satellite,
  LucideSearch as Search,
  LucideSlidersHorizontal as SlidersHorizontal,
  LucideSquare as Square,
  LucideX as X,
} from '@lucide/angular';
import { CATALOG, DEFAULT_MAPS, KINDS, hasCoverage, normalize, period, type Kind, type MapEntry, type MapSource } from './catalog';
import { Camera, START_CAMERA, type CameraPosition } from './camera';
import { MapPane } from './map-pane';
import { localPlaces, searchPlaces, type Place } from './places';
import { readTheme, solarTheme, themeOptions } from './theme';

type Layout = 1 | 2 | 4;
type Panel = 'filters' | 'search' | 'layers' | 'view' | 'custom' | Kind;
type Modal = 'sources' | 'about';
type CustomFormat = 'xyz' | 'tms' | 'wms' | 'style' | 'geojson';
const OFFICIAL_IDS = new Set(CATALOG.map(entry => entry.id));
const SETTINGS_KEY = 'maps-custom-v1';
const icons = {
  ArrowUpRight, Check, ChevronRight, Columns2, Compass, Crosshair, Database, Eye,
  Globe, Grid2X2, History, Info, Layers, Link2, LocateFixed, MapIcon, MapPin, Maximize, Minus,
  Mountain, Plus, Satellite, Search, SlidersHorizontal, Square, X,
};

const categories = [
  { id: 'layers', name: 'Mapa base', short: 'Mapa base', icon: Layers },
  { id: 'street', name: 'Cartografía actual', short: 'Actual', icon: MapIcon },
  { id: 'satellite', name: 'Imagen satelital y aérea', short: 'Satélite', icon: Satellite },
  { id: 'flight', name: 'Vuelos históricos', short: 'Vuelos', icon: History },
  { id: 'historic', name: 'Cartografía histórica', short: 'Históricos', icon: Globe },
  { id: 'terrain', name: 'Relieve', short: 'Relieve', icon: Mountain },
] as const;

const layouts = [
  { count: 1, title: 'Un mapa', icon: Square },
  { count: 2, title: 'Dos mapas', icon: Columns2 },
  { count: 4, title: 'Cuatro mapas', icon: Grid2X2 },
] as const;

function readLocal(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function saveLocal(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* The viewer also works without storage. */ }
}

function localMaps(): MapEntry[] {
  try {
    const value = JSON.parse(readLocal(SETTINGS_KEY) ?? '[]') as MapEntry[];
    return Array.isArray(value) ? value.filter(entry =>
      entry.kind === 'custom' && typeof entry.id === 'string' && typeof entry.name === 'string'
      && entry.source?.url?.startsWith('https://')) : [];
  } catch {
    return [];
  }
}

function sharedView(): { camera: CameraPosition; ids: string[]; layout: Layout; labels: boolean; terrain: boolean } {
  const values = new URLSearchParams(location.hash.slice(1));
  const read = (key: string, min: number, max: number, fallback: number) => {
    const raw = values.get(key);
    const number = Number(raw);
    return raw !== null && Number.isFinite(number) && number >= min && number <= max ? number : fallback;
  };
  const maps = values.get('maps')?.split(',') ?? [];
  const count = Number(values.get('layout'));
  return {
    camera: {
      lng: read('lng', -180, 180, START_CAMERA.lng), lat: read('lat', -85.05, 85.05, START_CAMERA.lat),
      zoom: read('z', 1, 20, START_CAMERA.zoom), bearing: read('bearing', -180, 180, 0),
      pitch: read('pitch', 0, 65, 0),
    },
    ids: DEFAULT_MAPS.map((id, index) => OFFICIAL_IDS.has(maps[index]) ? maps[index] : id),
    layout: count === 1 || count === 4 ? count : 2,
    labels: values.get('labels') === '1',
    terrain: values.get('terrain') === '1',
  };
}

@Component({
  selector: 'maps-app',
  imports: [LucideDynamicIcon, MapPane],
  templateUrl: './app.html',
  host: { '(document:keydown.escape)': 'closeDrawer()', '(window:hashchange)': 'restoreView()' },
})
export class App implements OnDestroy {
  readonly camera = inject(Camera);
  readonly icons = icons;
  readonly categories = categories;
  readonly layouts = layouts;
  readonly themes = themeOptions;
  readonly kinds = KINDS;
  readonly period = period;
  readonly catalogSize = CATALOG.length;
  private readonly initial = sharedView();
  readonly expanded = signal(false);
  readonly panel = signal<Panel | null>(null);
  readonly modal = signal<Modal>('sources');
  readonly sourceDialog = viewChild.required<ElementRef<HTMLDialogElement>>('sourceDialog');
  readonly activePane = signal(0);
  readonly drawerPane = signal(0);
  readonly layout = signal<Layout>(this.initial.layout);
  readonly selectedIds = signal(this.initial.ids);
  readonly opacity = signal([1, 1, 1, 1]);
  readonly labels = signal(this.initial.labels);
  readonly terrain = signal(this.initial.terrain);
  readonly crosshair = signal(false);
  readonly theme = signal(readTheme(readLocal('maps-theme') ?? 'night'));
  readonly actualTheme = signal(solarTheme(new Date()));
  readonly customMaps = signal(localMaps());
  readonly allMaps = computed(() => [...CATALOG, ...this.customMaps()]);
  readonly countries = [...new Set(CATALOG.map(entry => entry.country))].sort((a, b) => a === 'Mundo' ? -1 : b === 'Mundo' ? 1 : a.localeCompare(b, 'es'));
  readonly panes = computed(() => this.selectedIds().map(id => this.allMaps().find(entry => entry.id === id) ?? CATALOG[0]));
  readonly currentMap = computed(() => this.panes()[this.drawerPane()]);
  readonly country = signal('');
  readonly mapQuery = signal('');
  readonly mapYear = signal('');
  readonly onlyHere = signal(false);
  readonly resultsLimit = signal(16);
  readonly searchQuery = signal('');
  readonly localPlaces = computed(() => localPlaces(this.searchQuery()));
  readonly remotePlaces = signal<Place[]>([]);
  readonly searchStatus = signal('');
  readonly sourceCountry = signal('');
  readonly sourceQuery = signal('');
  readonly sourcePage = signal(0);
  readonly perPage = 8;
  readonly sourceDetails = signal<MapEntry | null>(null);
  readonly customFormat = signal<CustomFormat>('xyz');
  readonly customError = signal('');
  readonly notice = signal('');
  readonly shareUrl = signal('');
  readonly title = computed(() => {
    const section = this.panel();
    if (section === 'filters') return 'Filtros';
    if (section === 'search') return 'Buscar';
    if (section === 'view') return 'Visualización';
    if (section === 'layers') return 'Mapa base';
    if (section === 'custom') return 'Añadir mapa';
    return section ? KINDS[section] : '';
  });
  readonly filteredMaps = computed(() => {
    const country = this.country();
    const text = normalize(this.mapQuery().trim());
    const year = /^[0-9]{4}$/.test(this.mapYear()) ? Number(this.mapYear()) : undefined;
    const panel = this.panel();
    const kind = panel && panel in KINDS ? panel : undefined;
    const { lng, lat } = this.camera.position();
    const results = this.allMaps().filter(entry =>
      (!kind || entry.kind === kind)
      && (!country || entry.country === country)
      && (!this.onlyHere() || hasCoverage(entry, lng, lat))
      && (year === undefined || (entry.years && year >= entry.years[0] && year <= entry.years[1]))
      && (!text || normalize(`${entry.name} ${entry.provider} ${entry.country} ${entry.coverage} ${period(entry)}`).includes(text)));
    if (kind === 'flight' || kind === 'historic') {
      return results.sort((a, b) => (b.years?.[1] ?? 0) - (a.years?.[1] ?? 0));
    }
    return results;
  });
  readonly sourceResults = computed(() => {
    const country = this.sourceCountry();
    const text = normalize(this.sourceQuery().trim());
    return this.allMaps().filter(entry => (!country || entry.country === country)
      && (!text || normalize(`${entry.name} ${entry.provider} ${entry.coverage} ${period(entry)}`).includes(text)));
  });
  readonly coordinates = computed(() => {
    const { lng, lat, zoom } = this.camera.position();
    return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? 'S' : 'N'} · ${Math.abs(lng).toFixed(4)}° ${lng < 0 ? 'O' : 'E'} · z ${zoom.toFixed(1)}`;
  });
  private searchRequest?: AbortController;
  private noticeTimer?: ReturnType<typeof setTimeout>;
  private readonly themeTimer = setInterval(() => this.actualTheme.set(solarTheme(new Date())), 60_000);

  constructor() {
    this.camera.update(this.initial.camera);
    effect(() => {
      const current = this.theme();
      document.documentElement.dataset['theme'] = current === 'auto' ? this.actualTheme() : current;
      saveLocal('maps-theme', current);
    });
  }

  ngOnDestroy(): void {
    this.searchRequest?.abort();
    clearTimeout(this.noticeTimer);
    clearInterval(this.themeTimer);
  }

  togglePanel(panel: Panel, force = false): void {
    if (!force && this.panel() === panel) {
      this.closeDrawer();
      return;
    }
    this.drawerPane.set(this.activePane());
    this.resultsLimit.set(16);
    this.panel.set(panel);
    if (panel === 'search') requestAnimationFrame(() => document.getElementById('place-query')?.focus());
  }

  closeDrawer(): void {
    this.panel.set(null);
  }

  choosePane(index: number): void {
    this.activePane.set(index);
    this.togglePanel('layers', true);
  }

  restoreView(): void {
    const view = sharedView();
    this.setLayout(view.layout);
    this.selectedIds.set(view.ids);
    this.opacity.set([1, 1, 1, 1]);
    this.labels.set(view.labels);
    this.terrain.set(view.terrain);
    this.camera.update(view.camera);
  }

  setLayout(count: Layout): void {
    if (this.activePane() >= count) this.activePane.set(0);
    if (this.drawerPane() >= count) this.drawerPane.set(0);
    this.layout.set(count);
  }

  setMap(entry: MapEntry): void {
    const index = this.drawerPane();
    this.selectedIds.update(ids => ids.map((id, position) => position === index ? entry.id : id));
    this.setOpacity(1);
    this.activePane.set(index);
  }

  setOpacity(value: number): void {
    this.opacity.update(values => values.map((opacity, index) => index === this.drawerPane() ? value : opacity));
  }

  locate(entry: MapEntry): void {
    if (entry.view) this.camera.go(entry.view);
    this.closeDrawer();
  }

  selectPlace(place: Place): void {
    this.camera.go(place.view);
    this.closeDrawer();
  }

  changeSearch(value: string): void {
    this.searchRequest?.abort();
    this.searchQuery.set(value);
    this.remotePlaces.set([]);
    this.searchStatus.set('');
  }

  async submitSearch(event: Event): Promise<void> {
    event.preventDefault();
    const query = this.searchQuery().trim();
    if (!query) return;
    const local = this.localPlaces();
    if (local.length && (local[0].detail === 'Coordenadas' || normalize(local[0].name) === normalize(query))) {
      this.selectPlace(local[0]);
      return;
    }
    this.searchRequest?.abort();
    const request = new AbortController();
    this.searchRequest = request;
    this.searchStatus.set('Buscando…');
    try {
      const places = await searchPlaces(query, request.signal);
      if (request.signal.aborted) return;
      this.remotePlaces.set(places);
      this.searchStatus.set(places.length ? '' : 'No se encontraron lugares.');
    } catch {
      if (!request.signal.aborted) this.searchStatus.set('El buscador externo no está disponible.');
    }
  }

  openModal(modal: Modal, entry?: MapEntry): void {
    this.modal.set(modal);
    this.sourceDetails.set(entry ?? null);
    this.sourcePage.set(0);
    const dialog = this.sourceDialog().nativeElement;
    if (!dialog.open) dialog.showModal();
  }

  resetCamera(): void {
    this.camera.update({ ...START_CAMERA, pitch: this.terrain() ? 45 : 0 });
  }

  resetNorth(): void {
    this.camera.update({ ...this.camera.position(), bearing: 0, pitch: this.terrain() ? 45 : 0 });
  }

  toggleTerrain(): void {
    this.terrain.update(value => !value);
    this.camera.update({ ...this.camera.position(), pitch: this.terrain() ? 45 : 0 });
  }

  async fullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      this.showNotice('Pantalla completa no disponible.');
    }
  }

  async share(): Promise<void> {
    const { lng, lat, zoom, bearing, pitch } = this.camera.position();
    const ids = this.selectedIds().map((id, index) => OFFICIAL_IDS.has(id) ? id : DEFAULT_MAPS[index]);
    const url = new URL(location.href);
    url.hash = new URLSearchParams({
      lng: lng.toFixed(5), lat: lat.toFixed(5), z: zoom.toFixed(3),
      bearing: bearing.toFixed(2), pitch: pitch.toFixed(2), maps: ids.join(','),
      layout: String(this.layout()), labels: String(Number(this.labels())), terrain: String(Number(this.terrain())),
    }).toString();
    try {
      await navigator.clipboard.writeText(url.href);
      this.showNotice(ids.some((id, index) => id !== this.selectedIds()[index])
        ? 'Enlace copiado con los mapas del catálogo.' : 'Enlace de la vista copiado.');
    } catch {
      this.shareUrl.set(url.href);
      this.togglePanel('view', true);
    }
  }

  addCustom(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const url = String(data.get('url') ?? '').trim();
    const credit = String(data.get('credit') ?? '').trim();
    const format = this.customFormat();
    const layer = String(data.get('layer') ?? '').trim();
    try {
      const endpoint = new URL(url);
      if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) throw new Error();
    } catch {
      this.customError.set('Introduce una URL HTTPS válida.');
      return;
    }
    if (!name || !credit) {
      this.customError.set('Introduce el nombre y la atribución del mapa.');
      return;
    }
    if ((format === 'xyz' || format === 'tms') && !['{z}', '{x}', '{y}'].every(token => url.includes(token))) {
      this.customError.set('La plantilla debe incluir {z}, {x} y {y}.');
      return;
    }
    if (format === 'wms' && !layer) {
      this.customError.set('Introduce el identificador de la capa WMS.');
      return;
    }
    let source: MapSource;
    if (format === 'wms') source = { type: 'wms', url, layer, maxZoom: 19 };
    else if (format === 'style' || format === 'geojson') source = { type: format, url };
    else source = { type: 'tiles', url, scheme: format, maxZoom: 19 };
    const entry: MapEntry = {
      id: 'custom-' + crypto.randomUUID(), name, kind: 'custom', provider: credit, credit,
      reference: new URL(url).origin, coverage: 'Cobertura del proveedor', country: 'Mapas propios',
      license: 'Condiciones del proveedor', source,
    };
    this.customMaps.update(entries => [...entries, entry]);
    saveLocal(SETTINGS_KEY, JSON.stringify(this.customMaps()));
    this.setMap(entry);
    this.customError.set('');
    form.reset();
    this.customFormat.set('xyz');
    this.closeDrawer();
    this.showNotice(`${entry.name} · mapa ${this.activePane() + 1}`);
  }

  removeCustom(entry: MapEntry): void {
    this.customMaps.update(entries => entries.filter(item => item.id !== entry.id));
    this.selectedIds.update(ids => ids.map((id, index) => id === entry.id ? DEFAULT_MAPS[index] : id));
    saveLocal(SETTINGS_KEY, JSON.stringify(this.customMaps()));
  }

  private showNotice(text: string): void {
    clearTimeout(this.noticeTimer);
    this.notice.set(text);
    this.noticeTimer = setTimeout(() => this.notice.set(''), 3500);
  }
}
