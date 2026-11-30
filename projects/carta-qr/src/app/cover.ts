import { Component, computed, input, output } from '@angular/core';
import { coverPhoto, priceFrom } from './carta-source';
import { formatCop } from './money';
import { categoryIcon } from './photo';
import { initials, sentenceCase } from './text';
import type { CartaProduct, PublicCarta } from './types';

/**
 * La portada: lo primero que ve el cliente es comida. La foto de portada del restaurante o, si no
 * tiene, la de uno de sus platos (con un atajo para verlo). Sin ninguna foto, el rojo de la marca
 * con los dibujos de sus categorías. Encima, el logo (o uno provisional con sus iniciales) y el
 * nombre en grande.
 */
@Component({
  selector: 'carta-cover',
  host: { class: 'block' },
  template: `
    <header class="relative xl:pt-6">
      <div
        class="relative h-[min(58svh,32rem)] overflow-hidden rounded-b-[2.5rem] bg-primary sm:h-[min(60svh,36rem)] xl:h-[28rem] xl:rounded-[2.5rem]"
      >
        @if (cover(); as c) {
          <img
            [src]="c.photo.large"
            [attr.srcset]="c.photo.small + ' 480w, ' + c.photo.large + ' 1200w'"
            sizes="(min-width: 75rem) 60vw, 100vw"
            fetchpriority="high"
            decoding="async"
            width="1200"
            height="900"
            alt=""
            class="size-full object-cover"
          />
        } @else {
          <div
            aria-hidden="true"
            class="grid size-full grid-cols-4 place-items-center gap-6 p-8 text-on-primary opacity-25 sm:grid-cols-6"
          >
            @for (icon of icons(); track $index) {
              <svg
                viewBox="0 0 24 24"
                class="w-full max-w-20"
                [style.rotate.deg]="($index % 3) * 8 - 8"
              >
                <use [attr.href]="'iconos.svg#' + icon" />
              </svg>
            }
          </div>
        }

        <div class="absolute top-4 left-4 sm:top-6 sm:left-6">
          @if (carta().restaurant.logo; as logo) {
            <img
              [src]="logo.small"
              width="192"
              height="192"
              [alt]="'Logo de ' + carta().restaurant.name"
              class="size-16 rounded-full bg-surface object-contain p-1.5 shadow-[0_6px_18px_-8px_var(--color-text)] sm:size-20"
            />
          } @else {
            <span
              class="display grid size-16 place-items-center rounded-full bg-tag text-2xl text-on-tag shadow-[0_6px_18px_-8px_var(--color-text)] ring-4 ring-surface sm:size-20 sm:text-3xl"
              aria-hidden="true"
              >{{ monogram() }}</span
            >
          }
        </div>
      </div>

      <div
        class="relative mx-4 -mt-20 flex flex-col gap-3 rounded-[2rem] bg-surface p-6 shadow-[0_18px_40px_-28px_var(--color-text)] sm:mx-8 sm:-mt-24 sm:p-8 xl:absolute xl:bottom-6 xl:left-6 xl:mx-0 xl:mt-0 xl:max-w-lg"
      >
        <h1 class="display text-4xl text-balance sm:text-5xl">{{ carta().restaurant.name }}</h1>
        <p class="leading-relaxed text-muted">
          Mira la carta, arma tu pedido y muéstraselo al mesero.
        </p>
        @if (featured(); as f) {
          <button
            type="button"
            class="mt-1 flex min-h-12 items-center gap-3 self-start rounded-full bg-surface-muted py-1.5 pr-2 pl-4 text-left font-semibold"
            (click)="open.emit(f)"
          >
            <span>En la foto: {{ featuredName() }} </span>
            <span class="price-tag">{{ featuredPrice() }}</span>
          </button>
        }
      </div>
    </header>
  `,
})
export class Cover {
  readonly carta = input.required<PublicCarta>();
  readonly open = output<CartaProduct>();

  protected readonly cover = computed(() => coverPhoto(this.carta()));
  protected readonly featured = computed(() => this.cover()?.product ?? null);
  protected readonly featuredName = computed(() => sentenceCase(this.featured()?.name ?? ''));
  protected readonly featuredPrice = computed(() => {
    const f = this.featured();
    return f ? formatCop(priceFrom(f).cop) : '';
  });
  protected readonly monogram = computed(() => initials(this.carta().restaurant.name));
  /** Los dibujos de las categorías, repetidos para llenar la portada sin foto. */
  protected readonly icons = computed(() => {
    const own = [...new Set(this.carta().categories.map((c) => categoryIcon(c.name)))];
    const base = own.length ? own : ['plato'];
    return Array.from({ length: 12 }, (_, i) => base[i % base.length]!);
  });
}
