import { Component, OnDestroy, inject, input, signal } from '@angular/core';
import { LucideDynamicIcon, LucideSquare as Square, LucideVolume2 as Volume2 } from '@lucide/angular';
import { I18n } from '../nucleo/i18n';

/** Lee un texto con la voz del navegador. */
@Component({
  selector: 'maps-voz',
  imports: [LucideDynamicIcon],
  template: `
    @if (disponible) {
      <button type="button" class="accion" [attr.aria-pressed]="leyendo()" (click)="alternar()">
        <svg [lucideIcon]="leyendo() ? Square : Volume2"></svg>{{ i18n.t(leyendo() ? 'voz.parar' : 'voz.leer') }}
      </button>
    }`,
})
export class LeerEnVoz implements OnDestroy {
  readonly i18n = inject(I18n);
  readonly texto = input.required<string>();
  /** Idioma del texto; los contenidos largos están en español mientras no se traduzcan. */
  readonly lengua = input('es-ES');
  readonly leyendo = signal(false);
  readonly disponible = 'speechSynthesis' in globalThis;
  readonly Square = Square;
  readonly Volume2 = Volume2;

  alternar(): void {
    if (this.leyendo()) {
      speechSynthesis.cancel();
      this.leyendo.set(false);
      return;
    }
    speechSynthesis.cancel();
    const lectura = new SpeechSynthesisUtterance(this.texto());
    lectura.lang = this.lengua();
    lectura.onend = lectura.onerror = () => this.leyendo.set(false);
    this.leyendo.set(true);
    speechSynthesis.speak(lectura);
  }

  ngOnDestroy(): void {
    if (this.leyendo()) speechSynthesis.cancel();
  }
}
