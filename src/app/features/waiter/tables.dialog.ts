import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { toApiError } from '../../core/api/api-error';
import type { OpenOrder, Order } from '../../core/api/types';
import { Button } from '../../ui/button';
import { DialogFrame } from '../../ui/dialog-frame';
import { OrdersApi } from './orders.service';
import { WaiterData } from './waiter-data';

export interface TablesDialogData {
  order: Order;
}

/**
 * Cambiar de mesa o unir mesas: se marcan las mesas donde queda el pedido. Una = mover; varias =
 * unir. Las ocupadas por otro pedido no se pueden elegir.
 */
@Component({
  selector: 'app-tables-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame
      title="Mesas del pedido"
      subtitle="Marca una mesa para moverlo, o varias para unirlas. La cocina ve el cambio."
    >
      @if (error()) {
        <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
          <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
        </p>
      }
      @for (z of zones(); track z.id) {
        <fieldset class="mb-4">
          <legend class="mb-2 font-bold">{{ z.name }}</legend>
          <div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
            @for (t of z.tables; track t.id) {
              <label
                class="flex min-h-12 items-center gap-2 rounded-full border-2 px-4"
                [class]="
                  picked().has(t.id)
                    ? 'border-primary bg-primary-soft font-bold'
                    : 'border-line bg-surface'
                "
                [class.opacity-60]="busyBy(t.id) !== null"
              >
                <input
                  type="checkbox"
                  class="size-5"
                  [checked]="picked().has(t.id)"
                  [disabled]="busyBy(t.id) !== null"
                  (change)="toggle(t.id)"
                />
                <span>
                  {{ t.label }}
                  @if (busyBy(t.id); as n) {
                    <span class="block text-xs">Ocupada #{{ n }}</span>
                  }
                </span>
              </label>
            }
          </div>
        </fieldset>
      }
      <div actions class="contents">
        <button appButton variant="secondary" type="button" (click)="ref.close()">Cancelar</button>
        <button
          appButton
          type="button"
          [disabled]="picked().size === 0"
          [loading]="sending()"
          (click)="save()"
        >
          {{ picked().size > 1 ? 'Unir ' + picked().size + ' mesas' : 'Guardar' }}
        </button>
      </div>
    </app-dialog-frame>
  `,
})
export class TablesDialog {
  protected readonly data = inject<TablesDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<Order>);
  private readonly api = inject(OrdersApi);
  private readonly waiter = inject(WaiterData);
  protected readonly picked = signal(new Set(this.data.order.tables.map((t) => t.id)));
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly open = signal<OpenOrder[]>([]);
  protected readonly zones = computed(() =>
    (this.waiter.data()?.zones ?? []).filter((z) => z.tables.length > 0),
  );
  private readonly occupied = computed(() => {
    const m = new Map<string, number>();
    for (const o of this.open())
      if (o.id !== this.data.order.id) for (const t of o.tables) m.set(t.id, o.number);
    return m;
  });

  constructor() {
    void this.api
      .open()
      .then((r) => this.open.set(r.orders))
      .catch(() => undefined);
  }

  protected busyBy(tableId: string): number | null {
    return this.occupied().get(tableId) ?? null;
  }

  protected toggle(id: string) {
    this.picked.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  protected async save() {
    this.sending.set(true);
    this.error.set(null);
    try {
      this.ref.close(await this.api.setTables(this.data.order.id, [...this.picked()]));
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.sending.set(false);
    }
  }
}
