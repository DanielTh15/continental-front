import { Component, computed, input, output } from '@angular/core';
import { priceFrom } from './carta-source';
import { formatCop } from './money';
import { Photo } from './photo';
import { sentenceCase } from './text';
import type { CartaCategory, CartaProduct } from './types';

/** Un plato en la cuadrícula: foto grande, nombre, descripción corta y la etiqueta de precio. */
@Component({
  selector: 'carta-product-card',
  imports: [Photo],
  host: { class: 'block' },
  template: `
    <button
      type="button"
      class="group flex size-full flex-col overflow-hidden rounded-3xl bg-surface text-left shadow-[0_1px_0_var(--color-line),0_10px_24px_-18px_var(--color-text)]"
      (click)="open.emit()"
    >
      <span class="relative block">
        <carta-photo
          class="aspect-[4/3] transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
          [photo]="product().photo"
          [color]="category().color"
          [category]="category().name"
        />
        @if (product().isSoldOut) {
          <span
            class="absolute top-3 left-3 rounded-full bg-surface px-3 py-1 text-sm font-semibold text-text"
            ><span class="sr-only">, </span>Agotado</span
          >
        }
      </span>
      <span class="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <span class="block text-base leading-tight font-bold text-balance sm:text-lg">{{
          name()
        }}</span>
        @if (product().description; as d) {
          <span class="line-clamp-2 text-sm leading-snug text-muted">{{ d }}</span>
        }
        <span class="mt-auto block pt-1.5">
          @if (price().varies) {
            <span class="text-sm text-muted">desde </span>
          }
          <span class="price-tag text-lg">{{ priceText() }}</span>
        </span>
      </span>
    </button>
  `,
})
export class ProductCard {
  readonly product = input.required<CartaProduct>();
  readonly category = input.required<CartaCategory>();
  readonly open = output();

  protected readonly name = computed(() => sentenceCase(this.product().name));
  protected readonly price = computed(() => priceFrom(this.product()));
  protected readonly priceText = computed(() => formatCop(this.price().cop));
}
