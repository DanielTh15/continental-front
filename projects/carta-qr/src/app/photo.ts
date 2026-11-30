import { Component, computed, input } from '@angular/core';
import type { ImageUrls } from './types';

/** Ícono de respaldo según la categoría (dibujos en public/iconos.svg). */
const ICONS: [RegExp, string][] = [
  [/perro/, 'perro'],
  [/hambur/, 'hamburguesa'],
  [/jugo|limonada|batido/, 'jugo'],
  [/bebida|gaseosa|refresco/, 'bebida'],
  [/maicito|maiz|mazorca/, 'maiz'],
  [/salchipapa|papa/, 'papas'],
  [/patacon/, 'patacon'],
  [/chuzo|pincho/, 'chuzo'],
  [/picada/, 'picada'],
  [/carne|lomito|pechuga|parrilla/, 'carne'],
  [/suizo|salchicha|chorizo/, 'salchicha'],
];

export function categoryIcon(categoryName: string): string {
  const name = categoryName
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
  return ICONS.find(([re]) => re.test(name))?.[1] ?? 'plato';
}

/**
 * Foto de un producto (o de la portada), liviana y diferida: el navegador elige la versión
 * pequeña (480 px) o grande (1200 px) según el espacio. Sin foto, un respaldo con el color de su
 * categoría y un dibujo de lo que es.
 */
@Component({
  selector: 'carta-photo',
  host: { class: 'block overflow-hidden' },
  template: `
    @if (photo(); as p) {
      <img
        [src]="p.small"
        [attr.srcset]="p.small + ' 480w, ' + p.large + ' 1200w'"
        [attr.sizes]="sizes()"
        [attr.loading]="priority() ? 'eager' : 'lazy'"
        [attr.fetchpriority]="priority() ? 'high' : null"
        decoding="async"
        width="1200"
        height="900"
        alt=""
        class="size-full object-cover"
      />
    } @else {
      <span
        class="grid size-full place-items-center bg-[color-mix(in_oklab,var(--cat)_16%,var(--color-surface))] text-[color-mix(in_oklab,var(--cat)_75%,var(--color-text))]"
        [style.--cat]="color()"
      >
        <svg aria-hidden="true" class="w-[38%] max-w-28" viewBox="0 0 24 24">
          <use [attr.href]="'iconos.svg#' + icon()" />
        </svg>
      </span>
    }
  `,
})
export class Photo {
  readonly photo = input<ImageUrls | null>(null);
  /** Color de la categoría (dato del restaurante) para el respaldo. */
  readonly color = input('');
  readonly category = input('');
  /** La foto de la portada se pide primero; las demás, al acercarse a la pantalla. */
  readonly priority = input(false);
  readonly sizes = input('(min-width: 75rem) 22rem, (min-width: 48rem) 45vw, 50vw');

  protected readonly icon = computed(() => categoryIcon(this.category()));
}
