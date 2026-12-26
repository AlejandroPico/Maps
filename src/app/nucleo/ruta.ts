import { Injectable, computed, signal } from '@angular/core';

export type Vista = 'mundo' | 'pais' | 'epocas' | 'tipos' | 'celebres' | 'buscar' | 'comparar';
export interface Ruta {
  vista: Vista;
  /** País, siglo, tipo, mapa célebre, texto buscado o capa, según la vista. */
  valor: string;
  filtros: URLSearchParams;
}
export interface FichaAbierta { pais: string; id: string }

const VISTAS: Record<string, Vista> = {
  mundo: 'mundo', pais: 'pais', epoca: 'epocas', tipo: 'tipos', celebres: 'celebres', buscar: 'buscar', comparar: 'comparar',
};
const PREFIJOS: Record<Vista, string> = {
  mundo: 'mundo', pais: 'pais', epocas: 'epoca', tipos: 'tipo', celebres: 'celebres', buscar: 'buscar', comparar: 'comparar',
};

function descifrar(hash: string): { ruta?: Ruta; ficha?: FichaAbierta } {
  const texto = hash.replace(/^#/, '');
  // Los enlaces compartidos del comparador guardan la cámara directamente en el hash.
  if (/(^|&)(lng|maps)=/.test(texto)) return { ruta: { vista: 'comparar', valor: '', filtros: new URLSearchParams() } };
  const [camino, consulta = ''] = texto.replace(/^\//, '').split('?');
  const [inicio = '', ...resto] = camino.split('/').map(parte => {
    try { return decodeURIComponent(parte); } catch { return parte; }
  });
  const filtros = new URLSearchParams(consulta);
  if (inicio === 'mapa' && resto.length >= 2) return { ficha: { pais: resto[0], id: resto[1] } };
  return { ruta: { vista: VISTAS[inicio] ?? 'mundo', valor: resto.join('/'), filtros } };
}

@Injectable({ providedIn: 'root' })
export class Navegacion {
  private readonly inicial = descifrar(location.hash);
  readonly ruta = signal<Ruta>(this.inicial.ruta ?? {
    vista: 'pais', valor: this.inicial.ficha?.pais ?? 'WW', filtros: new URLSearchParams(),
  });
  readonly ficha = signal<FichaAbierta | null>(this.inicial.ficha ?? null);
  /** Lista de la que procede la ficha abierta, para pasar al mapa anterior o siguiente. */
  readonly secuencia = signal<FichaAbierta[]>([]);
  readonly vista = computed(() => this.ruta().vista);
  private hashBase = this.inicial.ruta ? location.hash || '#/mundo' : this.enlace('pais', this.inicial.ficha?.pais ?? 'WW');

  constructor() {
    addEventListener('hashchange', () => {
      const { ruta, ficha } = descifrar(location.hash);
      this.ficha.set(ficha ?? null);
      if (ruta && location.hash !== this.hashBase) {
        this.hashBase = location.hash;
        this.ruta.set(ruta);
      }
    });
  }

  enlace(vista: Vista, valor = '', filtros?: Record<string, string | number | null | undefined>): string {
    const consulta = new URLSearchParams();
    for (const [clave, dato] of Object.entries(filtros ?? {})) if (dato !== null && dato !== undefined && dato !== '') consulta.set(clave, String(dato));
    const cola = consulta.toString();
    return `#/${PREFIJOS[vista]}${valor ? '/' + encodeURIComponent(valor) : ''}${cola ? '?' + cola : ''}`;
  }

  ir(vista: Vista, valor = '', filtros?: Record<string, string | number | null | undefined>): void {
    location.hash = this.enlace(vista, valor, filtros);
  }

  /** Cambia los filtros de la vista actual sin añadir una entrada al historial. */
  filtrar(cambios: Record<string, string | number | null>): void {
    const actual = this.ruta();
    const filtros = { ...Object.fromEntries(actual.filtros), ...cambios };
    const hash = this.enlace(actual.vista, actual.valor, filtros);
    history.replaceState(history.state, '', hash);
    this.hashBase = hash;
    this.ruta.set(descifrar(hash).ruta!);
  }

  abrirFicha(ficha: FichaAbierta, secuencia?: FichaAbierta[]): void {
    if (secuencia) this.secuencia.set(secuencia);
    const hash = `#/mapa/${ficha.pais}/${ficha.id}`;
    if (this.ficha()) {
      history.replaceState(history.state, '', hash);
      this.ficha.set(ficha);
    } else {
      location.hash = hash;
    }
  }

  cerrarFicha(): void {
    history.replaceState(history.state, '', this.hashBase);
    this.ficha.set(null);
  }
}
