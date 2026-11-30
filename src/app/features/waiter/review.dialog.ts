import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { toApiError } from '../../core/api/api-error';
import { formatCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { DialogFrame } from '../../ui/dialog-frame';
import { INPUT_CLASS } from '../../ui/field';
import { OrderDraft, unitPrice } from './orders.service';

export interface ReviewDialogData {
  title: string;
  /** Envía el borrador; si falla, el error se queda en el diálogo para reintentar. */
  send: () => Promise<void>;
}

/** Revisar lo armado (cantidades, nombre si es para llevar) y mandarlo a cocina. */
@Component({
  selector: 'app-review-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame [title]="data.title" subtitle="Revisa antes de enviar a cocina">
      @if (error()) {
        <p class="mb-4 rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
          <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
        </p>
      }
      @if (draft.target()?.kind === 'llevar') {
        <div class="mb-4">
          <label for="pedido-cliente" class="mb-1 block font-bold">Nombre del cliente</label>
          <input
            id="pedido-cliente"
            type="text"
            maxlength="80"
            [class]="inputClass"
            placeholder="Para llamarlo cuando esté listo"
            [value]="draft.customerName()"
            (input)="draft.customerName.set($any($event.target).value)"
          />
        </div>
      }
      <ul class="flex flex-col divide-y divide-line">
        @for (l of draft.lines(); track l.key) {
          <li class="flex items-start justify-between gap-3 py-3">
            <div>
              <p class="font-bold">
                {{ l.product.name
                }}{{ l.product.variants.length > 1 ? ' · ' + l.variant.name : '' }}
              </p>
              @if (l.modifiers.length) {
                <p class="text-sm text-muted">+ {{ names(l.modifiers) }}</p>
              }
              @if (l.notes) {
                <p class="text-sm">Nota: {{ l.notes }}</p>
              }
              <p class="text-sm text-muted tabular-nums">{{ money(l.qty * unit(l)) }}</p>
            </div>
            <div
              class="flex shrink-0 items-center gap-1"
              role="group"
              [attr.aria-label]="'Cantidad de ' + l.product.name"
            >
              <button
                appButton
                variant="secondary"
                type="button"
                [attr.aria-label]="l.qty === 1 ? 'Quitar ' + l.product.name : 'Uno menos'"
                (click)="draft.setQty(l.key, l.qty - 1)"
              >
                {{ l.qty === 1 ? '🗑' : '−' }}
              </button>
              <span class="min-w-7 text-center font-bold tabular-nums">{{ l.qty }}</span>
              <button
                appButton
                variant="secondary"
                type="button"
                aria-label="Uno más"
                (click)="draft.setQty(l.key, l.qty + 1)"
              >
                +
              </button>
            </div>
          </li>
        } @empty {
          <li class="py-4 text-muted">No quedan platos en el pedido.</li>
        }
      </ul>
      <p class="mt-3 flex justify-between text-lg font-bold tabular-nums">
        <span>Total</span><span>{{ money(draft.total()) }}</span>
      </p>
      <div actions class="contents">
        <button appButton variant="secondary" type="button" (click)="ref.close()">
          Seguir agregando
        </button>
        <button
          appButton
          type="button"
          [loading]="sending()"
          [disabled]="draft.count() === 0"
          (click)="send()"
        >
          {{ error() ? 'Reintentar envío' : 'Enviar a cocina' }}
        </button>
      </div>
    </app-dialog-frame>
  `,
})
export class ReviewDialog {
  protected readonly data = inject<ReviewDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<boolean>);
  protected readonly draft = inject(OrderDraft);
  protected readonly money = formatCop;
  protected readonly unit = unitPrice;
  protected readonly inputClass = INPUT_CLASS;
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected names(ms: { name: string }[]) {
    return ms.map((m) => m.name).join(', ');
  }

  protected async send() {
    this.sending.set(true);
    this.error.set(null);
    try {
      await this.data.send();
      this.ref.close(true);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : toApiError(e).message);
    } finally {
      this.sending.set(false);
    }
  }
}
