import { Component, ElementRef, OnDestroy, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { LucideDynamicIcon, LucideSearch as Search } from '@lucide/angular';
import { Map as LibreMap, type GeoJSONSource, type MapLayerMouseEvent } from 'maplibre-gl';
import { Datos } from '../nucleo/datos';
import { I18n } from '../nucleo/i18n';
import { Navegacion } from '../nucleo/ruta';
import { Cronologia } from './cronologia';
import { FiltroTipos } from './filtros';

const REGIONES = ['WW', 'X-EU', 'X-AF', 'X-AS', 'X-NA', 'X-SA', 'X-OC', 'X-AR', 'X-AN'];

function reticula(): GeoJSON.Feature {
  const lineas: number[][][] = [];
  for (let lng = -180; lng < 180; lng += 15) lineas.push(Array.from({ length: 33 }, (_, i) => [lng, -80 + i * 5]));
  for (let lat = -75; lat <= 75; lat += 15) lineas.push(Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]));
  return { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lineas } };
}

/** Portada: globo con la cantidad de mapas de cada país, filtrable por periodo y tipo. */
@Component({
  selector: 'maps-mundo',
  imports: [Cronologia, FiltroTipos, LucideDynamicIcon],
  template: `
    <div #lienzo class="mundo-globo" [attr.aria-label]="i18n.t('mundo.globo')"></div>
    @if (resumen(); as datos) {
      <section class="mundo-texto">
        <h1>{{ i18n.t('mundo.titulo') }}</h1>
        <p class="mundo-cifra"><strong>{{ i18n.numero(total()) }}</strong> {{ i18n.t('mundo.cifra', { p: territorios(), c: datos.capas }) }}</p>
        <form class="mundo-buscar" role="search" (submit)="buscar($event, texto.value)">
          <svg [lucideIcon]="Search"></svg>
          <input #texto type="search" [placeholder]="i18n.t('buscar.ejemplo')" [attr.aria-label]="i18n.t('nav.buscar')">
        </form>
        <ul class="mundo-regiones">
          @for (region of regiones(); track region.codigo) {
            <li><a [href]="navegacion.enlace('pais', region.codigo, filtros())">{{ i18n.lugar(region.codigo) }} <small>{{ i18n.numero(region.n) }}</small></a></li>
          }
        </ul>
        <p class="mundo-ayuda">{{ i18n.t('mundo.ayuda') }}</p>
      </section>
      <section class="mundo-tiempo">
        <maps-filtro-tipos [recuento]="recuentoTipos()" [elegido]="tipo()" (cambio)="navegacion.filtrar({ tipo: $event })" />
        <maps-cronologia [valores]="porPeriodo()" [cortes]="datos.cortes" [seleccion]="seleccion()" (cambio)="elegirPeriodo($event)" />
      </section>
    }
    @if (sobre(); as pais) {
      <div class="mundo-rotulo" [style.left.px]="pais.x" [style.top.px]="pais.y"><strong>{{ i18n.lugar(pais.iso) }}</strong>
        <span>{{ i18n.t(pais.n === 1 ? 'comun.un_mapa' : 'comun.n_mapas', { n: pais.n }) }}</span></div>
    }`,
  host: { class: 'mundo' },
})
export class Mundo implements OnDestroy {
  readonly i18n = inject(I18n);
  readonly navegacion = inject(Navegacion);
  readonly resumen = inject(Datos).resumen;
  readonly Search = Search;
  private readonly lienzo = viewChild.required<ElementRef<HTMLElement>>('lienzo');
  readonly sobre = signal<{ iso: string; n: number; x: number; y: number } | null>(null);
  readonly tipo = computed(() => this.navegacion.ruta().filtros.get('tipo') ?? '');
  readonly seleccion = computed<[number, number] | null>(() => {
    const texto = this.navegacion.ruta().filtros.get('periodo');
    const partes = texto?.split('-').map(Number);
    return partes?.length === 2 && partes.every(Number.isInteger) ? [partes[0], partes[1]] : null;
  });
  readonly filtros = computed(() => ({ tipo: this.tipo(), ...this.anios() }));
  /** Mapas de cada territorio con el periodo y el tipo elegidos. */
  private readonly recuento = computed(() => {
    const datos = this.resumen();
    const cuenta = new Map<string, number>();
    if (!datos) return cuenta;
    const tipo = datos.tipos.indexOf(this.tipo());
    const [a, b] = this.seleccion() ?? [0, Infinity];
    for (const [codigo, territorio] of Object.entries(datos.territorios)) {
      cuenta.set(codigo, territorio.cubo.reduce((suma, [p, t, n]) => p >= a && p <= b && (tipo < 0 || t === tipo) ? suma + n : suma, 0));
    }
    return cuenta;
  });
  readonly total = computed(() => {
    const datos = this.resumen();
    if (!datos) return 0;
    const tipo = datos.tipos.indexOf(this.tipo());
    const [a, b] = this.seleccion() ?? [0, Infinity];
    return datos.total.reduce((suma, [p, t, n]) => p >= a && p <= b && (tipo < 0 || t === tipo) ? suma + n : suma, 0);
  });
  readonly territorios = computed(() => [...this.recuento()].filter(([codigo, n]) => n > 0 && codigo.length === 2 && codigo !== 'WW').length);
  readonly regiones = computed(() => {
    const datos = this.resumen();
    const cuenta = this.recuento();
    return REGIONES.map(codigo => ({
      codigo, n: (cuenta.get(codigo) ?? 0) + (codigo === 'WW' || !datos ? 0
        : Object.entries(datos.territorios).reduce((suma, [iso, t]) => t.region === codigo ? suma + (cuenta.get(iso) ?? 0) : suma, 0)),
    }));
  });
  readonly porPeriodo = computed(() => {
    const datos = this.resumen();
    if (!datos) return [];
    const tipo = datos.tipos.indexOf(this.tipo());
    const valores = datos.cortes.map(() => 0);
    for (const [p, t, n] of datos.total) if (tipo < 0 || t === tipo) valores[p] += n;
    return valores;
  });
  readonly recuentoTipos = computed(() => {
    const datos = this.resumen();
    const [a, b] = this.seleccion() ?? [0, Infinity];
    const cuenta: Record<string, number> = {};
    for (const [p, t, n] of datos?.total ?? []) if (p >= a && p <= b) cuenta[datos!.tipos[t]] = (cuenta[datos!.tipos[t]] ?? 0) + n;
    return cuenta;
  });
  private mapa?: LibreMap;
  private listo = signal(false);
  private resaltado?: string;
  private tema?: MutationObserver;
  private ultimoClicDerecho = 0;

