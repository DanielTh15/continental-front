import { Component, computed, input, output } from '@angular/core';
import { priceFrom, promoLabel } from './carta-source';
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
      @if (promo(); as label) {
        <span
          class="absolute top-2 left-2 z-10 rounded-full bg-primary px-3 py-1 text-[13px] font-extrabold text-on-primary shadow"
          >{{ label }}<span class="sr-only"> (promoción)</span></span
        >
      }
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
        <p class="mt-auto pt-2 text-[16px] xl:text-[18px]">
          @if (product().isSoldOut) {
            <span class="text-[13px] font-semibold text-muted">Agotado</span>
          } @else {
            @if (price().varies) {
              <span class="text-[12px] font-semibold text-muted">desde </span>
            }
            <span class="price">{{ money(price().cop) }}</span>
            @if (price().regular; as r) {
              <s class="ml-1 text-[13px] text-muted"
                ><span class="sr-only">antes </span>{{ money(r) }}</s
              >
            }
          }
        </p>
        @if (!product().isSoldOut) {
          <button
            type="button"
            class="btn relative z-10 mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-[17px] font-extrabold text-on-primary active:scale-[0.97]"
            [attr.aria-label]="'Agregar ' + name()"
            (click)="add.emit()"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              class="size-6"
              fill="none"
              stroke="currentColor"
              stroke-width="2.8"
              stroke-linecap="round"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Agregar
          </button>
        }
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
  protected readonly promo = computed(() => promoLabel(this.product()));
  protected readonly money = formatCop;
}
