import { Component, computed, inject, input, output, signal } from '@angular/core';
import { I18n } from '../nucleo/i18n';

/** Histograma de mapas por periodo. Arrastrar selecciona un intervalo; Escape lo borra. */
@Component({
  selector: 'maps-cronologia',
  template: `
    <div class="crono-cabecera">
      <span aria-live="polite">{{ etiqueta() }}</span>
      @if (seleccion()) { <button type="button" class="text-button" (click)="cambio.emit(null)">{{ i18n.t('crono.todo') }}</button> }
    </div>
    <div #pista class="crono-pista" tabindex="0" role="group" [attr.aria-label]="i18n.t('crono.ayuda')"
      (pointerdown)="empezar($event, pista)" (pointermove)="mover($event, pista)" (pointerup)="soltar()" (pointercancel)="soltar()"
      (pointerleave)="sobre.set(null)" (keydown)="tecla($event)">
      @for (valor of valores(); track $index; let i = $index) {
        <span class="crono-barra" [class.dentro]="dentro(i)" [class.sobre]="sobre() === i"><i [style.height.%]="altura(valor)"></i></span>
      }
    </div>
    <div class="crono-eje" aria-hidden="true">
      @for (marca of marcas(); track marca.i) { <span [class.siglo]="marca.siglo" [style.left.%]="marca.i / cortes().length * 100">{{ marca.texto }}</span> }
    </div>`,
  host: { class: 'crono' },
})
export class Cronologia {
  readonly i18n = inject(I18n);
  readonly valores = input.required<number[]>();
  readonly cortes = input.required<number[]>();
  readonly seleccion = input<[number, number] | null>(null);
  readonly cambio = output<[number, number] | null>();
  readonly sobre = signal<number | null>(null);
  private ancla: number | null = null;
  private readonly maximo = computed(() => Math.max(1, ...this.valores()));
  readonly marcas = computed(() => this.cortes().flatMap((corte, i) => {
    if (i === 0) return [];
    const visible = corte < 1500 ? corte === 500 || corte === 1200 : corte % 50 === 0;
    return visible ? [{ i, texto: String(corte), siglo: corte >= 1500 && corte % 100 === 0 }] : [];
  }));
  readonly etiqueta = computed(() => {
    const sobre = this.sobre();
    const [a, b] = sobre !== null && this.ancla === null ? [sobre, sobre] : this.seleccion() ?? [0, this.cortes().length - 1];
    const total = this.valores().slice(a, b + 1).reduce((suma, valor) => suma + valor, 0);
    return `${this.periodo(a, b)} · ${this.i18n.t(total === 1 ? 'comun.un_mapa' : 'comun.n_mapas', { n: total })}`;
  });

  altura(valor: number): number {
    return valor ? Math.max(2.5, valor / this.maximo() * 100) : 0;
  }

  dentro(i: number): boolean {
    const seleccion = this.seleccion();
    return !seleccion || (i >= seleccion[0] && i <= seleccion[1]);
  }

  empezar(evento: PointerEvent, pista: HTMLElement): void {
    if (evento.button !== 0) return;
    pista.setPointerCapture(evento.pointerId);
    this.ancla = this.indice(evento, pista);
    this.cambio.emit([this.ancla, this.ancla]);
  }

  mover(evento: PointerEvent, pista: HTMLElement): void {
    const i = this.indice(evento, pista);
    this.sobre.set(i);
    if (this.ancla !== null) this.cambio.emit([Math.min(this.ancla, i), Math.max(this.ancla, i)]);
  }

  soltar(): void {
    this.ancla = null;
  }

  tecla(evento: KeyboardEvent): void {
    if (evento.key === 'Escape' && this.seleccion()) {
      evento.stopPropagation();
      this.cambio.emit(null);
      return;
    }
    const paso = evento.key === 'ArrowRight' ? 1 : evento.key === 'ArrowLeft' ? -1 : 0;
    if (!paso) return;
    evento.preventDefault();
    const fin = this.cortes().length - 1;
    const [a, b] = this.seleccion() ?? (paso > 0 ? [-1, -1] : [fin + 1, fin + 1]);
    const limite = (valor: number) => Math.min(fin, Math.max(0, valor));
    this.cambio.emit(evento.shiftKey ? [a, limite(Math.max(a, b + paso))] : [limite(a + paso), limite(b + paso)]);
  }

  private indice(evento: PointerEvent, pista: HTMLElement): number {
    const caja = pista.getBoundingClientRect();
    const total = this.cortes().length;
    return Math.min(total - 1, Math.max(0, Math.floor((evento.clientX - caja.left) / caja.width * total)));
  }

  private periodo(a: number, b: number): string {
    const cortes = this.cortes();
    const fin = b + 1 < cortes.length ? cortes[b + 1] - 1 : new Date().getFullYear();
    if (a === 0 && b === cortes.length - 1) return this.i18n.t('crono.siempre');
    if (a === 0) return this.i18n.t('crono.hasta', { x: String(fin) });
    return `${cortes[a]}–${fin}`;
  }
}
