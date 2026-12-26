import { Component, computed, inject, input, output } from '@angular/core';
import { I18n } from '../nucleo/i18n';

/** Tipos de mapa como filtro, con el número de mapas de cada uno. */
@Component({
  selector: 'maps-filtro-tipos',
  template: `
    <button type="button" [attr.aria-pressed]="!elegido()" (click)="cambio.emit('')">{{ i18n.t('comun.todos') }}</button>
    @for (tipo of orden(); track tipo[0]) {
      <button type="button" [attr.aria-pressed]="elegido() === tipo[0]" (click)="cambio.emit(elegido() === tipo[0] ? '' : tipo[0])">
        {{ i18n.t('tipo.' + tipo[0]) }} <small>{{ i18n.numero(tipo[1]) }}</small>
      </button>
    }`,
  host: { class: 'filtro-tipos', role: 'group', '[attr.aria-label]': 'i18n.t("nav.tipos")' },
})
export class FiltroTipos {
  readonly i18n = inject(I18n);
  readonly recuento = input.required<Record<string, number>>();
  readonly elegido = input('');
  readonly cambio = output<string>();
  readonly orden = computed(() => Object.entries(this.recuento()).filter(([tipo, n]) => n > 0 || tipo === this.elegido()).sort((a, b) => b[1] - a[1]));
}
