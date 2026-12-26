import { Component, ElementRef, OnDestroy, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import {
  LucideDynamicIcon, LucideArrowUpRight as ArrowUpRight, LucideChevronLeft as ChevronLeft, LucideChevronRight as ChevronRight,
  LucideColumns2 as Columns2, LucideDownload as Download, LucideX as X,
} from '@lucide/angular';
import type { TileSourceSpecifier, Viewer } from 'openseadragon';
import { Datos, fichaOriginal, fuenteVisor, idLamina, imagenOriginal, licencia, type Lamina } from '../nucleo/datos';
import { I18n } from '../nucleo/i18n';
import { Navegacion } from '../nucleo/ruta';
import { LeerEnVoz } from './voz';

interface Vista {
  titulo: string; fecha: string; tipo?: string; texto?: string; autor?: string; fuente?: string; lugar?: string;
  lic: [string, string?]; img: string; w: number; h: number; id: string; paises: string[]; comparar?: string; celebre: boolean;
}

/** Un mapa a pantalla completa con zoom profundo y su ficha. */
@Component({
  selector: 'maps-ficha',
  imports: [LucideDynamicIcon, LeerEnVoz],
  template: `
    <div #visor class="ficha-visor" [attr.aria-label]="vista()?.titulo"></div>
    @if (fallo()) { <p class="ficha-aviso" role="alert">{{ i18n.t('ficha.sin_imagen') }}</p> }
    @if (anterior(); as previa) {
      <button type="button" class="ficha-paso previo" [attr.aria-label]="i18n.t('comun.anterior')" (click)="navegacion.abrirFicha(previa)"><svg [lucideIcon]="ChevronLeft"></svg></button>
    }
    @if (siguiente(); as proxima) {
      <button type="button" class="ficha-paso proximo" [attr.aria-label]="i18n.t('comun.siguiente')" (click)="navegacion.abrirFicha(proxima)"><svg [lucideIcon]="ChevronRight"></svg></button>
    }
    <aside class="ficha-panel">
      <header>
        <div>
          <p>{{ vista()?.fecha }}@if (vista()?.tipo; as tipo) { · {{ i18n.t('tipo.' + tipo) }} }</p>
          <h1>{{ vista()?.titulo }}</h1>
        </div>
        <button #cerrar type="button" class="icon-button" [attr.aria-label]="i18n.t('comun.cerrar')" (click)="navegacion.cerrarFicha()"><svg [lucideIcon]="X"></svg></button>
      </header>
      @if (vista(); as mapa) {
        <div class="ficha-cuerpo">
          @if (mapa.texto) {
            @for (parrafo of mapa.texto.split('\\n'); track $index) { <p [class.ficha-prosa]="mapa.celebre">{{ parrafo }}</p> }
            @if (mapa.celebre) { <maps-voz [texto]="mapa.titulo + '. ' + mapa.texto" /> }
          }
          @if (mapa.comparar) {
            <a class="ficha-superponer" [href]="navegacion.enlace('comparar', mapa.comparar)"><svg [lucideIcon]="Columns2"></svg>
              <span><strong>{{ i18n.t('ficha.superponer') }}</strong><small>{{ i18n.t('ficha.superponer_nota') }}</small></span></a>
          }
          <dl>
            @if (mapa.autor) { <dt>{{ i18n.t('ficha.autor') }}</dt><dd>{{ mapa.autor }}</dd> }
            @if (mapa.lugar) { <dt>{{ i18n.t('ficha.lugar') }}</dt><dd>{{ mapa.lugar }}</dd> }
            @if (mapa.paises.length) {
              <dt>{{ i18n.t('ficha.territorio') }}</dt>
              <dd>@for (pais of mapa.paises; track pais; let ultimo = $last) { <a [href]="navegacion.enlace('pais', pais)">{{ i18n.lugar(pais) }}</a>{{ ultimo ? '' : ', ' }} }</dd>
            }
            @if (mapa.fuente) { <dt>{{ i18n.t('ficha.fuente') }}</dt><dd>{{ mapa.fuente }}</dd> }
            <dt>{{ i18n.t('ficha.licencia') }}</dt>
            <dd>@if (mapa.lic[1]) { <a [href]="mapa.lic[1]" target="_blank" rel="noopener">{{ mapa.lic[0] === 'pd' ? i18n.t('ficha.dominio_publico') : mapa.lic[0] }}</a> } @else { {{ mapa.lic[0] || i18n.t('ficha.licencia_libre') }} }</dd>
            @if (mapa.w) { <dt>{{ i18n.t('ficha.tamano') }}</dt><dd>{{ i18n.numero(mapa.w) }} × {{ i18n.numero(mapa.h) }} px</dd> }
          </dl>
          <p class="ficha-enlaces">
            <a [href]="original()" target="_blank" rel="noopener"><svg [lucideIcon]="ArrowUpRight"></svg>{{ i18n.t('ficha.original') }}</a>
            <a [href]="archivo()" target="_blank" rel="noopener"><svg [lucideIcon]="Download"></svg>{{ i18n.t('ficha.descargar') }}</a>
          </p>
        </div>
      } @else if (fallo()) { <p class="ficha-cuerpo">{{ i18n.t('comun.error') }}</p> }
    </aside>`,
  host: {
    class: 'ficha', role: 'dialog', 'aria-modal': 'true', '[attr.aria-label]': 'vista()?.titulo',
    '(document:keydown)': 'tecla($event)',
  },
})
export class Ficha implements OnDestroy {
  readonly i18n = inject(I18n);
  readonly navegacion = inject(Navegacion);
  private readonly datos = inject(Datos);
  readonly ArrowUpRight = ArrowUpRight;
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly Columns2 = Columns2;
  readonly Download = Download;
  readonly X = X;
  private readonly lienzo = viewChild.required<ElementRef<HTMLElement>>('visor');
  private readonly botonCerrar = viewChild.required<ElementRef<HTMLButtonElement>>('cerrar');
  readonly fallo = signal(false);
  private readonly mapa = signal<Lamina | null>(null);
  private readonly celebre = signal<{ clave: string; img: string; w: number; h: number; lic: string; cred: string } | null>(null);
  readonly vista = computed<Vista | null>(() => {
    const celebre = this.celebre();
    const pais = this.navegacion.ficha()?.pais ?? 'WW';
    if (celebre) {
      const texto = this.i18n.contenido()?.celebres[celebre.clave];
      return texto ? { ...celebre, ...texto, paises: [], id: celebre.clave, lic: licencia(celebre.lic), celebre: true } : null;
    }
    const mapa = this.mapa();
    return mapa && {
      ...mapa, fecha: this.i18n.fecha(mapa.anio, !!mapa.aprox), texto: mapa.desc, w: mapa.w ?? 0, h: mapa.h ?? 0,
      fuente: mapa.fuente ?? 'Wikimedia Commons', lic: licencia(mapa.lic), celebre: false,
      comparar: mapa.capa && mapa.caja ? idLamina(pais, mapa.id) : undefined,
    };
  });
  readonly original = computed(() => { const vista = this.vista(); return vista ? fichaOriginal(vista.id, vista.img) : ''; });
  readonly archivo = computed(() => { const vista = this.vista(); return vista ? imagenOriginal(vista.img) : ''; });
  private readonly posicion = computed(() => {
    const ficha = this.navegacion.ficha();
    return this.navegacion.secuencia().findIndex(item => item.id === ficha?.id && item.pais === ficha?.pais);
  });
  readonly anterior = computed(() => this.posicion() > 0 ? this.navegacion.secuencia()[this.posicion() - 1] : null);
  readonly siguiente = computed(() => this.posicion() >= 0 ? this.navegacion.secuencia()[this.posicion() + 1] ?? null : null);
  private visor?: Viewer;
  private fuente?: TileSourceSpecifier;
  private dibujada = false;
  private reintentos = 0;
  private espera?: ReturnType<typeof setTimeout>;
  private vivo = true;
  private readonly preparado = signal(false);
  private readonly focoPrevio = document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => { this.botonCerrar().nativeElement.focus({ preventScroll: true }); void this.crearVisor(); });
    effect(() => {
      const ficha = this.navegacion.ficha();
      if (ficha && this.datos.resumen()) untracked(() => void this.cargar(ficha.pais, ficha.id));
    });
    effect(() => {
      const mapa = this.celebre() ?? this.mapa();
      if (this.preparado() && mapa) untracked(() => this.mostrar(mapa.img, mapa.w ?? 0, mapa.h ?? 0));
    });
  }

  ngOnDestroy(): void {
    this.vivo = false;
    clearTimeout(this.espera);
    this.visor?.destroy();
    this.focoPrevio?.focus({ preventScroll: true });
  }

  tecla(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') this.navegacion.cerrarFicha();
    // Con el visor enfocado, las flechas desplazan el mapa.
    if (this.lienzo().nativeElement.contains(document.activeElement)) return;
    const destino = evento.key === 'ArrowLeft' ? this.anterior() : evento.key === 'ArrowRight' ? this.siguiente() : null;
    if (destino) this.navegacion.abrirFicha(destino);
  }

  private async crearVisor(): Promise<void> {
    const { default: OpenSeadragon } = await import('openseadragon');
    if (!this.vivo) return;
    this.visor = OpenSeadragon({
      element: this.lienzo().nativeElement, showNavigationControl: false, crossOriginPolicy: 'Anonymous', drawer: ['canvas'],
      maxZoomPixelRatio: 3, visibilityRatio: 0.4, animationTime: 0.7, zoomPerScroll: 1.35, imageLoaderLimit: 6,
      gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true }, prefixUrl: '',
    });
    // El visor se crea durante la apertura: al llegar la imagen se mide otra vez y se encuadra entera.
    this.visor.addHandler('open', () => {
      const { clientWidth, clientHeight } = this.lienzo().nativeElement;
      this.visor!.viewport.resize(new OpenSeadragon.Point(clientWidth, clientHeight), false);
      this.visor!.viewport.goHome(true);
    });
    this.visor.addHandler('open-failed', () => this.fallo.set(true));
    this.visor.addHandler('tile-loaded', () => { this.dibujada = true; this.fallo.set(false); });
    // Las bibliotecas limitan las peticiones seguidas: se insiste un par de veces antes de avisar.
    this.visor.addHandler('tile-load-failed', () => {
      if (this.dibujada || this.espera) return;
      if (this.reintentos === 2) { this.fallo.set(true); return; }
      this.espera = setTimeout(() => {
        this.espera = undefined;
        this.reintentos++;
        if (!this.dibujada && this.fuente) this.visor?.open(this.fuente);
      }, 2500 * (this.reintentos + 1));
    });
    this.preparado.set(true);
  }

  private mostrar(img: string, w: number, h: number): void {
    this.fallo.set(false);
    clearTimeout(this.espera);
    this.espera = undefined;
    this.dibujada = false;
    this.reintentos = 0;
    this.fuente = fuenteVisor(img, w, h) as unknown as TileSourceSpecifier;
    this.visor?.open(this.fuente);
  }

  private async cargar(pais: string, id: string): Promise<void> {
    this.fallo.set(false);
    try {
      if (pais === 'celebres') {
        const dato = (await this.datos.celebres())[id];
        if (!dato) throw new Error(id);
        this.mapa.set(null);
        this.celebre.set({ clave: id, ...dato });
      } else {
        const mapa = await this.datos.lamina(pais, id);
        if (!mapa) throw new Error(id);
        this.celebre.set(null);
        this.mapa.set(mapa);
      }
    } catch {
      this.mapa.set(null);
      this.celebre.set(null);
      this.fallo.set(true);
    }
  }
}
