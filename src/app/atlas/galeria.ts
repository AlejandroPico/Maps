import { Component, ElementRef, OnDestroy, afterNextRender, computed, effect, inject, input, signal } from '@angular/core';
import { LucideDynamicIcon, LucideLayers as Layers } from '@lucide/angular';
import type { Pieza } from '../nucleo/datos';
import { I18n } from '../nucleo/i18n';
import { Navegacion } from '../nucleo/ruta';
import { Miniatura } from './imagen';

export interface Seccion {
  clave: string;
  titulo?: string;
  /** Total real cuando las piezas todavía no se han leído. */
  total?: number;
  piezas: Pieza[];
}
interface Bloque { clave: string; titulo?: string; total: number; piezas: Pieza[]; alto: number }

const POR_BLOQUE = 60;

/** Mosaico cronológico. Solo crea en el documento los bloques cercanos a la pantalla. */
@Component({
  selector: 'maps-galeria',
  imports: [LucideDynamicIcon, Miniatura],
  template: `
    @for (bloque of bloques(); track bloque.clave) {
      @if (bloque.titulo) {
        <h2 class="galeria-titulo" [id]="'s-' + bloque.clave">{{ bloque.titulo }} <small>{{ i18n.numero(bloque.total) }}</small></h2>
      }
      <div class="galeria-bloque" [attr.data-bloque]="bloque.clave" [style.min-height.px]="visibles().has(bloque.clave) ? null : bloque.alto">
        @if (visibles().has(bloque.clave)) {
          @for (pieza of bloque.piezas; track pieza.pais + pieza.id) {
            <a class="pieza" [href]="enlace(pieza)" (click)="abrir($event, pieza)" [style.--forma]="forma(pieza)" [attr.data-id]="pieza.id">
              <span class="pieza-imagen">
                @if (pieza.mini) { <img [src]="pieza.mini" alt="" mapsMini loading="lazy" decoding="async"> }
                @if (pieza.superponible) { <span class="pieza-marca" [title]="i18n.t('galeria.superponible')"><svg [lucideIcon]="Layers"></svg></span> }
              </span>
              <span class="pieza-pie"><b>{{ pieza.anio ? i18n.fecha(pieza.anio, pieza.aprox) : i18n.t('fecha.actual') }}</b>
                @if (conPais()) { <em>{{ i18n.lugar(pieza.pais) }}</em> }
                <span>{{ pieza.titulo }}</span></span>
            </a>
          }
          <span class="galeria-relleno"></span>
        }
      </div>
    }`,
  host: { class: 'galeria' },
})
export class Galeria implements OnDestroy {
  readonly i18n = inject(I18n);
  private readonly navegacion = inject(Navegacion);
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly secciones = input.required<Seccion[]>();
  readonly conPais = input(false);
  readonly Layers = Layers;
  readonly visibles = signal<ReadonlySet<string>>(new Set());
  private readonly ancho = signal(1000);
  readonly bloques = computed<Bloque[]>(() => this.secciones().flatMap(seccion => {
    const lista: Bloque[] = [];
    for (let i = 0; i < Math.max(1, seccion.piezas.length); i += POR_BLOQUE) {
      const piezas = seccion.piezas.slice(i, i + POR_BLOQUE);
      const suma = piezas.reduce((total, pieza) => total + this.forma(pieza) * 170 + 14, 0);
      lista.push({
        clave: seccion.clave + (i ? '-' + i : ''), titulo: i ? undefined : seccion.titulo,
        total: seccion.total ?? seccion.piezas.length, piezas, alto: Math.ceil(suma / this.ancho()) * 238,
      });
    }
    return lista;
  }));
  private observador?: IntersectionObserver;
  private tamano?: ResizeObserver;

  constructor() {
    afterNextRender(() => {
      const elemento = this.anfitrion.nativeElement;
      this.ancho.set(elemento.clientWidth || 1000);
      this.tamano = new ResizeObserver(() => this.ancho.set(elemento.clientWidth || 1000));
      this.tamano.observe(elemento);
      this.observador = new IntersectionObserver(entradas => {
        const nuevas = entradas.filter(entrada => entrada.isIntersecting).map(entrada => (entrada.target as HTMLElement).dataset['bloque']!);
        if (nuevas.length) this.visibles.update(actuales => new Set([...actuales, ...nuevas]));
      }, { root: elemento.closest('.pagina'), rootMargin: '900px 0px' });
      this.observar();
    });
    effect(() => {
      this.bloques();
      // El documento se actualiza después del efecto; entonces se observan los bloques nuevos.
      requestAnimationFrame(() => this.observar());
    });
  }

  ngOnDestroy(): void {
    this.observador?.disconnect();
    this.tamano?.disconnect();
  }

  forma(pieza: Pieza): number {
    return Math.min(2.6, Math.max(0.62, pieza.forma));
  }

  enlace(pieza: Pieza): string {
    return pieza.capa ? this.navegacion.enlace('comparar', pieza.id) : `#/mapa/${pieza.pais}/${pieza.id}`;
  }

  abrir(evento: MouseEvent, pieza: Pieza): void {
    if (pieza.capa || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.button) return;
    evento.preventDefault();
    const secuencia = this.secciones().flatMap(seccion => seccion.piezas).filter(item => !item.capa).map(({ pais, id }) => ({ pais, id }));
    this.navegacion.abrirFicha({ pais: pieza.pais, id: pieza.id }, secuencia);
  }

  private observar(): void {
    for (const elemento of this.anfitrion.nativeElement.querySelectorAll('[data-bloque]')) this.observador?.observe(elemento);
  }
}

/** Agrupa piezas ya ordenadas en secciones por siglo; lo que no tiene fecha queda al final. */
export function porSiglos(piezas: Pieza[], i18n: I18n, siglo: (anio: number) => number): Seccion[] {
  const grupos = new Map<number, Pieza[]>();
  for (const pieza of piezas) {
    const clave = pieza.anio ? siglo(pieza.anio[0]) : 99;
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(pieza); else grupos.set(clave, [pieza]);
  }
  return [...grupos].sort(([a], [b]) => a - b).map(([clave, lista]) => ({
    clave: String(clave), titulo: clave === 99 ? i18n.t('fecha.actual') : i18n.siglo(clave), piezas: lista,
  }));
}
