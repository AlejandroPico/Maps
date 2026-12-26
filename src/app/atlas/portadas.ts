import { Component, computed, effect, inject, signal } from '@angular/core';
import { Datos, miniatura, type Celebre } from '../nucleo/datos';
import { I18n, sigloDe } from '../nucleo/i18n';
import { Navegacion } from '../nucleo/ruta';
import { Miniatura } from './imagen';

/** Entrada a las épocas: un siglo por fila, con su contexto y mapas representativos. */
@Component({
  selector: 'maps-indice-epocas',
  imports: [Miniatura],
  template: `
    <header class="pagina-cabecera"><h1>{{ i18n.t('nav.epocas') }}</h1><p class="pagina-dato">{{ i18n.t('epocas.intro') }}</p></header>
    <ol class="lista-epocas">
      @for (epoca of epocas(); track epoca.siglo) {
        <li>
          <a class="epoca" [href]="navegacion.enlace('epocas', '' + epoca.siglo)">
            <span class="epoca-numero">{{ i18n.siglo(epoca.siglo) }}<small>{{ i18n.t(epoca.n === 1 ? 'comun.un_mapa' : 'comun.n_mapas', { n: epoca.n }) }}</small></span>
            <span class="epoca-texto">{{ resumir(epoca.siglo) }}</span>
            <span class="epoca-imagenes">@for (img of epoca.imagenes; track img) { <img mapsMini [src]="mini(img)" alt="" loading="lazy"> }</span>
          </a>
        </li>
      }
    </ol>`,
  host: { class: 'pagina' },
})
export class IndiceEpocas {
  readonly i18n = inject(I18n);
  readonly navegacion = inject(Navegacion);
  private readonly datos = inject(Datos);
  private readonly filas = signal<Map<number, { n: number; imagenes: string[] }>>(new Map());
  readonly epocas = computed(() => [...this.filas()].sort(([a], [b]) => a - b).map(([siglo, { n, imagenes }]) => ({
    siglo, n,
    // Cinco imágenes repartidas por todo el siglo.
    imagenes: imagenes.length <= 5 ? imagenes : [0.1, 0.3, 0.5, 0.7, 0.9].map(parte => imagenes[Math.floor(parte * imagenes.length)]),
  })));

  constructor() {
    effect(() => {
      const resumen = this.datos.resumen();
      if (resumen) void this.leer(resumen.tramos.length);
    });
  }

  mini(img: string): string {
    return miniatura(img, 330);
  }

  resumir(siglo: number): string {
    return this.i18n.contenido()?.epocas[siglo]?.split('\n')[0] ?? '';
  }

  private async leer(tramos: number): Promise<void> {
    await Promise.all(Array.from({ length: tramos }, async (_, i) => {
      const filas = await this.datos.tramo(i).catch(() => []);
      this.filas.update(actual => {
        const mapa = new Map([...actual].map(([siglo, { n, imagenes }]) => [siglo, { n, imagenes: [...imagenes] }]));
        for (const fila of filas) {
          const siglo = sigloDe(fila[2]);
          const dato = mapa.get(siglo) ?? { n: 0, imagenes: [] };
          mapa.set(siglo, dato);
          dato.n++;
          if (fila[7] > 0.8 && fila[7] < 1.8 && !fila[6].startsWith('iiif:') && (siglo < 15 || fila[8])) dato.imagenes.push(fila[6]);
        }
        return mapa;
      });
    }));
  }
}

/** Entrada a los tipos de mapa, con la explicación de cada uno. */
@Component({
  selector: 'maps-indice-tipos',
  imports: [Miniatura],
  template: `
    <header class="pagina-cabecera"><h1>{{ i18n.t('nav.tipos') }}</h1><p class="pagina-dato">{{ i18n.t('tipos.intro') }}</p></header>
    <ul class="lista-tipos">
      @for (tipo of tipos(); track tipo.clave) {
        <li><a [href]="navegacion.enlace('tipos', tipo.clave)">
          <span class="tipo-imagenes">@for (img of tipo.imagenes; track img) { <img mapsMini [src]="mini(img)" alt="" loading="lazy"> }</span>
          <strong>{{ i18n.t('tipo.' + tipo.clave) }} <small>{{ i18n.numero(tipo.n) }}</small></strong>
          <span>{{ i18n.contenido()?.tipos?.[tipo.clave]?.split('\\n')?.[0] }}</span>
        </a></li>
      }
    </ul>`,
  host: { class: 'pagina' },
})
export class IndiceTipos {
  readonly i18n = inject(I18n);
  readonly navegacion = inject(Navegacion);
  private readonly datos = inject(Datos);
  readonly tipos = computed(() => {
    const resumen = this.datos.resumen();
    if (!resumen) return [];
    return resumen.tipos.map((clave, i) => ({
      clave, n: resumen.total.reduce((suma, [, t, n]) => t === i ? suma + n : suma, 0), imagenes: (resumen.muestra[clave] ?? []).slice(0, 3),
    })).filter(tipo => tipo.n).sort((a, b) => b.n - a.n);
  });

  mini(img: string): string {
    return miniatura(img, 330);
  }
}

/** Selección comentada de mapas que cambiaron la forma de ver el mundo. */
@Component({
  selector: 'maps-celebres',
  imports: [Miniatura],
  template: `
    <header class="pagina-cabecera"><h1>{{ i18n.t('nav.celebres') }}</h1><p class="pagina-dato">{{ i18n.t('celebres.intro', { n: lista().length }) }}</p></header>
    <ol class="lista-celebres">
      @for (mapa of lista(); track mapa.clave) {
        <li [id]="'c-' + mapa.clave"><a [href]="'#/mapa/celebres/' + mapa.clave" (click)="abrir($event, mapa.clave)">
          <span class="celebre-imagen"><img mapsMini [src]="mapa.mini" alt="" loading="lazy" decoding="async"></span>
          <span class="celebre-fecha">{{ mapa.fecha }}</span>
          <strong>{{ mapa.titulo }}</strong>
          <span class="celebre-texto">{{ mapa.texto }}</span>
        </a></li>
      }
    </ol>`,
  host: { class: 'pagina' },
})
export class Celebres {
  readonly i18n = inject(I18n);
  private readonly navegacion = inject(Navegacion);
  private readonly imagenes = signal<Record<string, Celebre>>({});
  readonly lista = computed(() => {
    const textos = this.i18n.contenido()?.celebres ?? {};
    return Object.entries(textos).flatMap(([clave, texto]) => {
      const imagen = this.imagenes()[clave];
      return imagen ? [{ clave, ...texto, mini: miniatura(imagen.img, 500, imagen.w) }] : [];
    });
  });

  constructor() {
    inject(Datos).celebres().then(datos => this.imagenes.set(datos), () => undefined);
  }

  abrir(evento: MouseEvent, clave: string): void {
    if (evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
    evento.preventDefault();
    this.navegacion.abrirFicha({ pais: 'celebres', id: clave }, this.lista().map(mapa => ({ pais: 'celebres', id: mapa.clave })));
  }
}
