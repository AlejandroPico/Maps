import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { LucideDynamicIcon, LucideColumns2 as Columns2, LucideLayers as Layers, LucideSearch as Search } from '@lucide/angular';
import { ACTUALES } from '../comparador/catalog';
import { Datos, referencia, type Pieza } from '../nucleo/datos';
import { I18n, normalizar, sigloDe } from '../nucleo/i18n';
import { Navegacion } from '../nucleo/ruta';
import { Cronologia } from './cronologia';
import { FiltroTipos } from './filtros';
import { Galeria, porSiglos } from './galeria';

const entre = (valor: number, [a, b]: [number, number]) => valor >= a && valor <= b;

/** Página de un país, una región o el mundo: todos sus mapas en orden cronológico. */
@Component({
  selector: 'maps-territorio',
  imports: [Cronologia, FiltroTipos, Galeria, LucideDynamicIcon],
  template: `
    <header class="pagina-cabecera">
      <p class="pagina-sobre">
        @if (region(); as codigo) { <a [href]="navegacion.enlace('pais', codigo)">{{ i18n.lugar(codigo) }}</a> }
        @else { <a href="#/mundo">{{ i18n.t('nav.mundo') }}</a> }
      </p>
      <h1>{{ i18n.lugar(codigo()) }}</h1>
      <p class="pagina-dato">
        {{ i18n.t('pais.resumen', { n: escaneados(), c: capas() }) }}
        @if (extremos(); as anios) { {{ i18n.t('pais.anios', { a: i18n.anio(anios[0]), b: i18n.anio(anios[1]) }) }} }
      </p>
      <p class="pagina-acciones">
        <a class="accion" [href]="navegacion.enlace('comparar', actual())"><svg [lucideIcon]="Columns2"></svg>{{ i18n.t('pais.comparar') }}</a>
        <button type="button" class="accion" [attr.aria-pressed]="soloSuperponibles()" (click)="navegacion.filtrar({ capa: soloSuperponibles() ? null : 1 })">
          <svg [lucideIcon]="Layers"></svg>{{ i18n.t('pais.superponibles') }}</button>
        <label class="accion campo-buscar"><svg [lucideIcon]="Search"></svg>
          <input #campo type="search" [value]="texto()" [placeholder]="i18n.t('pais.buscar')" [attr.aria-label]="i18n.t('pais.buscar')" (input)="texto.set(campo.value)"></label>
      </p>
      @if (subterritorios().length) {
        <ul class="pagina-paises">
          @for (pais of subterritorios(); track pais.codigo) {
            <li><a [href]="navegacion.enlace('pais', pais.codigo)">{{ pais.nombre }} <small>{{ i18n.numero(pais.n) }}</small></a></li>
          }
        </ul>
      }
      <maps-filtro-tipos [recuento]="recuentoTipos()" [elegido]="tipo()" (cambio)="navegacion.filtrar({ tipo: $event })" />
      @if (cortes(); as lista) {
        <maps-cronologia [valores]="porPeriodo()" [cortes]="lista" [seleccion]="seleccion()" (cambio)="elegirPeriodo($event)" />
      }
    </header>
    @if (error()) { <p class="aviso" role="alert">{{ i18n.t('comun.error') }}</p> }
    @else if (cargando()) { <p class="aviso" role="status">{{ i18n.t('comun.cargando') }}</p> }
    @else if (!filtradas().length) { <p class="aviso">{{ i18n.t('comun.sin_resultados') }} <button type="button" class="text-button" (click)="limpiar()">{{ i18n.t('comun.restablecer') }}</button></p> }
    @else {
      <div class="pagina-cuerpo">
        <nav class="indice-siglos" [attr.aria-label]="i18n.t('nav.epocas')">
          @for (seccion of secciones(); track seccion.clave) {
            <button type="button" (click)="saltar(seccion.clave)">{{ seccion.titulo }} <small>{{ i18n.numero(seccion.piezas.length) }}</small></button>
          }
        </nav>
        <maps-galeria [secciones]="secciones()" />
      </div>
    }`,
  host: { class: 'pagina' },
})
export class PaginaTerritorio {
  readonly i18n = inject(I18n);
  readonly navegacion = inject(Navegacion);
  private readonly datos = inject(Datos);
  readonly Columns2 = Columns2;
  readonly Layers = Layers;
  readonly Search = Search;
  readonly codigo = computed(() => this.navegacion.ruta().valor || 'WW');
  readonly tipo = computed(() => this.navegacion.ruta().filtros.get('tipo') ?? '');
  readonly soloSuperponibles = computed(() => this.navegacion.ruta().filtros.has('capa'));
  private readonly rango = computed<[number, number] | null>(() => {
    const filtros = this.navegacion.ruta().filtros;
    if (!filtros.has('desde') && !filtros.has('hasta')) return null;
    return [Number(filtros.get('desde') ?? -9999), Number(filtros.get('hasta') ?? 9999)];
  });
  readonly texto = signal('');
  readonly piezas = signal<Pieza[]>([]);
  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly cortes = computed(() => this.datos.resumen()?.cortes);
  private readonly ficha = computed(() => this.datos.resumen()?.territorios[this.codigo()]);
  readonly region = computed(() => this.ficha()?.region ?? null);
  readonly escaneados = computed(() => this.ficha()?.n ?? 0);
  readonly capas = computed(() => this.ficha()?.capas ?? 0);
  readonly actual = computed(() => ACTUALES[this.codigo()] ?? this.piezas().find(pieza => pieza.capa?.kind === 'satellite')?.id ?? this.piezas().find(pieza => pieza.capa)?.id ?? 'world-esri');
  readonly extremos = computed<[number, number] | null>(() => {
    const anios = this.piezas().flatMap(pieza => pieza.anio ? [pieza.anio] : []);
    return anios.length ? [anios[0][0], Math.max(...anios.map(anio => anio[1]))] : null;
  });
  readonly subterritorios = computed(() => {
    const codigo = this.codigo();
    const territorios = this.datos.resumen()?.territorios;
    if (!territorios || !codigo.startsWith('X-')) return [];
    return Object.entries(territorios).filter(([, t]) => t.region === codigo)
      .map(([iso, t]) => ({ codigo: iso, nombre: this.i18n.lugar(iso), n: t.n + t.capas }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, this.i18n.idioma()));
  });
  /** Todo menos el filtro de tipo, para que cada tipo muestre su recuento real. */
  private readonly sinTipo = computed(() => {
    const rango = this.rango();
    const palabras = normalizar(this.texto()).split(/\s+/).filter(Boolean);
    const superponibles = this.soloSuperponibles();
    return this.piezas().filter(pieza => (!superponibles || pieza.superponible)
      && (!rango || (pieza.anio && entre(referencia(pieza.id, pieza.anio), rango)))
      && (!palabras.length || palabras.every(palabra => normalizar(`${pieza.titulo} ${pieza.autor} ${pieza.anio?.[0] ?? ''}`).includes(palabra))));
  });
  readonly recuentoTipos = computed(() => {
    const cuenta: Record<string, number> = {};
    for (const pieza of this.sinTipo()) cuenta[pieza.tipo] = (cuenta[pieza.tipo] ?? 0) + 1;
    return cuenta;
  });
  readonly filtradas = computed(() => this.sinTipo().filter(pieza => !this.tipo() || pieza.tipo === this.tipo()));
  readonly secciones = computed(() => porSiglos(this.filtradas(), this.i18n, sigloDe));
  readonly porPeriodo = computed(() => {
    const cortes = this.cortes() ?? [];
    const valores = cortes.map(() => 0);
    for (const pieza of this.piezas()) {
      if (!pieza.anio || (this.tipo() && pieza.tipo !== this.tipo()) || (this.soloSuperponibles() && !pieza.superponible)) continue;
      const anio = referencia(pieza.id, pieza.anio);
      let i = cortes.length - 1;
      while (i && anio < cortes[i]) i--;
      valores[i]++;
    }
    return valores;
  });
  readonly seleccion = computed<[number, number] | null>(() => {
    const rango = this.rango();
    const cortes = this.cortes();
    if (!rango || !cortes) return null;
    const a = Math.max(0, cortes.findLastIndex(corte => corte <= rango[0]));
    const b = cortes.findIndex(corte => corte > rango[1]);
    return [a, b < 0 ? cortes.length - 1 : b - 1];
  });

