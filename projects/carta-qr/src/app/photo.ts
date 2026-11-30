import { Component, input } from '@angular/core';
import type { ImageUrls } from './types';

/**
 * Foto de un plato, liviana y diferida: el navegador elige la versión pequeña (480 px) o grande
 * (1200 px) según el espacio. Sin foto, un recuadro con un ícono de cámara (sin texto).
 */
@Component({
  selector: 'carta-photo',
  host: { class: 'block overflow-hidden bg-placeholder' },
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
      <span class="grid size-full place-items-center text-muted">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          class="size-7"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path
            d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.4-2h6.2L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"
          />
          <circle cx="12" cy="12.8" r="3.3" />
        </svg>
      </span>
    }
  `,
})
export class Photo {
  readonly photo = input<ImageUrls | null>(null);
  /** El plato destacado se pide primero; los demás, al acercarse a la pantalla. */
  readonly priority = input(false);
  readonly sizes = input('(min-width: 75rem) 16rem, (min-width: 48rem) 33vw, 50vw');
}
