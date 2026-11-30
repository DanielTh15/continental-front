import { Component, computed, input, output } from '@angular/core';
import { type CartLine, MAX_QTY } from './cart';
import { formatCop } from './money';
import { Photo } from './photo';
import { sentenceCase } from './text';

/** "Doble. Queso, Tocineta": tamaño (si hay más de uno) y adicionales. */
export function lineDetails(l: CartLine): string {
  const parts: string[] = [];
  if (l.product.variants.length > 1) parts.push(sentenceCase(l.variant.name));
  if (l.modifiers.length) parts.push(l.modifiers.map((m) => sentenceCase(m.name)).join(', '));
  return parts.join('. ');
}

/**
 * El pedido: filas con miniatura, nombre, detalle o nota, cantidad y total; el total, el aviso y
 * "Mostrar al mesero". Aún no se envía (Fase 8). Se usa en la pantalla del pedido (teléfono) y en
 * el panel (tableta y escritorio); el contenido proyectado va al lado del título (botón volver).
 */
@Component({
  selector: 'carta-cart-view',
  imports: [Photo],
  host: { class: 'flex min-h-0 flex-col' },
  template: `
    <div class="flex items-center gap-3 px-5 pt-4 pb-3">
      <ng-content />
      <div class="min-w-0 flex-1">
        <h2 [id]="headingId()" class="title text-[22px] leading-tight">Tu pedido</h2>
        <p class="text-[13px] text-muted">{{ countText() }}</p>
      </div>
    </div>

    @if (lines().length === 0) {
      <p class="px-5 pb-6 text-[14px] leading-relaxed text-muted">
        Aún no has elegido nada. Toca un plato para verlo o el botón + para agregarlo.
      </p>
    } @else {
      <ul class="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-5">
        @for (l of lines(); track l.key) {
          <li class="flex gap-3 py-3">
            <carta-photo
              class="size-14 shrink-0 rounded-[14px]"
              [photo]="l.product.photo"
              sizes="56px"
            />
            <div class="flex min-w-0 flex-1 flex-col gap-2">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-[15px] leading-tight font-bold">{{ cap(l.product.name) }}</p>
                  @if (details(l); as d) {
                    <p class="mt-0.5 text-[12px] leading-snug text-muted">{{ d }}</p>
                  }
                  @if (l.note) {
                    <p class="mt-0.5 text-[12px] leading-snug text-muted">Nota: {{ l.note }}</p>
                  }
                </div>
                <p class="price shrink-0 text-[15px]">{{ money(l.totalCop) }}</p>
              </div>
              <div
                class="flex items-center self-start rounded-full border border-control"
                role="group"
                [attr.aria-label]="'Cantidad de ' + cap(l.product.name)"
              >
                <button
                  type="button"
                  class="btn grid size-11 place-items-center rounded-full text-[18px] font-bold"
                  [attr.aria-label]="l.qty === 1 ? 'Quitar' : 'Uno menos'"
                  (click)="qty.emit({ key: l.key, qty: l.qty - 1 })"
                >
                  −
                </button>
                <span class="w-6 text-center text-[15px] font-bold tabular-nums">{{ l.qty }}</span>
                <button
                  type="button"
                  class="btn grid size-11 place-items-center rounded-full text-[18px] font-bold disabled:text-muted"
                  aria-label="Uno más"
                  [disabled]="l.qty >= maxQty"
                  (click)="qty.emit({ key: l.key, qty: l.qty + 1 })"
                >
                  +
                </button>
              </div>
            </div>
          </li>
        }
      </ul>

      <div
        class="flex flex-col gap-4 border-t border-line px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <p class="flex items-baseline justify-between">
          <span class="text-[16px] font-bold">Total</span>
          <span class="title text-[28px] tabular-nums">{{ money(totalCop()) }}</span>
        </p>
        <p class="rounded-[16px] bg-surface p-4 text-[13px] leading-relaxed text-notice">
          <strong class="font-bold">Pronto podrás pedir desde tu mesa.</strong>
          Por ahora, muéstrale esta pantalla al mesero.
        </p>
        <button
          type="button"
          class="btn min-h-12 rounded-full bg-ink px-5 text-[15px] font-bold text-on-ink"
          (click)="showWaiter.emit()"
        >
          Mostrar al mesero
        </button>
      </div>
    }
  `,
})
export class CartView {
  readonly lines = input.required<CartLine[]>();
  readonly totalCop = input.required<number>();
  readonly count = input.required<number>();
  /** Hay dos vistas del pedido (pantalla y panel): cada una con sus propios ids. */
  readonly idPrefix = input('pedido');
  readonly qty = output<{ key: string; qty: number }>();
  readonly showWaiter = output();

  protected readonly maxQty = MAX_QTY;
  protected readonly cap = sentenceCase;
  protected readonly money = formatCop;
  protected readonly details = lineDetails;
  protected readonly countText = computed(() =>
    this.count() === 1 ? '1 producto' : `${this.count()} productos`,
  );

  protected headingId() {
    return `${this.idPrefix()}-titulo`;
  }
}
