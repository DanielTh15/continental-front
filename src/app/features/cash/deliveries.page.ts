import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import type { Delivery, Settings } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';
import { INPUT_CLASS } from '../../ui/field';
import { PageHeader } from '../../ui/page-header';
import { StatusBadge, type StatusTone } from '../../ui/status-badge';
import { ToastService } from '../../ui/toast';
import { OrderDraft } from '../waiter/orders.service';
import { CashApi } from './cash.api';
import { WebDeliveries } from './web-deliveries';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

const STATE: Record<Delivery['deliveryStatus'], { label: string; tone: StatusTone }> = {
  PENDIENTE: { label: 'En cocina', tone: 'pending' },
  EN_CAMINO: { label: 'En camino', tone: 'ok' },
  ENTREGADO: { label: 'Entregado', tone: 'off' },
};

/**
 * Domicilios: tomar uno nuevo (el celular autocompleta nombre y dirección), despachar con el
 * domiciliario y marcar entregado. Se cobran en Caja como cualquier pedido.
 */
@Component({
  selector: 'app-deliveries-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge, WebDeliveries],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Domicilios"
        description="Nuevo domicilio, despachar con el domiciliario y marcar entregado. Se cobran en Caja."
      />

      <app-web-deliveries (changed)="load()" />

      <form
        class="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2"
        (submit)="start($event)"
        novalidate
      >
        <h2 class="text-lg font-bold sm:col-span-2">Nuevo domicilio</h2>
        <div>
          <label for="dom-cel" class="mb-1 block font-semibold">Celular</label>
          <input
            id="dom-cel"
            type="tel"
            inputmode="tel"
            autocomplete="off"
            aria-describedby="dom-cel-ayuda"
            [class]="inputClass"
            [value]="phone()"
            (input)="phone.set($any($event.target).value)"
            (blur)="lookup()"
          />
          <p id="dom-cel-ayuda" class="mt-1 text-sm text-muted" aria-live="polite">
            {{ hint() }}
          </p>
        </div>
        <div>
          <label for="dom-nombre" class="mb-1 block font-semibold">Nombre</label>
          <input
            id="dom-nombre"
            [class]="inputClass"
            [value]="name()"
            (input)="name.set($any($event.target).value)"
          />
        </div>
        <div>
          <label for="dom-dir" class="mb-1 block font-semibold">Dirección</label>
          <input
            id="dom-dir"
            [class]="inputClass"
            [value]="address()"
            (input)="address.set($any($event.target).value)"
          />
        </div>
        <div>
          <label for="dom-ref" class="mb-1 block font-semibold">Referencia (opcional)</label>
          <input
            id="dom-ref"
            [class]="inputClass"
            placeholder="Ej.: portería, apto 302"
            [value]="reference()"
            (input)="reference.set($any($event.target).value)"
          />
        </div>
        <div>
          <label for="dom-valor" class="mb-1 block font-semibold">Valor del domicilio</label>
          <input
            id="dom-valor"
            type="number"
            min="0"
            [class]="inputClass"
            [value]="fee()"
            (input)="fee.set(+$any($event.target).value)"
          />
        </div>
        <div class="flex items-end">
          <button appButton type="submit">Elegir los platos</button>
        </div>
        @if (formError()) {
          <p
            class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3 sm:col-span-2"
            role="alert"
          >
            {{ formError() }}
          </p>
        }
      </form>

      <section aria-labelledby="dom-lista">
        <h2 id="dom-lista" class="mb-3 text-xl font-bold">Tablero</h2>
        @if (list().length === 0) {
          <app-empty-state
            icon="🛵"
            title="Sin domicilios"
            text="Los domicilios del día salen aquí."
          />
        } @else {
          <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            @for (d of list(); track d.orderId) {
              <li class="flex flex-col gap-2 rounded-2xl border-2 border-line bg-surface p-4">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <p class="text-lg font-bold">
                      #{{ d.number }} · {{ d.customerName || d.phone }}
                    </p>
                    <p>{{ d.address }}</p>
                    @if (d.reference) {
                      <p class="text-sm text-muted">{{ d.reference }}</p>
                    }
                    <p class="text-sm text-muted">{{ d.phone }}</p>
                  </div>
                  <app-status-badge [tone]="state(d).tone" [label]="state(d).label" />
                </div>
                <p class="text-sm">
                  Cocina: {{ d.readyCount }} de {{ d.lineCount }} listos ·
                  {{ d.dueCop > 0 ? 'Por cobrar ' + money(d.dueCop) : 'Pagado' }}
                  @if (d.riderName) {
                    · Lleva: {{ d.riderName }}
                  }
                </p>
                @if (d.deliveryStatus === 'PENDIENTE') {
                  <div class="flex flex-wrap items-end gap-2">
                    <div class="grow">
                      <label [for]="'rider-' + d.orderId" class="mb-1 block text-sm font-semibold"
                        >Domiciliario</label
                      >
                      <input
                        [id]="'rider-' + d.orderId"
                        [class]="inputClass"
                        [value]="riders()[d.orderId] ?? lastRider()"
                        (input)="setRider(d.orderId, $any($event.target).value)"
                      />
                    </div>
                    <button
                      appButton
                      type="button"
                      [loading]="busy() === d.orderId"
                      (click)="dispatch(d)"
                    >
                      Despachar<span class="sr-only"> pedido {{ d.number }}</span>
                    </button>
                  </div>
                } @else if (d.deliveryStatus === 'EN_CAMINO') {
                  <button
                    appButton
                    type="button"
                    [loading]="busy() === d.orderId"
                    (click)="delivered(d)"
                  >
                    Entregado<span class="sr-only"> pedido {{ d.number }}</span>
                  </button>
                }
              </li>
            }
          </ul>
        }
      </section>
    </div>
  `,
})
export class DeliveriesPage {
  private readonly api = inject(CashApi);
  private readonly draft = inject(OrderDraft);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly list = signal<Delivery[]>([]);
  protected readonly phone = signal('');
  protected readonly name = signal('');
  protected readonly address = signal('');
  protected readonly reference = signal('');
  protected readonly fee = signal(0);
  protected readonly hint = signal('Escribe el celular: si ya pidió antes, se llenan sus datos.');
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  protected readonly riders = signal<Record<string, string>>({});
  protected readonly lastRider = signal('');
  protected readonly state = (d: Delivery) => STATE[d.deliveryStatus];
  private readonly cleanPhone = computed(() => this.phone().replace(/[\s().-]/g, ''));

  constructor() {
    void this.load();
    void firstValueFrom(this.http.get<Settings>('/api/settings'))
      .then((s) => this.fee.set(s.deliveryFeeDefaultCop))
      .catch(() => undefined);
    const live = inject(RealtimeService)
      .on('pedidos', 'caja')
      .subscribe(() => void this.load());
    inject(DestroyRef).onDestroy(() => live.unsubscribe());
  }

  async load() {
    try {
      this.list.set((await this.api.deliveries()).deliveries);
    } catch {
      /* sin red: se queda con lo último */
    }
  }

  protected async lookup() {
    const phone = this.cleanPhone();
    if (!/^\+?\d{7,13}$/.test(phone)) return;
    try {
      const c = await this.api.customer(phone);
      if (!c.found) {
        this.hint.set('Cliente nuevo: escribe sus datos.');
        return;
      }
      if (c.name && !this.name()) this.name.set(c.name);
      if (c.address && !this.address()) this.address.set(c.address);
      if (c.reference && !this.reference()) this.reference.set(c.reference);
      this.hint.set('Ya ha pedido antes: revisa que la dirección siga igual.');
    } catch {
      /* sin autocompletar */
    }
  }

  protected start(event: Event) {
    event.preventDefault();
    const phone = this.cleanPhone();
    if (!/^\+?\d{7,13}$/.test(phone)) return this.formError.set('Escribe un celular válido.');
    if (this.address().trim().length < 5)
      return this.formError.set('Escribe la dirección completa.');
    this.formError.set(null);
    this.draft.start({
      kind: 'domicilio',
      customerName: this.name().trim(),
      delivery: {
        phone,
        address: this.address().trim(),
        reference: this.reference().trim() || null,
        feeCop: Math.max(0, Math.round(this.fee())),
      },
    });
    void this.router.navigate(['/mesas/carta'], { queryParams: { domicilio: 1 } });
  }

  protected setRider(id: string, v: string) {
    this.riders.update((r) => ({ ...r, [id]: v }));
  }

  protected async dispatch(d: Delivery) {
    const rider = (this.riders()[d.orderId] ?? this.lastRider()).trim();
    if (rider.length < 2) {
      this.toast.show('Escribe quién lleva el domicilio', 'error');
      return;
    }
    await this.act(d, () => this.api.dispatch(d.orderId, rider), 'Domicilio despachado');
    this.lastRider.set(rider);
  }

  protected delivered(d: Delivery) {
    return this.act(d, () => this.api.delivered(d.orderId), 'Domicilio entregado');
  }

  private async act(d: Delivery, fn: () => Promise<unknown>, ok: string) {
    this.busy.set(d.orderId);
    try {
      await fn();
      this.toast.show(ok);
      await this.load();
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.busy.set(null);
    }
  }
}
