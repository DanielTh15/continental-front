import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import type {
  Order,
  WaiterBootstrap,
  CashMethod,
  CashMovement,
  CashShift,
  CloseResult,
  OpenOrder,
  Settings,
} from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { Button } from '../../ui/button';
import { DIALOG_CONFIG } from '../../ui/dialog-frame';
import { EmptyState } from '../../ui/empty-state';
import { INPUT_CLASS } from '../../ui/field';
import { PageHeader } from '../../ui/page-header';
import { ToastService } from '../../ui/toast';
import { OrdersApi } from '../waiter/orders.service';
import { CashApi } from './cash.api';
import { ChargeDialog, type ChargeDialogData } from './charge.dialog';
import { CloseDialog } from './close.dialog';
import { contingencyLines, orderTitle } from './receipts';
import { PaperDialog } from './paper.dialog';
import { printLines } from '../../core/print/print';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

/**
 * Caja: abrir el turno con la base, cobrar los pedidos abiertos (primero los que pidieron la
 * cuenta), entradas y salidas de efectivo y el cierre a ciegas. Atajos: F2 cobrar el primero,
 * F4 entrada o salida, F9 cerrar caja.
 */
@Component({
  selector: 'app-cash-home-page',
  imports: [PageHeader, Button, EmptyState, RouterLink],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Caja"
        [description]="
          shift()
            ? 'Turno #' +
              shift()!.number +
              ' · abrió ' +
              shift()!.openedBy +
              ' con ' +
              money(shift()!.openingFloatCop)
            : 'Abre el turno con la base para empezar a cobrar.'
        "
      />

      @if (loading()) {
        <p class="text-muted" role="status">Cargando caja…</p>
      } @else if (!shift()) {
        <form
          class="flex max-w-md flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-5"
          (submit)="open($event)"
          novalidate
        >
          <label for="base" class="font-bold">Base de la caja (efectivo inicial)</label>
          <input
            id="base"
            type="number"
            min="0"
            inputmode="numeric"
            [class]="inputClass"
            [value]="float()"
            (input)="float.set(+$any($event.target).value)"
          />
          @if (error()) {
            <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
              <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
            </p>
          }
          <button appButton type="submit" [loading]="busy()">Abrir caja</button>
        </form>
      } @else {
        <div class="flex flex-wrap gap-2">
          <button appButton variant="secondary" type="button" (click)="toggleMove()">
            Entrada o salida <span class="text-sm text-muted">(F4)</span>
          </button>
          <a appButton variant="secondary" routerLink="/domicilios">Domicilios</a>
          <a appButton variant="secondary" routerLink="/caja/gastos">Gastos</a>
          <button appButton variant="secondary" type="button" (click)="paper()">
            Comanda de papel
          </button>
          <button appButton variant="ghost" type="button" (click)="printContingency()">
            Imprimir formato de papel
          </button>
          <a appButton variant="secondary" routerLink="/mesas/carta" [queryParams]="{ llevar: 1 }"
            >Para llevar</a
          >
          <button appButton variant="danger" type="button" (click)="closeShift()">
            Cerrar caja <span class="text-sm">(F9)</span>
          </button>
        </div>

        @if (moveOpen()) {
          <form
            class="grid gap-3 rounded-3xl border border-line bg-surface shadow-md p-4 sm:grid-cols-4"
            (submit)="addMove($event)"
            novalidate
          >
            <fieldset class="sm:col-span-4">
              <legend class="mb-1 font-semibold">Tipo</legend>
              <div class="flex gap-2">
                @for (d of directions; track d.value) {
                  <button
                    type="button"
                    class="min-h-11 rounded-full border-2 px-4 font-semibold"
                    [class]="
                      moveDir() === d.value ? 'border-primary bg-primary-soft' : 'border-line'
                    "
                    [attr.aria-pressed]="moveDir() === d.value"
                    (click)="moveDir.set(d.value)"
                  >
                    {{ d.label }}
                  </button>
                }
              </div>
            </fieldset>
            <div>
              <label for="mov-valor" class="mb-1 block font-semibold">Valor</label>
              <input
                id="mov-valor"
                type="number"
                min="0"
                [class]="inputClass"
                (input)="moveAmount.set(+$any($event.target).value)"
              />
            </div>
            <div class="sm:col-span-2">
              <label for="mov-motivo" class="mb-1 block font-semibold">Motivo</label>
              <input
                id="mov-motivo"
                [class]="inputClass"
                placeholder="Ej.: compra de hielo"
                (input)="moveReason.set($any($event.target).value)"
              />
            </div>
            <div class="flex items-end">
              <button appButton type="submit" [loading]="busy()">Registrar</button>
            </div>
            @if (error()) {
              <p
                class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3 sm:col-span-4"
                role="alert"
              >
                {{ error() }}
              </p>
            }
          </form>
        }

        <section aria-labelledby="por-cobrar">
          <h2 id="por-cobrar" class="mb-3 text-xl font-bold">
            Por cobrar
            <span class="text-base font-normal text-muted">({{ toCharge().length }})</span>
          </h2>
          @if (toCharge().length === 0) {
            <app-empty-state
              icon="🧾"
              title="Nada por cobrar"
              text="Los pedidos abiertos aparecen aquí; primero los que pidieron la cuenta."
            />
          } @else {
            <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              @for (o of toCharge(); track o.id) {
                <li>
                  <button
                    type="button"
                    class="flex w-full flex-col gap-1 rounded-2xl border-2 bg-surface p-4 text-left"
                    [class]="o.billRequestedAt ? 'border-primary' : 'border-line'"
                    (click)="charge(o)"
                  >
                    <span class="flex w-full items-baseline justify-between gap-2">
                      <span class="text-lg font-bold">{{ title(o) }}</span>
                      <span class="text-lg font-bold tabular-nums">{{ money(o.dueCop) }}</span>
                    </span>
                    <span class="text-sm text-muted"
                      >#{{ o.number }} · {{ o.waiter.name }} · {{ o.lineCount }} plato{{
                        o.lineCount === 1 ? '' : 's'
                      }}</span
                    >
                    @if (o.billRequestedAt) {
                      <span class="text-sm font-semibold"
                        ><span aria-hidden="true">🧾 </span>Pidió la cuenta</span
                      >
                    }
                  </button>
                </li>
              }
            </ul>
          }
        </section>

        @if (movements().length) {
          <section aria-labelledby="movs">
            <h2 id="movs" class="mb-2 text-lg font-bold">Entradas y salidas del turno</h2>
            <ul class="flex flex-col gap-1">
              @for (m of movements(); track m.id) {
                <li class="flex justify-between gap-2 border-b border-line py-1">
                  <span>{{ m.direction === 'IN' ? 'Entrada' : 'Salida' }} · {{ m.reason }}</span>
                  <span class="tabular-nums"
                    >{{ m.direction === 'IN' ? '+' : '−' }}{{ money(m.amountCop) }}</span
                  >
                </li>
              }
            </ul>
          </section>
        }
      }
    </div>
  `,
})
export class CashHomePage {
  private readonly api = inject(CashApi);
  private readonly orders = inject(OrdersApi);
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly title = orderTitle;
  protected readonly directions = [
    { value: 'OUT' as const, label: 'Salida (gasto)' },
    { value: 'IN' as const, label: 'Entrada' },
  ];
  protected readonly loading = signal(true);
  protected readonly shift = signal<CashShift | null>(null);
  protected readonly open_ = signal<OpenOrder[]>([]);
  protected readonly movements = signal<CashMovement[]>([]);
  protected readonly float = signal(100_000);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly moveOpen = signal(false);
  protected readonly moveDir = signal<'IN' | 'OUT'>('OUT');
  protected readonly moveAmount = signal(0);
  protected readonly moveReason = signal('');
  private methods: CashMethod[] = [];
  private settings: Settings | null = null;

  protected readonly toCharge = computed(() =>
    [...this.open_()].sort(
      (a, b) =>
        Number(!a.billRequestedAt) - Number(!b.billRequestedAt) ||
        a.openedAt.localeCompare(b.openedAt),
    ),
  );

  constructor() {
    void this.load();
    const live = inject(RealtimeService)
      .on('pedidos', 'caja')
      .subscribe(() => void this.load());
    inject(DestroyRef).onDestroy(() => live.unsubscribe());
  }

  async load() {
    try {
      const [s, o, mv] = await Promise.all([
        this.api.shift(),
        this.orders.open(),
        this.api.movements(),
      ]);
      this.shift.set(s.shift);
      this.open_.set(o.orders);
      this.movements.set(mv.movements);
      if (!this.methods.length) {
        const [m, st] = await Promise.all([
          this.api.methods(),
          firstValueFrom(this.http.get<Settings>('/api/settings')).catch(() => null),
        ]);
        this.methods = m.methods;
        this.settings = st;
      }
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.loading.set(false);
    }
  }

  protected async open(event: Event) {
    event.preventDefault();
    this.busy.set(true);
    this.error.set(null);
    try {
      this.shift.set((await this.api.open(Math.round(this.float()))).shift);
      this.toast.show('Caja abierta');
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected toggleMove() {
    this.moveOpen.update((v) => !v);
    this.error.set(null);
  }

  protected async addMove(event: Event) {
    event.preventDefault();
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.api.addMovement(
        this.moveDir(),
        Math.round(this.moveAmount()),
        this.moveReason().trim(),
      );
      this.movements.set(r.movements);
      this.moveOpen.set(false);
      this.toast.show('Movimiento registrado');
    } catch (e) {
      const err = toApiError(e);
      this.error.set(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      this.busy.set(false);
    }
  }

  protected charge(o: OpenOrder) {
    this.dialog
      .open<boolean, ChargeDialogData>(ChargeDialog, {
        ...DIALOG_CONFIG,
        data: { orderId: o.id, methods: this.methods, settings: this.settings },
      })
      .closed.subscribe((changed) => {
        if (changed) void this.load();
      });
  }

  /** Contingencia: cargar una hoja escrita a mano; queda en la lista para cobrarla. */
  protected paper() {
    this.dialog.open<Order>(PaperDialog, DIALOG_CONFIG).closed.subscribe((o) => {
      if (!o) return;
      this.toast.show(`Hoja cargada como pedido #${o.number}: ya está en la lista para cobrar.`);
      void this.load();
    });
  }

  /** Imprime la carta con precios y espacios para anotar (para cuando no haya sistema). */
  protected async printContingency() {
    try {
      const boot = await firstValueFrom(this.http.get<WaiterBootstrap>('/api/bootstrap/mesero'));
      printLines(contingencyLines(boot.tenant.name, boot.menu.categories));
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    }
  }

  protected closeShift() {
    this.dialog.open<CloseResult>(CloseDialog, DIALOG_CONFIG).closed.subscribe((r) => {
      if (r) void this.load();
    });
  }

  protected onKey(e: KeyboardEvent) {
    if (!this.shift() || this.dialog.openDialogs.length) return;
    if (e.key === 'F2') {
      const first = this.toCharge()[0];
      if (first) {
        e.preventDefault();
        this.charge(first);
      }
    } else if (e.key === 'F4') {
      e.preventDefault();
      this.toggleMove();
    } else if (e.key === 'F9') {
      e.preventDefault();
      this.closeShift();
    }
  }
}
