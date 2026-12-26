import { Component, ElementRef, OnDestroy, computed, effect, inject, signal, viewChild } from '@angular/core';
import {
  LucideDynamicIcon, LucideArrowUpRight as ArrowUpRight, LucideColumns2 as Columns2, LucideDownload as Download, LucideFlag as Flag,
  LucideGem as Gem, LucideGlobe as Globe, LucideHourglass as Hourglass, LucideInfo as Info, LucideLanguages as Languages,
  LucideMoon as Moon, LucideSearch as Search, LucideShapes as Shapes, LucideSun as Sun, LucideSunMoon as SunMoon,
  LucideSunset as Sunset, LucideX as X, type LucideIconInput,
} from '@lucide/angular';
import { Ficha } from './atlas/ficha';
import { Mundial } from './atlas/mundial';
import { Mundo } from './atlas/mundo';
import { Celebres, IndiceEpocas, IndiceTipos } from './atlas/portadas';
import { PaginaTerritorio } from './atlas/territorio';
import { Comparador, SECCIONES } from './comparador/comparador';
import { Datos } from './nucleo/datos';
import { I18n, IDIOMAS, normalizar } from './nucleo/i18n';
import { Navegacion, type Vista } from './nucleo/ruta';
import { readTheme, solarTheme, type Theme } from './nucleo/tema';

interface AvisoInstalacion extends Event { prompt(): Promise<void> }

function leerTema(): Theme {
  try { return readTheme(localStorage.getItem('maps-theme')); } catch { return 'auto'; }
}

@Component({
  selector: 'maps-app',
  imports: [Celebres, Comparador, Ficha, IndiceEpocas, IndiceTipos, LucideDynamicIcon, Mundial, Mundo, PaginaTerritorio],
  templateUrl: './app.html',
  host: {
    '(document:keydown.escape)': 'menu.set(null); cajon.set(false)',
    '(window:beforeinstallprompt)': 'guardarInstalacion($event)',
    '(window:appinstalled)': 'instalable.set(null)',
  },
})
export class App implements OnDestroy {
  readonly i18n = inject(I18n);
  readonly datos = inject(Datos);
  readonly navegacion = inject(Navegacion);
  readonly icons = { ArrowUpRight, Columns2, Download, Flag, Info, Languages, Search, X };
  readonly version = '0.2.0';
  readonly secciones = SECCIONES;
  readonly idiomas = IDIOMAS;
  readonly atlas: { vista: Vista; icono: LucideIconInput }[] = [
    { vista: 'mundo', icono: Globe }, { vista: 'epocas', icono: Hourglass }, { vista: 'tipos', icono: Shapes },
    { vista: 'celebres', icono: Gem }, { vista: 'buscar', icono: Search },
  ];
  readonly temas: { id: Theme; icono: LucideIconInput }[] = [
    { id: 'morning', icono: Sun }, { id: 'afternoon', icono: Sunset }, { id: 'night', icono: Moon }, { id: 'auto', icono: SunMoon },
  ];
  readonly comparador = viewChild(Comparador);
  private readonly acerca = viewChild.required<ElementRef<HTMLDialogElement>>('acerca');
  readonly expandido = signal(false);
  readonly cajon = signal(false);
  readonly menu = signal<'idioma' | 'tema' | null>(null);
  readonly tema = signal<Theme>(leerTema());
  private readonly temaSolar = signal(solarTheme(new Date()));
  readonly iconoTema = computed(() => this.temas.find(opcion => opcion.id === this.tema())!.icono);
  readonly errorCapas = signal(false);
  readonly instalable = signal<AvisoInstalacion | null>(null);
  readonly textoPaises = signal('');
  readonly regionActual = computed(() => {
    const { vista, valor } = this.navegacion.ruta();
    if (vista !== 'pais') return '';
    return this.datos.resumen()?.territorios[valor]?.region ?? valor;
  });
  readonly continentes = computed(() => {
    const territorios = this.datos.resumen()?.territorios ?? {};
    const buscado = normalizar(this.textoPaises().trim());
    return ['X-EU', 'X-AS', 'X-AF', 'X-NA', 'X-SA', 'X-OC', 'X-AR', 'X-AN', 'WW'].map(codigo => {
      const paises = Object.entries(territorios).filter(([, t]) => t.region === codigo)
        .map(([iso, t]) => ({ codigo: iso, nombre: this.i18n.lugar(iso), n: t.n + t.capas }))
        .filter(pais => pais.n && normalizar(pais.nombre).includes(buscado))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, this.i18n.idioma()));
      const propio = !buscado || normalizar(this.i18n.lugar(codigo)).includes(buscado)
        ? (territorios[codigo]?.n ?? 0) + (territorios[codigo]?.capas ?? 0) : 0;
      return { codigo, paises, propio, n: propio + paises.reduce((suma, pais) => suma + pais.n, 0) };
    }).filter(region => region.n);
  });
  private readonly reloj = setInterval(() => this.temaSolar.set(solarTheme(new Date())), 60_000);

  constructor() {
    effect(() => {
      const tema = this.tema();
      document.documentElement.dataset['theme'] = tema === 'auto' ? this.temaSolar() : tema;
      try { localStorage.setItem('maps-theme', tema); } catch { /* El tema dura solo esta visita. */ }
    });
    effect(() => {
      if (this.navegacion.vista() !== 'comparar') return;
      this.errorCapas.set(false);
      this.datos.capas().catch(() => this.errorCapas.set(true));
    });
    effect(() => {
      const { vista, valor } = this.navegacion.ruta();
      const nombre = vista === 'pais' ? this.i18n.lugar(valor || 'WW')
        : vista === 'tipos' && valor ? this.i18n.t('tipo.' + valor)
          : vista === 'epocas' && valor ? this.i18n.siglo(Number(valor)) : this.i18n.t('nav.' + vista);
      document.title = `${nombre} · Maps`;
    });
  }

  ngOnDestroy(): void {
    clearInterval(this.reloj);
  }

  alternarMenu(menu: 'idioma' | 'tema'): void {
    this.menu.update(actual => actual === menu ? null : menu);
  }

  buscar(evento: Event, texto: string): void {
    evento.preventDefault();
    if (texto.trim()) this.navegacion.ir('buscar', texto.trim());
  }

  abrirAcerca(): void {
    this.menu.set(null);
    this.acerca().nativeElement.showModal();
  }

  guardarInstalacion(evento: Event): void {
    evento.preventDefault();
    this.instalable.set(evento as AvisoInstalacion);
  }

  async instalar(): Promise<void> {
    await this.instalable()?.prompt();
    this.instalable.set(null);
  }
}
