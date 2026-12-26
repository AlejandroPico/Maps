import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Datos, type Pieza } from '../nucleo/datos';
import { I18n, normalizar, sigloDe } from '../nucleo/i18n';
import { Navegacion } from '../nucleo/ruta';
import { FiltroTipos } from './filtros';
import { Galeria, porSiglos } from './galeria';
import { LeerEnVoz } from './voz';

/** Listados de todo el mundo: una época, un tipo de mapa o una búsqueda. */
@Component({
  selector: 'maps-mundial',
  imports: [FiltroTipos, Galeria, LeerEnVoz],
  template: `
    <header class="pagina-cabecera">
      <p class="pagina-sobre"><a [href]="navegacion.enlace(vista())">{{ i18n.t('nav.' + vista()) }}</a></p>
      <h1>{{ titulo() }}</h1>
      <p class="pagina-dato" aria-live="polite">
        {{ i18n.t(filtradas().length === 1 ? 'comun.un_mapa' : 'comun.n_mapas', { n: filtradas().length }) }}
        @if (pendientes()) { · {{ i18n.t('mundial.leyendo', { p: progreso() }) }} }
      </p>
      @if (explicacion(); as texto) {
        <div class="prosa">@for (parrafo of texto.split('\\n'); track $index) { <p>{{ parrafo }}</p> }</div>
      }
      <div class="pagina-acciones">
        @if (explicacion(); as texto) { <maps-voz [texto]="titulo() + '. ' + texto" /> }
        <label class="accion">{{ i18n.t('comun.pais') }}
          <select #lugar [value]="pais()" (change)="navegacion.filtrar({ pais: lugar.value })">
            <option value="">{{ i18n.t('comun.todos') }}</option>
            @for (item of paises(); track item[0]) { <option [value]="item[0]" [selected]="item[0] === pais()">{{ i18n.lugar(item[0]) }} ({{ i18n.numero(item[1]) }})</option> }
          </select></label>
      </div>
      @if (vista() !== 'tipos') {
        <maps-filtro-tipos [recuento]="recuentoTipos()" [elegido]="tipo()" (cambio)="navegacion.filtrar({ tipo: $event })" />
      }
    </header>
    @if (error()) { <p class="aviso" role="alert">{{ i18n.t('comun.error') }}</p> }
    @if (!pendientes() && !filtradas().length) { <p class="aviso">{{ i18n.t('comun.sin_resultados') }}</p> }
    <div class="pagina-cuerpo">
      <nav class="indice-siglos" [attr.aria-label]="i18n.t('nav.epocas')">
        @for (seccion of secciones(); track seccion.clave) {
          <button type="button" (click)="saltar(seccion.clave)">{{ seccion.titulo }} <small>{{ i18n.numero(seccion.piezas.length) }}</small></button>
        }
      </nav>
      <maps-galeria [secciones]="secciones()" [conPais]="true" />
    </div>`,
  host: { class: 'pagina' },
})
export class Mundial {
  readonly i18n = inject(I18n);
  readonly navegacion = inject(Navegacion);
  private readonly datos = inject(Datos);
  readonly vista = computed(() => this.navegacion.ruta().vista as 'epocas' | 'tipos' | 'buscar');
  readonly valor = computed(() => this.navegacion.ruta().valor);
  readonly pais = computed(() => this.navegacion.ruta().filtros.get('pais') ?? '');
  readonly tipo = computed(() => this.vista() === 'tipos' ? this.valor() : this.navegacion.ruta().filtros.get('tipo') ?? '');
  readonly piezas = signal<Pieza[]>([]);
  readonly pendientes = signal(0);
  private readonly pedidos = signal(1);
  readonly progreso = computed(() => Math.round((1 - this.pendientes() / this.pedidos()) * 100));
  readonly error = signal(false);
  readonly titulo = computed(() => {
    const valor = this.valor();
    if (this.vista() === 'tipos') return this.i18n.t('tipo.' + valor);
    return this.vista() === 'epocas' ? this.i18n.siglo(Number(valor)) : `«${valor}»`;
  });
  readonly explicacion = computed(() => {
    const contenido = this.i18n.contenido();
    if (this.vista() === 'tipos') return contenido?.tipos[this.valor()];
    return this.vista() === 'epocas' ? contenido?.epocas[this.valor()] : undefined;
  });
  private readonly dePais = computed(() => this.piezas().filter(pieza => !this.pais() || pieza.paises.includes(this.pais())));
  readonly recuentoTipos = computed(() => {
    const cuenta: Record<string, number> = {};
    for (const pieza of this.dePais()) cuenta[pieza.tipo] = (cuenta[pieza.tipo] ?? 0) + 1;
    return cuenta;
  });
  readonly filtradas = computed(() => this.dePais().filter(pieza => !this.tipo() || pieza.tipo === this.tipo()));
  readonly paises = computed(() => {
    const cuenta = new Map<string, number>();
    for (const pieza of this.piezas()) {
      if (this.tipo() && pieza.tipo !== this.tipo()) continue;
      for (const pais of pieza.paises) cuenta.set(pais, (cuenta.get(pais) ?? 0) + 1);
    }
    return [...cuenta].sort((a, b) => this.i18n.lugar(a[0]).localeCompare(this.i18n.lugar(b[0]), this.i18n.idioma()));
  });
  readonly secciones = computed(() => {
    if (this.vista() !== 'epocas') return porSiglos(this.filtradas(), this.i18n, sigloDe);
    // Dentro de un siglo, las secciones son décadas; antes de 1500 no hay fechas tan finas.
    const grupos = new Map<number, Pieza[]>();
    for (const pieza of this.filtradas()) {
      const decada = Number(this.valor()) < 15 ? 0 : Math.floor(pieza.anio![0] / 10) * 10;
      grupos.set(decada, [...grupos.get(decada) ?? [], pieza]);
    }
    return [...grupos].map(([decada, piezas]) => ({ clave: String(decada), titulo: decada ? `${decada}–${decada + 9}` : this.titulo(), piezas }));
  });
  private turno = 0;

