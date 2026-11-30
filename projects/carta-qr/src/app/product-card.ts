import { Component, computed, input, output } from '@angular/core';
import { priceFrom } from './carta-source';
import { formatCop } from './money';
import { Photo } from './photo';
import { sentenceCase } from './text';
import type { CartaProduct } from './types';

/**
 * Un plato en la cuadrícula: foto, nombre, descripción de dos líneas, precio y "+". Toda la tarjeta
 * abre el detalle (el nombre es el botón y su área cubre la tarjeta); el "+" agrega.
 */
@Component({
  selector: 'carta-product-card',
  imports: [Photo],
  host: { class: 'block' },
  template: `
    <article
      class="card relative flex h-full flex-col overflow-hidden rounded-[20px] border border-line bg-surface xl:rounded-[22px]"
    >
      <carta-photo class="card-photo h-[140px] xl:h-[160px]" [photo]="product().photo" />
      <div class="flex flex-1 flex-col gap-1 p-3 xl:p-4">
        <h3 class="title text-[15px] leading-snug xl:text-[17px]">
          <button
            type="button"
            class="text-left after:absolute after:inset-0 after:rounded-[inherit] after:content-['']"
            (click)="open.emit()"
          >
            {{ name() }}
          </button>
        </h3>
        @if (product().description; as d) {
          <p class="line-clamp-2 text-[12px] leading-snug text-muted xl:text-[13px]">{{ d }}</p>
        }
        <div class="mt-auto flex items-center justify-between gap-2 pt-2">
          <p class="text-[16px] xl:text-[18px]">
            @if (product().isSoldOut) {
              <span class="text-[13px] font-semibold text-muted">Agotado</span>
            } @else {
              @if (price().varies) {
                <span class="text-[12px] font-semibold text-muted">desde </span>
              }
              <span class="price">{{ money(price().cop) }}</span>
            }
          </p>
          @if (!product().isSoldOut) {
            <button
              type="button"
              class="btn relative z-10 grid size-11 shrink-0 place-items-center rounded-full bg-ink text-on-ink"
              [attr.aria-label]="'Agregar ' + name()"
              (click)="add.emit()"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                class="size-5"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          }
        </div>
      </div>
    </article>
  `,
})
export class ProductCard {
  readonly product = input.required<CartaProduct>();
  readonly open = output();
  readonly add = output();

  protected readonly name = computed(() => sentenceCase(this.product().name));
  protected readonly price = computed(() => priceFrom(this.product()));
  protected readonly money = formatCop;
}
