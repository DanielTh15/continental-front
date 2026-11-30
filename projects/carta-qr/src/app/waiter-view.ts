import { Component, type ElementRef, input, viewChild } from '@angular/core';
import { type CartLine } from './cart';
import { lineDetails } from './cart-view';
import { formatCop } from './money';
import { sentenceCase } from './text';

/**
 * "Mostrar al mesero": el pedido en letra grande para leerlo de un vistazo, con cantidades,
 * opciones y notas. Mientras la carta no envía pedidos (Fase 8), así llega a la cocina.
 */
@Component({
  selector: 'carta-waiter-view',
  template: `
    <dialog #dialog class="screen" aria-labelledby="mesero-titulo">
      <div class="flex h-full max-h-[inherit] flex-col">
        <div class="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
          <div>
            <p class="text-[14px] text-muted">{{ restaurant() }}</p>
            <h2 id="mesero-titulo" class="title text-[28px] leading-tight">
              Pedido para el mesero
            </h2>
          </div>
        </div>
        <ul class="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-5">
          @for (l of lines(); track l.key) {
            <li class="py-4">
              <p class="title text-[24px] leading-tight">
                <span class="tabular-nums">{{ l.qty }} ×</span> {{ cap(l.product.name) }}
              </p>
              @if (details(l); as d) {
                <p class="mt-1 text-[18px] leading-snug">{{ d }}</p>
              }
              @if (l.note) {
                <p class="mt-1 text-[18px] leading-snug font-semibold">Nota: {{ l.note }}</p>
              }
            </li>
          }
        </ul>
        <div
          class="flex flex-col gap-4 border-t border-line px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <p class="flex items-baseline justify-between">
            <span class="text-[20px] font-bold">Total</span>
            <span class="title text-[32px] tabular-nums">{{ money(totalCop()) }}</span>
          </p>
          <button
            type="button"
            class="btn min-h-12 rounded-full border border-control px-5 text-[15px] font-bold"
            (click)="close()"
          >
            Volver al pedido
          </button>
        </div>
      </div>
    </dialog>
  `,
})
export class WaiterView {
  readonly lines = input.required<CartLine[]>();
  readonly totalCop = input.required<number>();
  readonly restaurant = input('');

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly cap = sentenceCase;
  protected readonly money = formatCop;
  protected readonly details = lineDetails;

  show() {
    const d = this.dialog().nativeElement;
    if (!d.open) d.showModal?.();
  }

  close() {
    this.dialog().nativeElement.close?.();
  }
}
