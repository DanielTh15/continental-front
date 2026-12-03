import { Dialog } from '@angular/cdk/dialog';
import { Component, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import type { QrRequest } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { DIALOG_CONFIG } from '../../ui/dialog-frame';
import { ReasonDialog, type ReasonDialogData } from '../../ui/reason-dialog';
import { ToastService } from '../../ui/toast';
import { OrdersApi, showVariant } from './orders.service';

/**
 * Pedidos que los clientes hicieron desde la carta (QR): el mesero los revisa y los aprueba (pasan
 * a cocina) o los rechaza con motivo (el cliente lo ve en su celular).
 */
@Component({
  selector: 'app-qr-requests',
  imports: [Button],
  template: `
    <section class="rounded-2xl border-2 border-primary bg-surface p-4" aria-labelledby="qr-titulo">
      <h2 id="qr-titulo" class="mb-3 text-lg font-bold">
        <span aria-hidden="true">📱 </span>{{ requests().length }}
        {{ requests().length === 1 ? 'pedido de la carta' : 'pedidos de la carta' }} por aprobar
      </h2>
      <ul class="flex flex-col gap-3">
        @for (r of requests(); track r.id) {
          <li class="rounded-xl border border-line bg-background p-3">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <p class="text-lg font-bold">
                @if (r.ticket) {
                  <span class="mr-1 text-primary tabular-nums">N.º {{ r.ticket }} ·</span>
                }
                {{ r.table ? r.table.label : 'Para llevar · ' + (r.customerName ?? '') }}
              </p>
              <p class="text-sm text-muted">
                hace {{ ago(r.createdAt) }} · {{ money(r.totalCop - (r.discount?.amountCop ?? 0)) }}
              </p>
              @if (r.discount; as d) {
                <p class="text-sm font-semibold">
                  Código {{ d.code }} ({{ d.percent }} %): −{{ money(d.amountCop) }}. Se descuenta
                  al aprobar.
                </p>
              }
            </div>
            @if (r.openOrderNumber) {
              <p class="text-sm">Se suma al pedido #{{ r.openOrderNumber }} de la mesa.</p>
            }
            <ul class="mt-2 flex flex-col gap-1">
              @for (l of r.lines; track $index) {
                <li>
                  <span class="font-semibold">{{ l.qty }}× {{ l.productName }}</span
                  >{{ variant(l.variantName) ? ' · ' + l.variantName : '' }}
                  @if (l.modifiers.length) {
                    <span class="text-sm text-muted"> + {{ l.modifiers.join(', ') }}</span>
                  }
                  @if (l.notes) {
                    <span class="block text-sm">Nota: {{ l.notes }}</span>
                  }
                </li>
              }
            </ul>
            <div class="mt-3 flex gap-2">
              <button appButton variant="secondary" type="button" class="grow" (click)="reject(r)">
                Rechazar<span class="sr-only"> pedido de {{ who(r) }}</span>
              </button>
              <button
                appButton
                type="button"
                class="grow"
                [loading]="busy() === r.id"
                (click)="approve(r)"
              >
                Aprobar y enviar a cocina<span class="sr-only"> ({{ who(r) }})</span>
              </button>
            </div>
          </li>
        }
      </ul>
    </section>
  `,
})
export class QrRequests {
  private readonly api = inject(OrdersApi);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  readonly requests = input.required<QrRequest[]>();
  /** Algo cambió: la pantalla vuelve a pedir la lista y las mesas. */
  readonly changed = output();
  protected readonly busy = signal<string | null>(null);
  protected readonly money = formatCop;
  protected readonly variant = showVariant;

  protected who(r: QrRequest) {
    return r.table?.label ?? r.customerName ?? 'para llevar';
  }

  protected ago(iso: string) {
    const min = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
    return min < 1 ? 'un momento' : `${min} min`;
  }

  protected async approve(r: QrRequest) {
    this.busy.set(r.id);
    try {
      const order = await this.api.approveQr(r.id);
      this.toast.show(`Pedido de ${this.who(r)} enviado a cocina`);
      this.changed.emit();
      void this.router.navigate(['/mesas/pedido', order.id]);
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
      this.changed.emit();
    } finally {
      this.busy.set(null);
    }
  }

  protected reject(r: QrRequest) {
    this.dialog
      .open<boolean, ReasonDialogData>(ReasonDialog, {
        ...DIALOG_CONFIG,
        data: {
          title: `Rechazar el pedido de ${this.who(r)}`,
          description: 'El cliente verá el motivo en su celular.',
          confirmLabel: 'Rechazar pedido',
          danger: true,
          action: async (reason) => {
            await this.api.rejectQr(r.id, reason);
          },
        },
      })
      .closed.subscribe((done) => {
        if (done) {
          this.toast.show('Pedido rechazado');
          this.changed.emit();
        }
      });
  }
}
