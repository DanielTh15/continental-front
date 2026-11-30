import { Component, computed, input, output } from '@angular/core';
import { priceFrom } from './carta-source';
import { formatCop } from './money';
import { Photo } from './photo';
import { sentenceCase } from './text';
import type { CartaProduct } from './types';

/**
 * El plato destacado: tarjeta con foto arriba en el teléfono; en escritorio, una banda con el texto
 * a la izquierda y la foto a la derecha.
 */
@Component({
  selector: 'carta-featured',
  imports: [Photo],
  host: { class: 'block' },
  template: `
    <section
      aria-labelledby="destacado-nombre"
      class="flex flex-col overflow-hidden rounded-[24px] border border-line bg-surface xl:h-[420px] xl:flex-row-reverse"
    >
      <carta-photo
        class="h-[210px] xl:h-full xl:min-w-0 xl:flex-[1.1]"
        [photo]="product().photo"
        [priority]="true"
        sizes="(min-width: 75rem) 50vw, 100vw"
      />
      <div class="flex flex-col gap-2 p-5 xl:min-w-0 xl:flex-1 xl:justify-center xl:gap-4 xl:p-12">
        <p class="text-[12px] font-extrabold tracking-[0.06em] text-primary xl:text-[13px]">
          EL FAVORITO DE LA CASA
        </p>
        <h2
          id="destacado-nombre"
          class="title text-[24px] leading-[1.1] xl:text-[52px] xl:leading-[1.02]"
        >
          {{ name() }}
        </h2>
        @if (product().description; as d) {
          <p class="text-[13px] leading-relaxed text-muted xl:max-w-md xl:text-[16px]">{{ d }}</p>
        }
        <div class="mt-2 flex items-center justify-between gap-4 xl:justify-start xl:gap-6">
          <p class="text-[18px] xl:text-[24px]">
            @if (price().varies) {
              <span class="text-[13px] font-semibold text-muted">desde </span>
            }
            <span class="price">{{ money(price().cop) }}</span>
          </p>
          <button
            type="button"
            class="min-h-11 rounded-full bg-primary px-6 text-[15px] font-bold text-on-primary"
            [attr.aria-label]="'Agregar ' + name()"
            (click)="add.emit()"
          >
            Agregar
          </button>
        </div>
      </div>
    </section>
  `,
})
export class Featured {
  readonly product = input.required<CartaProduct>();
  readonly add = output();

  protected readonly name = computed(() => sentenceCase(this.product().name));
  protected readonly price = computed(() => priceFrom(this.product()));
  protected readonly money = formatCop;
}
