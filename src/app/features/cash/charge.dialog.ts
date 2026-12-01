import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { toApiError } from '../../core/api/api-error';
import type { CashMethod, Order, Payment, Settings } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { formatCop } from '../../core/format/money';
import { printLines } from '../../core/print/print';
import { Button } from '../../ui/button';
import { DialogFrame } from '../../ui/dialog-frame';
import { INPUT_CLASS } from '../../ui/field';
import { ToastService } from '../../ui/toast';
import { newKey } from '../waiter/orders.service';
import { CashApi, quickBills, splitEqual, suggestedTip } from './cash.api';
import { orderTitle, precuentaLines } from './receipts';

export interface ChargeDialogData {
  orderId: string;
  methods: CashMethod[];
  settings: Settings | null;
}

interface Part {
  methodId: string;
  amount: number;
  tip: number;
  tendered: number | null;
  reference: string;
}

/**
 * Cobrar un pedido: descuento, propina voluntaria, uno o varios medios (mixto), dividir en partes
 * iguales, efectivo con devuelta y billetes rápidos, anular un pago (con PIN) y la precuenta.
 */
@Component({
  selector: 'app-charge-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame [title]="title()" [subtitle]="subtitle()">
      @if (order(); as o) {
        @if (error()) {
          <p class="mb-3 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
          </p>
        }
        <dl class="mb-3 grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
          <dt>Platos</dt>
          <dd class="text-right">{{ money(o.totalCop) }}</dd>
          @if (o.discountCop) {
            <dt>Descuento</dt>
            <dd class="text-right">−{{ money(o.discountCop) }}</dd>
          }
          @if (o.deliveryFeeCop) {
            <dt>Domicilio</dt>
            <dd class="text-right">{{ money(o.deliveryFeeCop) }}</dd>
          }
          @if (o.paidCop) {
            <dt>Pagado</dt>
            <dd class="text-right">{{ money(o.paidCop) }}</dd>
          }
          <dt class="text-lg font-bold">Falta</dt>
          <dd class="text-right text-lg font-bold">{{ money(o.dueCop) }}</dd>
        </dl>

        <div class="mb-3 flex flex-wrap gap-2">
          <button appButton variant="secondary" type="button" (click)="toggleDiscount()">
            {{ o.discountCop ? 'Cambiar descuento' : 'Descuento' }}
          </button>
          <button appButton variant="secondary" type="button" (click)="printBill(o)">
            Imprimir precuenta
          </button>
        </div>
        @if (discountOpen()) {
          <div class="mb-3 grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-3">
            <div>
              <label for="desc-valor" class="mb-1 block text-sm font-semibold">Descuento ($)</label>
              <input
                id="desc-valor"
                type="number"
                min="0"
                [class]="inputClass"
                [value]="discount()"
                (input)="discount.set(+$any($event.target).value)"
              />
            </div>
            <div class="sm:col-span-2">
              <label for="desc-motivo" class="mb-1 block text-sm font-semibold">Motivo</label>
              <input
                id="desc-motivo"
                [class]="inputClass"
                [value]="discountReason()"
                (input)="discountReason.set($any($event.target).value)"
              />
            </div>
            <div class="sm:col-span-3">
              <button
                appButton
                type="button"
                [loading]="busy() === 'discount'"
                (click)="applyDiscount()"
              >
                Aplicar descuento
              </button>
            </div>
          </div>
        }

        @if (o.dueCop > 0) {
          <fieldset class="mb-3">
            <legend class="mb-1 text-sm font-semibold">Dividir la cuenta en partes iguales</legend>
            <div class="flex flex-wrap gap-2">
              @for (n of [1, 2, 3, 4, 5, 6]; track n) {
                <button
                  type="button"
                  class="min-h-11 min-w-11 rounded-full border-2 px-4 font-semibold"
                  [class]="split() === n ? 'border-primary bg-primary-soft' : 'border-line'"
                  [attr.aria-pressed]="split() === n"
                  (click)="setSplit(n)"
                >
                  {{ n === 1 ? 'Todo' : n }}
                </button>
              }
            </div>
            @if (split() > 1) {
              <p class="mt-1 text-sm text-muted">
                Partes: {{ splitParts().map(money).join(' + ') }}. Se cobra una parte a la vez.
              </p>
            }
          </fieldset>

          @for (p of parts(); track $index; let i = $index) {
            <div class="mb-3 flex flex-col gap-2 rounded-xl border-2 border-line p-3">
              <div
                class="flex flex-wrap gap-2"
                role="radiogroup"
                [attr.aria-label]="'Medio ' + (i + 1)"
              >
                @for (m of data.methods; track m.id) {
                  <button
                    type="button"
                    role="radio"
                    class="min-h-11 rounded-full border-2 px-4 font-semibold"
                    [class]="p.methodId === m.id ? 'border-primary bg-primary-soft' : 'border-line'"
                    [attr.aria-checked]="p.methodId === m.id"
                    (click)="patch(i, { methodId: m.id, tendered: null })"
                  >
                    {{ m.name }}
                  </button>
                }
              </div>
              <div class="grid gap-2 sm:grid-cols-3">
                <div>
                  <label [for]="'monto-' + i" class="mb-1 block text-sm font-semibold">Valor</label>
                  <input
                    [id]="'monto-' + i"
                    type="number"
                    min="0"
                    [class]="inputClass"
                    [value]="p.amount"
                    (input)="patch(i, { amount: +$any($event.target).value })"
                  />
                </div>
                @if (tipEnabled()) {
                  <div>
                    <label [for]="'propina-' + i" class="mb-1 block text-sm font-semibold"
                      >Propina (voluntaria)</label
                    >
                    <div class="flex gap-1">
                      <input
                        [id]="'propina-' + i"
                        type="number"
                        min="0"
                        [class]="inputClass"
                        [value]="p.tip"
                        (input)="patch(i, { tip: +$any($event.target).value })"
                      />
                      <button
                        appButton
                        variant="secondary"
                        type="button"
                        class="whitespace-nowrap"
                        (click)="patch(i, { tip: suggested(p.amount) })"
                      >
                        {{ tipPct() }} %
                      </button>
                    </div>
                  </div>
                }
                @if (isCash(p)) {
                  <div>
                    <label [for]="'recibe-' + i" class="mb-1 block text-sm font-semibold"
                      >Recibe en efectivo</label
                    >
                    <input
                      [id]="'recibe-' + i"
                      type="number"
                      min="0"
                      [class]="inputClass"
                      [value]="p.tendered ?? ''"
                      (input)="patch(i, { tendered: +$any($event.target).value || null })"
                    />
                  </div>
                } @else {
                  <div>
                    <label [for]="'ref-' + i" class="mb-1 block text-sm font-semibold"
                      >Referencia (opcional)</label
                    >
                    <input
                      [id]="'ref-' + i"
                      [class]="inputClass"
                      [value]="p.reference"
                      (input)="patch(i, { reference: $any($event.target).value })"
                    />
                  </div>
                }
              </div>
              @if (isCash(p)) {
                <div class="flex flex-wrap items-center gap-2">
                  @for (b of bills(p); track b) {
                    <button
                      type="button"
                      class="min-h-11 rounded-xl border border-line px-3 tabular-nums"
                      (click)="patch(i, { tendered: b })"
                    >
                      {{ money(b) }}
                    </button>
                  }
                  <p class="ml-auto text-lg font-bold tabular-nums" aria-live="polite">
                    Devuelta: {{ money(change(p)) }}
                  </p>
                </div>
              }
              @if (parts().length > 1) {
                <button
                  type="button"
                  class="self-start text-sm font-semibold underline"
                  (click)="removePart(i)"
                >
                  Quitar este medio
                </button>
              }
            </div>
          }
          <div class="flex flex-wrap items-center gap-2">
            <button appButton variant="secondary" type="button" (click)="addPart()">
              + Otro medio (pago mixto)
            </button>
            <p class="ml-auto font-semibold tabular-nums">
              Cobrando {{ money(charging()) }} de {{ money(o.dueCop) }}
            </p>
          </div>
        } @else {
          <p class="rounded-xl border-2 border-success px-4 py-3 font-semibold" role="status">
            <span aria-hidden="true">✓ </span>Pedido pagado.
          </p>
        }

        @if (payments().length) {
          <h3 class="mt-4 mb-2 font-bold">Pagos</h3>
          <ul class="flex flex-col gap-2">
            @for (p of payments(); track p.id) {
              <li
                class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2"
                [class.opacity-60]="p.voidedAt"
              >
                <span [class.line-through]="p.voidedAt">
                  {{ p.method }} · {{ money(p.amountCop) }}
                  @if (p.tipCop) {
                    + propina {{ money(p.tipCop) }}
                  }
                  @if (p.changeCop) {
                    · devuelta {{ money(p.changeCop) }}
                  }
                </span>
                @if (p.voidedAt) {
                  <span class="text-sm">Anulado: {{ p.voidReason }}</span>
                } @else {
                  <button appButton variant="secondary" type="button" (click)="voidOpen.set(p.id)">
                    Anular<span class="sr-only"> pago de {{ money(p.amountCop) }}</span>
                  </button>
                }
              </li>
              @if (voidOpen() === p.id) {
                <li class="grid gap-2 rounded-xl border-2 border-danger p-3 sm:grid-cols-2">
                  <div>
                    <label for="anula-motivo" class="mb-1 block text-sm font-semibold"
                      >Motivo</label
                    >
                    <input
                      id="anula-motivo"
                      [class]="inputClass"
                      (input)="voidReason.set($any($event.target).value)"
                    />
                  </div>
                  @if (!isAdmin()) {
                    <div>
                      <label for="anula-pin" class="mb-1 block text-sm font-semibold"
                        >PIN del administrador</label
                      >
                      <input
                        id="anula-pin"
                        type="password"
                        inputmode="numeric"
                        autocomplete="off"
                        maxlength="6"
                        [class]="inputClass"
                        (input)="voidPin.set($any($event.target).value)"
                      />
                    </div>
                  }
                  <div class="sm:col-span-2">
                    <button
                      appButton
                      variant="danger"
                      type="button"
                      [loading]="busy() === 'void'"
                      (click)="voidPayment(p)"
                    >
                      Anular pago
                    </button>
                  </div>
                </li>
              }
            }
          </ul>
        }
      } @else {
        <p role="status" class="text-muted">Cargando pedido…</p>
      }
      <div actions class="contents">
        <button appButton variant="secondary" type="button" (click)="ref.close(changed)">
          Cerrar
        </button>
        @if ((order()?.dueCop ?? 0) > 0) {
          <button appButton type="button" [loading]="busy() === 'pay'" (click)="pay()">
            Cobrar {{ money(charging()) }}
          </button>
        }
      </div>
    </app-dialog-frame>
  `,
})
export class ChargeDialog {
  protected readonly data = inject<ChargeDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<boolean>);
  private readonly api = inject(CashApi);
  private readonly auth = inject(AuthStore);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly order = signal<Order | null>(null);
  protected readonly payments = signal<Payment[]>([]);
  protected readonly parts = signal<Part[]>([]);
  protected readonly split = signal(1);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly discountOpen = signal(false);
  protected readonly discount = signal(0);
  protected readonly discountReason = signal('');
  protected readonly voidOpen = signal<string | null>(null);
  protected readonly voidReason = signal('');
  protected readonly voidPin = signal('');
  protected changed = false;
  /** Una clave por intento de cobro: si la red falla y se reintenta, no cobra dos veces. */
  private payKey = newKey();

  protected readonly isAdmin = computed(() => this.auth.role() === 'ADMIN');
  protected readonly tipEnabled = computed(() => !!this.data.settings?.tipEnabled);
  protected readonly tipPct = computed(() => (this.data.settings?.tipSuggestedBp ?? 0) / 100);
  protected readonly title = computed(() => {
    const o = this.order();
    return o ? `Cobrar · ${orderTitle(o)}` : 'Cobrar';
  });
  protected readonly subtitle = computed(() => {
    const o = this.order();
    return o ? `Pedido #${o.number} · ${o.waiter.name}` : '';
  });
  protected readonly splitParts = computed(() =>
    splitEqual(this.order()?.dueCop ?? 0, Math.max(1, this.split())),
  );
  protected readonly charging = computed(() =>
    this.parts().reduce((t, p) => t + (p.amount || 0), 0),
  );

  constructor() {
    void this.reload();
  }

  private async reload() {
    try {
      const [o, p] = await Promise.all([
        this.api.order(this.data.orderId),
        this.api.payments(this.data.orderId),
      ]);
      this.order.set(o);
      this.payments.set(p.payments);
      this.discount.set(o.discountCop);
      this.discountReason.set(o.discountReason ?? '');
      this.resetParts(o.dueCop);
    } catch (e) {
      this.error.set(toApiError(e).message);
    }
  }

  private resetParts(due: number) {
    const cash = this.data.methods.find((m) => m.isCash) ?? this.data.methods[0];
    const amount = this.split() > 1 ? (splitEqual(due, this.split())[0] ?? due) : due;
    this.parts.set(
      cash ? [{ methodId: cash.id, amount, tip: 0, tendered: null, reference: '' }] : [],
    );
    this.payKey = newKey();
  }

  protected setSplit(n: number) {
    this.split.set(n);
    this.resetParts(this.order()?.dueCop ?? 0);
  }

  protected patch(i: number, p: Partial<Part>) {
    this.parts.update((ps) => ps.map((x, j) => (j === i ? { ...x, ...p } : x)));
    this.payKey = newKey();
  }

  protected addPart() {
    const due = this.order()?.dueCop ?? 0;
    const rest = Math.max(0, due - this.charging());
    const m = this.data.methods.find((x) => !x.isCash) ?? this.data.methods[0];
    if (!m) return;
    this.parts.update((ps) => [
      ...ps,
      { methodId: m.id, amount: rest, tip: 0, tendered: null, reference: '' },
    ]);
    this.payKey = newKey();
  }

  protected removePart(i: number) {
    this.parts.update((ps) => ps.filter((_, j) => j !== i));
    this.payKey = newKey();
  }

  protected isCash(p: Part) {
    return this.data.methods.find((m) => m.id === p.methodId)?.isCash ?? false;
  }

  protected bills(p: Part) {
    return quickBills(p.amount + p.tip);
  }

  protected change(p: Part) {
    return Math.max(0, (p.tendered ?? p.amount + p.tip) - p.amount - p.tip);
  }

  protected suggested(amount: number) {
    return suggestedTip(amount, this.data.settings?.tipSuggestedBp ?? 0);
  }

  protected toggleDiscount() {
    this.discountOpen.update((v) => !v);
  }

  protected async applyDiscount() {
    this.busy.set('discount');
    this.error.set(null);
    try {
      const o = await this.api.discount(
        this.data.orderId,
        Math.max(0, Math.round(this.discount())),
        this.discountReason().trim() || null,
      );
      this.order.set(o);
      this.resetParts(o.dueCop);
      this.discountOpen.set(false);
      this.changed = true;
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async pay() {
    this.busy.set('pay');
    this.error.set(null);
    try {
      const r = await this.api.pay(
        this.data.orderId,
        this.payKey,
        this.parts().map((p) => ({
          methodId: p.methodId,
          amountCop: Math.round(p.amount),
          tipCop: Math.round(p.tip || 0),
          tenderedCop: this.isCash(p) ? (p.tendered ?? null) : null,
          reference: p.reference.trim() || null,
        })),
      );
      this.changed = true;
      this.toast.show(
        r.changeCop > 0
          ? `Cobrado. Devuelta: ${formatCop(r.changeCop)}`
          : r.order.status === 'CLOSED'
            ? 'Cobrado. Pedido cerrado.'
            : `Abono registrado. Falta ${formatCop(r.order.dueCop)}.`,
      );
      if (r.order.status === 'CLOSED') {
        this.ref.close(true);
        return;
      }
      this.order.set(r.order);
      this.payments.set((await this.api.payments(this.data.orderId)).payments);
      this.resetParts(r.order.dueCop);
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async voidPayment(p: Payment) {
    this.busy.set('void');
    this.error.set(null);
    try {
      const o = await this.api.voidPayment(
        p.id,
        this.voidReason().trim(),
        this.isAdmin() ? null : this.voidPin().trim() || null,
      );
      this.order.set(o);
      this.payments.set((await this.api.payments(this.data.orderId)).payments);
      this.resetParts(o.dueCop);
      this.voidOpen.set(null);
      this.changed = true;
      this.toast.show('Pago anulado');
    } catch (e) {
      const err = toApiError(e);
      this.error.set(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      this.busy.set(null);
    }
  }

  protected printBill(o: Order) {
    const s = this.data.settings;
    printLines(
      precuentaLines(
        o,
        this.auth.session()?.tenant?.name ?? 'Restaurante',
        { enabled: !!s?.tipEnabled, bp: s?.tipSuggestedBp ?? 0 },
        { enabled: !!s?.incEnabled, bp: s?.incRateBp ?? 0 },
      ),
    );
  }
}
