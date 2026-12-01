import { Component, input, output } from '@angular/core';

/**
 * Subir / bajar un elemento en su lista (con teclado y lector de pantalla, sin arrastrar).
 * Flechas en SVG con el color del texto: los caracteres ↑↓ salen como emoji de colores en Windows.
 */
@Component({
  selector: 'app-move-buttons',
  template: `
    <span class="inline-flex gap-1">
      <button
        type="button"
        class="min-h-13 min-w-11 rounded-xl border border-line bg-surface text-text hover:bg-surface-muted disabled:opacity-40"
        [disabled]="index() === 0 || busy()"
        [attr.aria-label]="'Subir ' + name()"
        (click)="moved.emit(-1)"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          class="mx-auto size-5"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
      <button
        type="button"
        class="min-h-13 min-w-11 rounded-xl border border-line bg-surface text-text hover:bg-surface-muted disabled:opacity-40"
        [disabled]="index() === count() - 1 || busy()"
        [attr.aria-label]="'Bajar ' + name()"
        (click)="moved.emit(1)"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          class="mx-auto size-5"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M12 5v14M5 12l7 7 7-7" />
        </svg>
      </button>
    </span>
  `,
})
export class MoveButtons {
  readonly index = input.required<number>();
  readonly count = input.required<number>();
  readonly name = input.required<string>();
  readonly busy = input(false);
  readonly moved = output<-1 | 1>();
}