  constructor() {
    effect(() => {
      const codigo = this.codigo();
      if (!this.datos.resumen()) return;
      untracked(() => void this.cargar(codigo));
    });
  }

  elegirPeriodo(seleccion: [number, number] | null): void {
    const cortes = this.cortes()!;
    this.navegacion.filtrar({
      desde: seleccion ? cortes[seleccion[0]] : null,
      hasta: seleccion ? (cortes[seleccion[1] + 1] ?? 10000) - 1 : null,
    });
  }

  limpiar(): void {
    this.texto.set('');
    this.navegacion.filtrar({ tipo: null, desde: null, hasta: null, capa: null });
  }

  saltar(clave: string): void {
    document.getElementById('s-' + clave)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private async cargar(codigo: string): Promise<void> {
    this.cargando.set(true);
    this.error.set(false);
    this.texto.set('');
    try {
      const [mapas, capas] = await Promise.all([this.datos.pais(codigo), this.datos.capas()]);
      if (codigo !== this.codigo()) return;
      const piezas = [
        ...mapas.map(mapa => this.datos.piezaDeLamina(mapa, codigo)),
        ...capas.filter(capa => capa.iso === codigo).map(capa => this.datos.piezaDeCapa(capa)),
      ].sort((a, b) => (a.anio?.[0] ?? 99999) - (b.anio?.[0] ?? 99999) || (a.anio?.[1] ?? 0) - (b.anio?.[1] ?? 0));
      this.piezas.set(piezas);
    } catch {
      if (codigo === this.codigo()) this.error.set(true);
    }
    this.cargando.set(false);
  }
}