  constructor() {
    afterNextRender(() => this.crearGlobo());
    effect(() => {
      const cuenta = this.recuento();
      if (this.listo()) untracked(() => this.pintar(cuenta));
    });
  }

  ngOnDestroy(): void {
    this.tema?.disconnect();
    this.mapa?.remove();
  }

  buscar(evento: Event, texto: string): void {
    evento.preventDefault();
    if (texto.trim()) this.navegacion.ir('buscar', texto.trim());
  }

  elegirPeriodo(seleccion: [number, number] | null): void {
    this.navegacion.filtrar({ periodo: seleccion ? seleccion.join('-') : null });
  }

  private anios(): { desde?: number; hasta?: number } {
    const seleccion = this.seleccion();
    const cortes = this.resumen()?.cortes;
    if (!seleccion || !cortes) return {};
    return {
      desde: seleccion[0] ? cortes[seleccion[0]] : undefined,
      hasta: seleccion[1] + 1 < cortes.length ? cortes[seleccion[1] + 1] - 1 : undefined,
    };
  }

  private colores(): { mar: string; tierra: string; tono: string; linea: string; red: string } {
    const estilo = getComputedStyle(document.documentElement);
    const leer = (nombre: string) => estilo.getPropertyValue(nombre).trim();
    return { mar: leer('--globo-mar'), tierra: leer('--globo-tierra'), tono: leer('--globo-tono'), linea: leer('--globo-linea'), red: leer('--globo-red') };
  }

