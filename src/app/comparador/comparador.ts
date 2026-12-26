import { Component, OnDestroy, computed, effect, inject, signal, untracked, viewChild, type ElementRef } from '@angular/core';
import {
  LucideDynamicIcon,
  LucideArrowUpRight as ArrowUpRight,
  LucideChartPie as ChartPie,
  LucideCheck as Check,
  LucideChevronRight as ChevronRight,
  LucideColumns2 as Columns2,
  LucideCrosshair as Crosshair,
  LucideDatabase as Database,
  LucideEye as Eye,
  LucideGrid2X2 as Grid2X2,
  LucideInfo as Info,
  LucideLayers as Layers,
  LucideLink2 as Link2,
  LucideLocateFixed as LocateFixed,
  LucideMap as MapIcon,
  LucideMapPin as MapPin,
  LucideMaximize as Maximize,
  LucideMountain as Mountain,
  LucidePlane as Plane,
  LucidePlus as Plus,
  LucideSatellite as Satellite,
  LucideScrollText as ScrollText,
  LucideSearch as Search,
  LucideSignpost as Signpost,
  LucideSlidersHorizontal as SlidersHorizontal,
  LucideSquare as Square,
  LucideX as X,
  type LucideIconInput,
} from '@lucide/angular';
import { Datos, comoCapa, idLamina, type Superponible } from '../nucleo/datos';
import { I18n, normalizar as normalize } from '../nucleo/i18n';
import { Navegacion } from '../nucleo/ruta';
import { ACTUALES, DEFAULT_MAPS, KINDS, hasCoverage, period, type Kind, type MapEntry, type MapSource } from './catalog';
import { Camera, START_CAMERA, type CameraPosition } from './camera';
import { MapPane } from './map-pane';
import { localPlaces, searchPlaces, type Place } from './places';

type Layout = 1 | 2 | 4;
export type Panel = 'filters' | 'search' | 'layers' | 'view' | 'custom' | 'antiguos' | Kind;
type CustomFormat = 'xyz' | 'tms' | 'wms' | 'style' | 'geojson';
const SETTINGS_KEY = 'maps-custom-v1';
const icons = {
  ArrowUpRight, Check, ChevronRight, Crosshair, Database, Info, Layers, Link2, LocateFixed, MapPin, Maximize,
  Mountain, Plus, Search, X,
};

/** Secciones del comparador; el menú lateral las muestra en este orden. */
export const SECCIONES: { id: Panel; icono: LucideIconInput }[] = [
  { id: 'search', icono: MapPin },
  { id: 'layers', icono: Layers },
  { id: 'antiguos', icono: ScrollText },
  { id: 'historic', icono: MapIcon },
  { id: 'flight', icono: Plane },
  { id: 'satellite', icono: Satellite },
  { id: 'street', icono: Signpost },
  { id: 'thematic', icono: ChartPie },
  { id: 'terrain', icono: Mountain },
  { id: 'filters', icono: SlidersHorizontal },
  { id: 'custom', icono: Plus },
  { id: 'view', icono: Eye },
];


const layouts = [
  { count: 1, title: 'comparador.uno', icon: Square },
  { count: 2, title: 'comparador.dos', icon: Columns2 },
  { count: 4, title: 'comparador.cuatro', icon: Grid2X2 },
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
    ids: DEFAULT_MAPS.map((id, index) => maps[index] || id),
    layout: count === 1 || count === 4 ? count : 2,
    labels: values.get('labels') === '1',
    terrain: values.get('terrain') === '1',
  };
}