  constructor() {
    effect(() => {
      const vista = this.vista();
      const valor = this.valor();
      if (this.datos.resumen()) untracked(() => void this.cargar(vista, valor));
    });
  }

  saltar(clave: string): void {
    document.getElementById('s-' + clave)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private async cargar(vista: 'epocas' | 'tipos' | 'buscar', valor: string): Promise<void> {
    const turno = ++this.turno;
    const { tramos, tipos } = this.datos.resumen()!;
    const siglo = Number(valor);
    const [desde, hasta] = vista === 'epocas' ? (siglo > 0 ? [(siglo - 1) * 100 + 1, siglo * 100] : [siglo * 100, siglo * 100 + 99]) : [-9999, 9999];
    const indices = tramos.flatMap(([a, b], i) => b >= desde && a <= hasta ? [i] : []);
    const palabras = vista === 'buscar' ? normalizar(valor).split(/\s+/).filter(Boolean) : [];
    const tipo = vista === 'tipos' ? tipos.indexOf(valor) : -1;
    const partes: Pieza[][] = indices.map(() => []);
    this.piezas.set([]);
    this.error.set(false);
    this.pendientes.set(indices.length);
    this.pedidos.set(Math.max(1, indices.length));
    await Promise.all(indices.map(async (indice, orden) => {
      try {
        const filas = await this.datos.tramo(indice);
        if (turno !== this.turno) return;
        partes[orden] = filas.filter(fila => fila[2] >= desde && fila[2] <= hasta && (tipo < 0 || fila[4] === tipo)
          && (!palabras.length || this.coincide(fila[1], fila[8], fila[2], fila[5], palabras)))
          .map(fila => this.datos.piezaDeFila(fila, tipos));
        this.piezas.set(partes.flat());
      } catch {
        if (turno === this.turno) this.error.set(true);
      }
      if (turno === this.turno) this.pendientes.update(n => n - 1);
    }));
  }

  private coincide(titulo: string, autor: string, anio: number, paises: string, palabras: string[]): boolean {
    const texto = normalizar(`${titulo} ${autor} ${anio} ${paises.split(' ').map(pais => this.i18n.lugar(pais)).join(' ')}`);
    return palabras.every(palabra => texto.includes(palabra));
  }
}
