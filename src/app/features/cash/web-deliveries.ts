import { Dialog } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import type { DeliveryLinkRequest, DeliveryPayment } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { Button } from '../../ui/button';
import { DIALOG_CONFIG } from '../../ui/dialog-frame';
import { ReasonDialog, type ReasonDialogData } from '../../ui/reason-dialog';
import { ToastService } from '../../ui/toast';
import { showVariant } from '../waiter/orders.service';

const PAGO: Record<DeliveryPayment, string> = {
  EFECTIVO: 'Efectivo',
  TRANSFERENCIA: 'Transferencia',
  TARJETA: 'Tarjeta (datáfono)',
};

/**
 * Domicilios que llegaron por el link de WhatsApp (experimental): la caja revisa los datos, los
 * confirma (pasan a cocina como domicilio) o los rechaza. Solo se ve si hay alguno esperando.
 */
@Component({
  selector: 'app-web-deliveries',
  imports: [Button],
  template: `
    @if (requests().length) {
      <section
        class="rounded-2xl border-2 border-primary bg-surface p-4"
        aria-labelledby="dom-web-titulo"
      >
        <h2 id="dom-web-titulo" class="mb-1 text-lg font-bold">
          <span aria-hidden="true">🛵 </span>{{ requests().length }}
          {{ requests().length === 1 ? 'domicilio por confirmar' : 'domicilios por confirmar' }}
        </h2>
        <p class="mb-3 text-sm text-muted">
          Llegaron por el link de WhatsApp. Revisa el mensaje del cliente y confírmalo para pasarlo
          a cocina.
        </p>
        <ul class="grid gap-3 lg:grid-cols-2">
          @for (r of requests(); track r.id) {
            <li class="flex flex-col gap-2 rounded-xl border border-line bg-background p-4">
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <p class="text-lg font-bold">
                  @if (r.ticket) {
                    <span class="mr-1 text-primary tabular-nums">N.º {{ r.ticket }} ·</span>
                  }
                  {{ r.customerName }}
                </p>
                <p class="text-sm text-muted">hace {{ ago(r.createdAt) }}</p>
              </div>
              <p>
                <a class="font-semibold underline" [href]="'tel:' + r.delivery.phone">{{
                  r.delivery.phone
                }}</a>
              </p>
              <p>
                {{ r.delivery.address }}{{ r.delivery.zone ? ' · Barrio ' + r.delivery.zone : '' }}
              </p>
              @if (r.delivery.reference) {
                <p class="text-sm text-muted">{{ r.delivery.reference }}</p>
              }
              <ul class="flex flex-col gap-1 border-t border-line pt-2">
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
              <p class="text-sm">
                Productos {{ money(r.totalCop) }} · Domicilio {{ money(r.deliveryFeeCop) }}
              </p>
              @if (r.discount; as d) {
                <p class="text-sm font-semibold">
                  Código {{ d.code }} ({{ d.percent }} %): −{{ money(d.amountCop) }}
                </p>
              }
              <p class="text-lg font-bold">Total {{ money(r.grandTotalCop) }}</p>
              <p class="text-sm">Pago: {{ pago(r) }}</p>
              <div class="mt-1 flex gap-2">
                <button
                  appButton
                  variant="secondary"
                  type="button"
                  class="grow"
                  (click)="reject(r)"
                >
                  Rechazar<span class="sr-only"> domicilio de {{ r.customerName }}</span>
                </button>
                <button
                  appButton
                  type="button"
                  class="grow"
                  [loading]="busy() === r.id"
                  (click)="confirm(r)"
                >
                  Confirmar y enviar a cocina<span class="sr-only"> ({{ r.customerName }})</span>
                </button>
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class WebDeliveries {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);
  /** Se confirmó o rechazó uno: el tablero de domicilios se actualiza. */
  readonly changed = output();
  protected readonly requests = signal<DeliveryLinkRequest[]>([]);
  protected readonly busy = signal<string | null>(null);
  protected readonly money = formatCop;
  protected readonly variant = showVariant;

  constructor() {
    void this.load();
    const live = inject(RealtimeService)
      .on('qr', 'pedidos')
      .subscribe(() => void this.load());
    inject(DestroyRef).onDestroy(() => live.unsubscribe());
  }

  async load() {
    try {
      const r = await firstValueFrom(
        this.http.get<{ requests: DeliveryLinkRequest[] }>('/api/qr-requests/domicilios'),
      );
      this.requests.set(r.requests);
    } catch {
      /* sin red o apagado: se queda con lo último */
    }
  }

  protected pago(r: DeliveryLinkRequest) {
    const d = r.delivery;
    const base = PAGO[d.payment];
    return d.payment === 'EFECTIVO' && d.cashForCop
      ? `${base}, paga con ${formatCop(d.cashForCop)} (cambio ${formatCop(d.cashForCop - r.grandTotalCop)})`
      : base;
  }

  protected ago(iso: string) {
    const min = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
    return min < 1 ? 'un momento' : `${min} min`;
  }

  protected async confirm(r: DeliveryLinkRequest) {
    this.busy.set(r.id);
    try {
      await firstValueFrom(this.http.post(`/api/qr-requests/${r.id}/approve`, {}));
      this.toast.show(`Domicilio de ${r.customerName} enviado a cocina`);
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.busy.set(null);
      await this.load();
      this.changed.emit();
    }
  }

  protected reject(r: DeliveryLinkRequest) {
    this.dialog
      .open<boolean, ReasonDialogData>(ReasonDialog, {
        ...DIALOG_CONFIG,
        data: {
          title: `Rechazar el domicilio de ${r.customerName}`,
          description: 'Avísale al cliente por WhatsApp el motivo.',
          confirmLabel: 'Rechazar domicilio',
          danger: true,
          action: async (reason) => {
            await firstValueFrom(this.http.post(`/api/qr-requests/${r.id}/reject`, { reason }));
          },
        },
      })
      .closed.subscribe((done) => {
        if (done) {
          this.toast.show('Domicilio rechazado');
          void this.load();
        }
      });
  }
}