  private crearGlobo(): void {
    const { mar, tierra, tono, linea, red } = this.colores();
    const estrecho = innerWidth < 900;
    try {
      const mapa = new LibreMap({
        container: this.lienzo().nativeElement,
        style: {
          version: 8, projection: { type: 'globe' },
          sources: {
            red: { type: 'geojson', data: reticula() },
            paises: { type: 'geojson', data: new URL('catalogo/mundo.json', document.baseURI).href, promoteId: 'iso', tolerance: 0.2 },
          },
          layers: [
            { id: 'mar', type: 'background', paint: { 'background-color': mar } },
            { id: 'red', type: 'line', source: 'red', paint: { 'line-color': red, 'line-width': 0.6 } },
            { id: 'paises', type: 'fill', source: 'paises', paint: {
              'fill-color': ['interpolate', ['linear'], ['coalesce', ['feature-state', 'v'], 0], 0, tierra, 1, tono],
              'fill-opacity': ['case', ['boolean', ['feature-state', 'sobre'], false], 1, 0.94],
            } },
            { id: 'fronteras', type: 'line', source: 'paises', paint: {
              'line-color': linea, 'line-width': ['case', ['boolean', ['feature-state', 'sobre'], false], 2, 0.5],
            } },
          ],
        },
        center: [2, 34], zoom: estrecho ? 0.7 : 1.95, minZoom: 0.4, maxZoom: 7, attributionControl: false, maxPitch: 0,
        ...(estrecho ? {} : { padding: { left: 400, bottom: 120, top: 0, right: 0 } }),
      });
      this.mapa = mapa;
      mapa.on('load', () => this.listo.set(true));
      mapa.on('mousemove', 'paises', evento => this.senalar(evento));
      mapa.on('mouseleave', 'paises', () => this.quitar());
      mapa.on('click', 'paises', evento => {
        const iso = evento.features?.[0]?.properties['iso'] as string | undefined;
        if (iso && this.resumen()?.territorios[iso]) this.navegacion.ir('pais', iso, this.filtros());
      });
      mapa.on('contextmenu', () => {
        const ahora = performance.now();
        if (ahora - this.ultimoClicDerecho < 400) mapa.easeTo({ bearing: 0, pitch: 0 });
        this.ultimoClicDerecho = ahora;
      });
      this.tema = new MutationObserver(() => this.recolorear());
      this.tema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    } catch { /* Sin WebGL quedan las listas de regiones, el buscador y la cronología. */ }
  }

  private recolorear(): void {
    if (!this.mapa || !this.listo()) return;
    const { mar, tierra, tono, linea, red } = this.colores();
    this.mapa.setPaintProperty('mar', 'background-color', mar);
    this.mapa.setPaintProperty('red', 'line-color', red);
    this.mapa.setPaintProperty('paises', 'fill-color', ['interpolate', ['linear'], ['coalesce', ['feature-state', 'v'], 0], 0, tierra, 1, tono]);
    this.mapa.setPaintProperty('fronteras', 'line-color', linea);
  }

  private pintar(cuenta: Map<string, number>): void {
    if (!(this.mapa?.getSource('paises') as GeoJSONSource | undefined)) return;
    const maximo = Math.max(1, ...[...cuenta].filter(([codigo]) => codigo.length === 2 && codigo !== 'WW').map(([, n]) => n));
    // Escala logarítmica: hay países con miles de mapas y otros con una docena.
    for (const [iso, n] of cuenta) {
      if (iso.length === 2) this.mapa!.setFeatureState({ source: 'paises', id: iso }, { v: n ? 0.06 + 0.94 * (Math.log1p(n) / Math.log1p(maximo)) ** 2.6 : 0 });
    }
  }

  private senalar(evento: MapLayerMouseEvent): void {
    const iso = evento.features?.[0]?.properties['iso'] as string | undefined;
    if (!iso) return;
    if (iso !== this.resaltado) {
      this.quitar();
      this.resaltado = iso;
      this.mapa!.setFeatureState({ source: 'paises', id: iso }, { sobre: true });
    }
    this.mapa!.getCanvas().style.cursor = 'pointer';
    this.sobre.set({ iso, n: this.recuento().get(iso) ?? 0, x: evento.point.x, y: evento.point.y });
  }

  private quitar(): void {
    if (this.resaltado) this.mapa?.setFeatureState({ source: 'paises', id: this.resaltado }, { sobre: false });
    this.resaltado = undefined;
    if (this.mapa) this.mapa.getCanvas().style.cursor = '';
    this.sobre.set(null);
  }
}
