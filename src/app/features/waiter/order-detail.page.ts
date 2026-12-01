import { RealtimeService } from '../../core/realtime/realtime.service';
import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import type { LineStatus, Order, OrderLine } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { DIALOG_CONFIG } from '../../ui/dialog-frame';
import { EmptyState } from '../../ui/empty-state';
import { ReasonDialog, type ReasonDialogData } from '../../ui/reason-dialog';
import { StatusBadge, type StatusTone } from '../../ui/status-badge';
import { ToastService } from '../../ui/toast';
import { TablesDialog, type TablesDialogData } from './tables.dialog';
import { modifiersLabel, ORDER_POLL_MS, OrdersApi, showVariant } from './orders.service';

const STATUS: Record<LineStatus, { label: string; tone: StatusTone }> = {
  PENDIENTE: { label: 'En cola', tone: 'off' },
  PREPARANDO: { label: 'Preparando', tone: 'pending' },
  LISTO: { label: 'Listo para llevar', tone: 'ok' },
  ENTREGADO: { label: 'Entregado', tone: 'off' },
  ANULADO: { label: 'Anulado', tone: 'error' },
};

/** Un pedido abierto: platos por envío, lo que ya está listo, anular, agregar y pedir la cuenta. */
@Component({
  selector: 'app-order-detail-page',
  imports: [RouterLink, Button, EmptyState, StatusBadge],
  template: `
    <div class="flex flex-col gap-4 pb-28">
      <a routerLink="/mesas" class="flex min-h-13 items-center gap-2 self-start font-semibold">
        <span aria-hidden="true">←</span> Mesas
      </a>

      @if (order(); as o) {
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h1 class="text-2xl font-bold">{{ title(o) }}</h1>
          <p class="text-muted">Pedido #{{ o.number }} · {{ o.waiter.name }}</p>
        </div>
        @if (o.billRequestedAt) {
          <p
            class="rounded-xl border-2 border-primary bg-primary-soft px-4 py-3 font-semibold"
            role="status"
          >
            <span aria-hidden="true">🧾 </span>Cuenta pedida: la caja ya la ve.
          </p>
        }

        @for (b of batches(); track b.batch) {
          <section [attr.aria-labelledby]="'envio-' + b.batch">
            <h2 [id]="'envio-' + b.batch" class="mb-2 text-lg font-bold">
              Envío {{ b.batch }}
              <span class="text-sm font-normal text-muted">· {{ time(b.firedAt) }}</span>
            </h2>
            <ul class="flex flex-col gap-2">
              @for (l of b.lines; track l.id) {
                <li
                  class="flex flex-wrap items-start justify-between gap-3 rounded-2xl border-2 bg-surface p-3"
                  [class.border-line]="l.status !== 'LISTO'"
                  [class.border-success]="l.status === 'LISTO'"
                  [class.opacity-70]="l.status === 'ANULADO'"
                >
                  <div class="min-w-0">
                    <p class="font-bold" [class.line-through]="l.status === 'ANULADO'">
                      {{ l.qty }}× {{ l.productName
                      }}{{ showVariant(l.variantName) ? ' · ' + l.variantName : '' }}
                    </p>
                    @if (l.modifiers.length) {
                      <p class="text-sm text-muted">+ {{ names(l) }}</p>
                    }
                    @if (l.notes) {
                      <p class="text-sm">Nota: {{ l.notes }}</p>
                    }
                    @if (l.voidReason) {
                      <p class="text-sm">Motivo: {{ l.voidReason }}</p>
                    }
                    <p class="mt-1 text-sm tabular-nums text-muted">{{ money(l.lineTotalCop) }}</p>
                  </div>
                  <div class="flex flex-col items-end gap-2">
                    <app-status-badge [tone]="status(l).tone" [label]="status(l).label" />
                    <div class="flex gap-2">
                      @if (l.status === 'LISTO') {
                        <button
                          appButton
                          type="button"
                          [loading]="busy() === l.id"
                          (click)="deliver(l)"
                        >
                          Salió
                        </button>
                      }
                      @if (l.status !== 'ANULADO' && l.status !== 'ENTREGADO') {
                        <button appButton variant="secondary" type="button" (click)="voidLine(l)">
                          Anular<span class="sr-only"> {{ l.productName }}</span>
                        </button>
                      }
                    </div>
                  </div>
                </li>
              }
            </ul>
          </section>
        }

        <div
          class="fixed inset-x-0 bottom-[var(--pos-bottom-nav,0px)] z-10 border-t border-line bg-surface p-3"
          style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom))"
        >
          <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
            <p class="text-lg font-bold tabular-nums">Total {{ money(o.totalCop) }}</p>
            <div class="flex grow flex-wrap justify-end gap-2">
              @if (o.type === 'MESA') {
                <button appButton variant="secondary" type="button" (click)="changeTables(o)">
                  Mover o unir mesas
                </button>
              }
              @if (!o.billRequestedAt) {
                <button
                  appButton
                  variant="secondary"
                  type="button"
                  [loading]="busy() === 'bill'"
                  (click)="requestBill()"
                >
                  Pedir la cuenta
                </button>
              }
              <a
                appButton
                [routerLink]="['/mesas/carta']"
                [queryParams]="{ pedido: o.id, etiqueta: title(o) }"
                >Agregar platos</a
              >
            </div>
          </div>
        </div>
      } @else if (error()) {
        <app-empty-state icon="!" title="No se pudo abrir el pedido" [text]="error()!">
          <button appButton variant="secondary" type="button" (click)="load()">Reintentar</button>
        </app-empty-state>
      } @else {
        <p class="text-muted" role="status">Cargando pedido…</p>
      }
    </div>
  `,
})
export class OrderDetailPage {
  private readonly api = inject(OrdersApi);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);
  readonly id = input.required<string>();
  protected readonly order = signal<Order | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly money = formatCop;
  protected readonly showVariant = showVariant;

  /** Los platos agrupados por envío a cocina, del más reciente al primero. */
  protected readonly batches = computed(() => {
    const lines = this.order()?.lines ?? [];
    const by = new Map<number, OrderLine[]>();
    for (const l of lines) by.set(l.batch, [...(by.get(l.batch) ?? []), l]);
    return [...by.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([batch, ls]) => ({ batch, firedAt: ls[0]!.firedAt, lines: ls }));
  });

  constructor() {
    queueMicrotask(() => void this.load());
    const timer = setInterval(() => void this.load(true), ORDER_POLL_MS);
    const live = inject(RealtimeService)
      .on('pedidos')
      .subscribe(() => void this.load(true));
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      live.unsubscribe();
    });
  }

  protected changeTables(o: Order) {
    const ref = this.dialog.open<Order, TablesDialogData>(TablesDialog, {
      ...DIALOG_CONFIG,
      data: { order: o },
    });
    ref.closed.subscribe((updated) => {
      if (!updated) return;
      this.order.set(updated);
      this.toast.show(`Pedido en ${updated.tables.map((t) => t.label).join(' + ')}`);
    });
  }

  async load(quiet = false) {
    try {
      this.order.set(await this.api.get(this.id()));
      this.error.set(null);
    } catch (e) {
      if (!quiet || !this.order()) this.error.set(toApiError(e).message);
    }
  }

  protected title(o: Order) {
    if (o.type === 'LLEVAR') return o.customerName ? `Llevar · ${o.customerName}` : 'Para llevar';
    return o.tables.map((t) => t.label).join(' + ') || 'Mesa';
  }

  protected status(l: OrderLine) {
    return STATUS[l.status];
  }

  protected names(l: OrderLine) {
    return modifiersLabel(l.modifiers);
  }

  protected time(iso: string) {
    return new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  }

  protected async deliver(l: OrderLine) {
    await this.run(l.id, () => this.api.deliver(this.id(), l.id));
  }

  protected async requestBill() {
    await this.run('bill', () => this.api.requestBill(this.id()), 'Cuenta pedida a la caja');
  }

  protected voidLine(l: OrderLine) {
    this.dialog.open<boolean, ReasonDialogData>(ReasonDialog, {
      ...DIALOG_CONFIG,
      data: {
        title: `Anular ${l.qty}× ${l.productName}`,
        description:
          l.status === 'PENDIENTE'
            ? 'La cocina aún no lo empieza.'
            : 'Ojo: la cocina ya lo empezó; queda marcado en la auditoría.',
        confirmLabel: 'Anular plato',
        danger: true,
        action: async (reason) => {
          this.order.set(await this.api.voidLine(this.id(), l.id, reason));
          this.toast.show('Plato anulado');
        },
      },
    });
  }

  private async run(key: string, fn: () => Promise<Order>, ok?: string) {
    this.busy.set(key);
    try {
      this.order.set(await fn());
      if (ok) this.toast.show(ok);
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.busy.set(null);
    }
  }
}