@Component({
  selector: 'maps-comparador',
  imports: [LucideDynamicIcon, MapPane],
  templateUrl: './comparador.html',
  host: { class: 'comparador', '(document:keydown.escape)': 'closeDrawer()', '(window:hashchange)': 'restoreView()' },
})
export class Comparador implements OnDestroy {
  readonly i18n = inject(I18n);
  private readonly datos = inject(Datos);
  private readonly navegacion = inject(Navegacion);
  private readonly catalogo = this.datos.capasCargadas();
  private readonly oficiales = new Set(this.catalogo.map(entry => entry.id));
  readonly camera = inject(Camera);
  readonly icons = icons;
  readonly layouts = layouts;
  readonly period = period;
  private readonly initial = sharedView();
  readonly panel = signal<Panel | null>(null);
  readonly sourceDialog = viewChild.required<ElementRef<HTMLDialogElement>>('sourceDialog');
  readonly activePane = signal(0);
  readonly drawerPane = signal(0);
  readonly layout = signal<Layout>(this.initial.layout);
  readonly selectedIds = signal(this.initial.ids.map((id, index) => this.oficiales.has(id) ? id : DEFAULT_MAPS[index]));
  readonly opacity = signal([1, 1, 1, 1]);
  readonly labels = signal(this.initial.labels);
  readonly terrain = signal(this.initial.terrain);
  readonly crosshair = signal(false);
  readonly customMaps = signal(localMaps());
  /** Mapas escaneados del atlas que se han superpuesto en esta visita. */
  readonly extras = signal<MapEntry[]>([]);
  readonly allMaps = computed(() => [...this.extras(), ...this.catalogo, ...this.customMaps()]);
  readonly countries = computed(() => [...new Set(this.catalogo.map(entry => entry.iso))]
    .map(iso => ({ iso, name: this.i18n.lugar(iso) }))
    .sort((a, b) => Number(b.iso === 'WW') - Number(a.iso === 'WW') || a.name.localeCompare(b.name, this.i18n.idioma())));
  readonly panes = computed(() => this.selectedIds().map(id => this.allMaps().find(entry => entry.id === id) ?? this.catalogo[0]));
  readonly superponibles = signal<Superponible[] | null>(null);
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
  readonly title = computed(() => this.panel() ? this.i18n.t('seccion.' + this.panel()) : '');
  /** Mapas antiguos que cubren el centro actual, del más viejo al más reciente. */
  readonly antiguosAqui = computed(() => {
    const lista = this.superponibles();
    if (!lista || this.panel() !== 'antiguos') return [];
    const { lng, lat, zoom } = this.camera.position();
    const vista = 360 / 2 ** zoom;
    return lista.filter(([, , , , , oeste, sur, este, norte]) => lng >= oeste && lng <= este && lat >= sur && lat <= norte
      && este - oeste < vista * 160);
  });
  readonly filteredMaps = computed(() => {
    const country = this.country();
    const text = normalize(this.mapQuery().trim());
    const year = /^[0-9]{4}$/.test(this.mapYear()) ? Number(this.mapYear()) : undefined;
    const panel = this.panel();
    const kind = panel && (KINDS as string[]).includes(panel) ? panel : undefined;
    const { lng, lat } = this.camera.position();
    const results = this.allMaps().filter(entry =>
      (!kind || entry.kind === kind)
      && (!country || entry.iso === country)
      && (!this.onlyHere() || hasCoverage(entry, lng, lat))
      && (year === undefined || (entry.years && year >= entry.years[0] && year <= entry.years[1]))
      && (!text || normalize(`${entry.name} ${entry.provider} ${this.i18n.lugar(entry.iso)} ${entry.coverage ?? ''} ${period(entry)}`).includes(text)));
    // Orden cronológico; lo actual y lo que no tiene fecha va al final.
    return results.sort((a, b) => (a.years?.[0] ?? 9999) - (b.years?.[0] ?? 9999) || a.name.localeCompare(b.name));
  });
  readonly sourceResults = computed(() => {
    const country = this.sourceCountry();
    const text = normalize(this.sourceQuery().trim());
    return this.allMaps().filter(entry => (!country || entry.iso === country)
      && (!text || normalize(`${entry.name} ${entry.provider} ${entry.coverage ?? ''} ${period(entry)}`).includes(text)));
  });
  readonly coordinates = computed(() => {
    const { lng, lat, zoom } = this.camera.position();
    return `${Math.abs(lat).toFixed(4)}° ${lat < 0 ? 'S' : 'N'} · ${Math.abs(lng).toFixed(4)}° ${lng < 0 ? 'O' : 'E'} · z ${zoom.toFixed(1)}`;
  });
  private searchRequest?: AbortController;
  private noticeTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.camera.update(this.initial.camera);
    void this.recuperar(this.initial.ids);
    effect(() => {
      const { vista, valor } = this.navegacion.ruta();
      if (vista === 'comparar' && valor) untracked(() => void this.compararCon(valor));
    });
  }

  /** Abre una capa o un mapa antiguo junto al mapa actual del mismo país. */
  private async compararCon(id: string): Promise<void> {
    const entry = await this.buscarEntrada(id);
    if (!entry) return;
    const actual = ACTUALES[entry.iso] ?? 'world-esri';
    this.selectedIds.update(ids => [actual === entry.id ? 'world-osm' : actual, entry.id, ids[2], ids[3]]);
    this.opacity.set([1, 1, 1, 1]);
    this.setLayout(2);
    this.activePane.set(1);
    if (entry.view) this.camera.go(entry.view);
  }

  private async buscarEntrada(id: string): Promise<MapEntry | undefined> {
    const conocida = this.allMaps().find(entry => entry.id === id);
    if (conocida || !id.startsWith('lam.')) return conocida;
    const [, pais, clave] = id.split('.');
    const mapa = await this.datos.lamina(pais, clave).catch(() => undefined);
    if (!mapa?.capa || !mapa.caja) return undefined;
    const entry = comoCapa(mapa, pais);
    this.extras.update(lista => lista.some(item => item.id === entry.id) ? lista : [entry, ...lista]);
    return entry;
  }

  /** Completa los mapas antiguos de un enlace compartido, que se leen aparte del catálogo. */
  private async recuperar(ids: string[]): Promise<void> {
    if (!ids.some(id => id.startsWith('lam.'))) return;
    const entradas = await Promise.all(ids.map(id => id.startsWith('lam.') ? this.buscarEntrada(id) : undefined));
    this.selectedIds.update(actuales => actuales.map((id, index) => entradas[index]?.id ?? id));
  }

  async superponer(fila: Superponible): Promise<void> {
    const entry = await this.buscarEntrada(idLamina(fila[1], fila[0]));
    if (entry) this.setMap(entry);
    else this.showNotice(this.i18n.t('comparador.error_mapa'));
  }

  ngOnDestroy(): void {
    this.searchRequest?.abort();
    clearTimeout(this.noticeTimer);
  }

  togglePanel(panel: Panel, force = false): void {
    if (!force && this.panel() === panel) {
      this.closeDrawer();
      return;
    }
    this.drawerPane.set(this.activePane());
    this.resultsLimit.set(16);
    this.panel.set(panel);
    // Lo antiguo se coloca por defecto en el segundo mapa, junto al actual.
    if (panel === 'antiguos' && this.layout() > 1 && !this.drawerPane()) {
      this.drawerPane.set(1);
      this.activePane.set(1);
    }
    if (panel === 'antiguos' && !this.superponibles()) {
      this.datos.superponibles().then(lista => this.superponibles.set(lista), () => this.superponibles.set([]));
    }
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
    if (!/(^#|&)(lng|maps)=/.test(location.hash)) return;
    const view = sharedView();
    this.setLayout(view.layout);
    this.selectedIds.set(view.ids.map((id, index) => this.oficiales.has(id) ? id : DEFAULT_MAPS[index]));
    void this.recuperar(view.ids);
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
    this.searchStatus.set(this.i18n.t('comparador.buscando'));
    try {
      const places = await searchPlaces(query, request.signal);
      if (request.signal.aborted) return;
      this.remotePlaces.set(places);
      this.searchStatus.set(places.length ? '' : this.i18n.t('comparador.sin_lugares'));
    } catch {
      if (!request.signal.aborted) this.searchStatus.set(this.i18n.t('comparador.buscador_caido'));
    }
  }

  openSources(entry?: MapEntry): void {
    this.sourceDetails.set(entry ?? null);
    this.sourcePage.set(0);
    const dialog = this.sourceDialog().nativeElement;
    if (!dialog.open) dialog.showModal();
  }

  resetCamera(): void {
    this.camera.update({ ...START_CAMERA, pitch: this.terrain() ? 45 : 0 });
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
      this.showNotice(this.i18n.t('comparador.sin_pantalla'));
    }
  }

  async share(): Promise<void> {
    const { lng, lat, zoom, bearing, pitch } = this.camera.position();
    const ids = this.selectedIds().map((id, index) => this.oficiales.has(id) || id.startsWith('lam.') ? id : DEFAULT_MAPS[index]);
    const url = new URL(location.href);
    url.hash = new URLSearchParams({
      lng: lng.toFixed(5), lat: lat.toFixed(5), z: zoom.toFixed(3),
      bearing: bearing.toFixed(2), pitch: pitch.toFixed(2), maps: ids.join(','),
      layout: String(this.layout()), labels: String(Number(this.labels())), terrain: String(Number(this.terrain())),
    }).toString();
    try {
      await navigator.clipboard.writeText(url.href);
      this.showNotice(ids.some((id, index) => id !== this.selectedIds()[index])
        ? this.i18n.t('comparador.copiado_catalogo') : this.i18n.t('comparador.copiado'));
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
      this.customError.set(this.i18n.t('error.url'));
      return;
    }
    if (!name || !credit) {
      this.customError.set(this.i18n.t('error.nombre'));
      return;
    }
    if ((format === 'xyz' || format === 'tms') && !['{z}', '{x}', '{y}'].every(token => url.includes(token))) {
      this.customError.set(this.i18n.t('error.plantilla'));
      return;
    }
    if (format === 'wms' && !layer) {
      this.customError.set(this.i18n.t('error.wms'));
      return;
    }
    let source: MapSource;
    if (format === 'wms') source = { type: 'wms', url, layer, maxZoom: 19 };
    else if (format === 'style' || format === 'geojson') source = { type: format, url };
    else source = { type: 'tiles', url, scheme: format, maxZoom: 19 };
    const entry: MapEntry = {
      id: 'custom-' + crypto.randomUUID(), name, kind: 'custom', provider: credit, credit,
      reference: new URL(url).origin, coverage: '', tipo: 'general', iso: 'WW',
      license: this.i18n.t('comparador.condiciones'), source,
    };
    this.customMaps.update(entries => [...entries, entry]);
    saveLocal(SETTINGS_KEY, JSON.stringify(this.customMaps()));
    this.setMap(entry);
    this.customError.set('');
    form.reset();
    this.customFormat.set('xyz');
    this.closeDrawer();
    this.showNotice(`${entry.name} · ${this.i18n.t('comparador.mapa_n', { n: this.activePane() + 1 })}`);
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
