import { Directive, ElementRef, inject } from '@angular/core';

/**
 * Miniatura de un archivo externo. Las bibliotecas limitan las peticiones seguidas:
 * se reintenta con calma y, mientras tanto, se oculta el icono de imagen rota.
 */
@Directive({ selector: 'img[mapsMini]', host: { '(error)': 'reintentar()', '(load)': 'mostrar()' } })
export class Miniatura {
  private readonly imagen = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
  private intento = 0;

  mostrar(): void {
    this.imagen.style.visibility = '';
  }

  reintentar(): void {
    this.imagen.style.visibility = 'hidden';
    if (this.intento >= 3) return;
    const url = this.imagen.src;
    setTimeout(() => {
      // Si la lista ha cambiado, la imagen ya no está o muestra otro mapa.
      if (!this.imagen.isConnected || this.imagen.src !== url) return;
      this.imagen.removeAttribute('src');
      this.imagen.src = url;
    }, 2500 * 3 ** this.intento++ + Math.random() * 2000);
  }
}
