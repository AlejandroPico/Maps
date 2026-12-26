import { Injectable, computed, signal } from '@angular/core';

export const IDIOMAS = [
  ['es', 'Español'], ['ca', 'Català'], ['en', 'English'], ['fr', 'Français'],
  ['de', 'Deutsch'], ['pt', 'Português'], ['it', 'Italiano'],
] as const;
export type Idioma = typeof IDIOMAS[number][0];
type Textos = Record<string, string>;
/** Textos largos: descripciones de tipos, épocas y mapas célebres. */
export interface Contenido {
  tipos: Record<string, string>;
  epocas: Record<string, string>;
  celebres: Record<string, { titulo: string; autor: string; fecha: string; lugar: string; texto: string }>;
}

const CLAVE = 'maps-idioma';
const ROMANOS: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

export function romano(n: number): string {
  let resto = n;
  let salida = '';
  for (const [valor, letra] of ROMANOS) while (resto >= valor) { salida += letra; resto -= valor; }
  return salida;
}

function ordinalIngles(n: number): string {
  const sufijo = n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return n + sufijo;
}

function detectar(): Idioma {
  const validos = IDIOMAS.map(([codigo]) => codigo as string);
  let guardado: string | null = null;
  try { guardado = localStorage.getItem(CLAVE); } catch { /* Sin almacenamiento se usa el idioma del sistema. */ }
  const candidatos = [guardado, ...navigator.languages].map(valor => valor?.slice(0, 2).toLowerCase());
  return (candidatos.find(valor => valor && validos.includes(valor)) ?? 'en') as Idioma;
}

async function leer<T>(ruta: string): Promise<T | null> {
  try {
    const respuesta = await fetch(new URL(ruta, document.baseURI));
    return respuesta.ok ? await respuesta.json() as T : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class I18n {
  readonly idioma = signal<Idioma>(detectar());
  private readonly textos = signal<Textos>({});
  readonly contenido = signal<Contenido | null>(null);
  private base: Textos = {};
  private baseContenido: Contenido | null = null;
  private readonly nombres = computed(() => new Intl.DisplayNames([this.idioma()], { type: 'region' }));
  private readonly formato = computed(() => new Intl.NumberFormat(this.idioma(), { useGrouping: 'always' as unknown as boolean }));

  async iniciar(): Promise<void> {
    [this.base, this.baseContenido] = await Promise.all([
      leer<Textos>('i18n/es/interfaz.json').then(valor => valor ?? {}),
      leer<Contenido>('i18n/es/contenido.json'),
    ]);
    await this.cambiar(this.idioma(), false);
  }

  async cambiar(idioma: Idioma, guardar = true): Promise<void> {
    const propio = idioma === 'es' ? this.base : await leer<Textos>(`i18n/${idioma}/interfaz.json`);
    // Los textos largos aparecen en español mientras no exista su traducción.
    const contenido = idioma === 'es' ? null : await leer<Partial<Contenido>>(`i18n/${idioma}/contenido.json`);
    const base = this.baseContenido;
    this.textos.set({ ...this.base, ...propio });
    this.contenido.set(base && {
      tipos: { ...base.tipos, ...contenido?.tipos },
      epocas: { ...base.epocas, ...contenido?.epocas },
      celebres: { ...base.celebres, ...contenido?.celebres },
    });
    this.idioma.set(idioma);
    document.documentElement.lang = idioma;
    if (guardar) {
      try { localStorage.setItem(CLAVE, idioma); } catch { /* La elección dura solo esta visita. */ }
    }
  }

  t(clave: string, datos: Record<string, string | number> = {}): string {
    const texto = this.textos()[clave] ?? clave;
    return texto.replace(/\{(\w+)\}/g, (_, nombre: string) => {
      const valor = datos[nombre];
      return typeof valor === 'number' ? this.numero(valor) : valor ?? '';
    });
  }

  numero(valor: number): string {
    return this.formato().format(valor);
  }

  /** Nombre de un país (código ISO), de una región (X-…) o del mundo (WW). */
  lugar(codigo: string): string {
    if (codigo === 'WW' || codigo.startsWith('X-')) return this.t('region.' + codigo);
    try { return this.nombres().of(codigo) ?? codigo; } catch { return codigo; }
  }

  siglo(n: number): string {
    const valor = Math.abs(n);
    const nombre = this.t('fecha.siglo', { r: romano(valor), o: ordinalIngles(valor), n: String(valor) });
    return n < 0 ? this.t('fecha.ac', { x: nombre }) : nombre;
  }

  anio(n: number): string {
    return n < 0 ? this.t('fecha.ac', { x: String(-n) }) : String(n);
  }

  /** Fecha legible de un mapa: año, intervalo o siglo. */
  fecha([desde, hasta]: readonly [number, number], aproximada = false): string {
    if (desde === hasta) return aproximada ? this.t('fecha.hacia', { x: this.anio(desde) }) : this.anio(desde);
    if (hasta - desde === 99 && (desde - 1) % 100 === 0) return this.siglo((desde - 1) / 100 + 1);
    if (desde < 0) return this.t('fecha.ac', { x: `${-desde}–${hasta < 0 ? -hasta : hasta}` });
    return `${desde}–${hasta}`;
  }
}

/** Siglo de un año; los siglos antes de Cristo son negativos. */
export function sigloDe(anio: number): number {
  return anio > 0 ? Math.floor((anio - 1) / 100) + 1 : Math.floor(anio / 100);
}

export function normalizar(valor: string): string {
  return valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
}
