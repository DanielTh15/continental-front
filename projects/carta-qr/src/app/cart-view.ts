import { Component, input, output, signal } from '@angular/core';
import { type CartLine, MAX_QTY } from './cart';
import { formatCop } from './money';
import { sentenceCase } from './text';

/**
 * El pedido: lo que el cliente va armando, con cantidades y total. Aún no se envía: el botón final
 * avisa que pronto se podrá pedir desde la mesa (Fase 8) y, mientras tanto, sirve para mostrárselo
 * al mesero.
 */
@Component({
  selector: 'carta-cart-view',
  host: { class: 'flex min-h-0 flex-col' },
  template: `
    <div class="flex items-center gap-2 px-5 pt-5 pb-3">
      <h2 [id]="headingId()" class="display flex-1 text-2xl">Tu pedido</h2>
      @if (lines().length) {
        <button
          type="button"
          class="min-h-11 px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline"
          (click)="clear.emit()"
        >
          Vaciar
        </button>
      }
      <ng-content />
    </div>

    @if (lines().length === 0) {
      <p class="px-5 pb-6 leading-relaxed text-muted">
        Aún no has elegido nada. Toca un plato para ver sus opciones y agregarlo.
      </p>
    } @else {
      <ul class="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-5">
        @for (l of lines(); track l.key) {
          <li class="flex flex-col gap-2 py-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="leading-tight font-bold">{{ cap(l.product.name) }}</p>
                @if (details(l); as d) {
                  <p class="mt-0.5 text-sm leading-snug text-muted">{{ d }}</p>
                }
              </div>
              <p class="shrink-0 font-bold tabular-nums">{{ money(l.totalCop) }}</p>
            </div>
            <div
              class="flex items-center gap-1 self-start rounded-full bg-surface-muted"
              role="group"
              [attr.aria-label]="'Cantidad de ' + cap(l.product.name)"
            >
              <button
                type="button"
                class="grid size-11 place-items-center rounded-full text-lg font-bold"
                [attr.aria-label]="l.qty === 1 ? 'Quitar' : 'Uno menos'"
                (click)="qty.emit({ key: l.key, qty: l.qty - 1 })"
              >
                @if (l.qty === 1) {
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    class="size-4.5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path
                      d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"
                    />
                  </svg>
                } @else {
                  −
                }
              </button>
              <span class="w-6 text-center font-bold tabular-nums">{{ l.qty }}</span>
              <button
                type="button"
                class="grid size-11 place-items-center rounded-full text-lg font-bold disabled:text-muted"
                aria-label="Uno más"
                [disabled]="l.qty >= maxQty"
                (click)="qty.emit({ key: l.key, qty: l.qty + 1 })"
              >
                +
              </button>
            </div>
          </li>
        }
      </ul>

      <div
        class="flex flex-col gap-3 border-t border-line px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <p class="flex items-baseline justify-between text-lg">
          <span class="font-semibold">Total</span>
          <span class="price-tag text-2xl">{{ money(totalCop()) }}</span>
        </p>
        <button
          type="button"
          class="min-h-14 rounded-full bg-primary px-5 text-lg font-bold text-on-primary active:scale-[0.98] motion-safe:transition-transform"
          [attr.aria-describedby]="noticeId()"
          (click)="notice.set(true)"
        >
          Hacer el pedido
        </button>
        <p [id]="noticeId()" class="text-center text-sm leading-snug" aria-live="polite">
          @if (notice()) {
            <span class="block rounded-2xl bg-surface-muted p-3 text-base">
              <strong class="block">Pronto podrás pedir desde tu mesa.</strong>
              Por ahora, muéstrale esta pantalla al mesero.
            </span>
          }
        </p>
      </div>
    }
  `,
})
export class CartView {
  readonly lines = input.required<CartLine[]>();
  readonly totalCop = input.required<number>();
  /** Hay dos vistas del pedido (panel y hoja): cada una con sus propios ids. */
  readonly idPrefix = input('pedido');
  readonly qty = output<{ key: string; qty: number }>();
  readonly clear = output();

  protected readonly notice = signal(false);
  protected readonly maxQty = MAX_QTY;
  protected readonly cap = sentenceCase;
  protected readonly money = formatCop;

  protected headingId() {
    return `${this.idPrefix()}-titulo`;
  }

  protected noticeId() {
    return `${this.idPrefix()}-aviso`;
  }

  /** "Grande. Queso, Tocineta": tamaño (si hay más de uno) y adicionales. */
  protected details(l: CartLine): string {
    const parts: string[] = [];
    if (l.product.variants.length > 1) parts.push(sentenceCase(l.variant.name));
    if (l.modifiers.length) parts.push(l.modifiers.map((m) => sentenceCase(m.name)).join(', '));
    return parts.join('. ');
  }
}
