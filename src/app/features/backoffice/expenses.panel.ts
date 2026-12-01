import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { EXPENSE_CATEGORIES, type Expense, type PaidFrom } from '../../core/api/types';
import { formatCop, parseCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { INPUT_CLASS } from '../../ui/field';
import { ToastService } from '../../ui/toast';

/** Hoy en Colombia (AAAA-MM-DD). */
export const todayCo = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);

/** Gastos del día: registrar (caja o administración) y anular con motivo (solo administración). */
@Component({
  selector: 'app-expenses-panel',
  imports: [Button],
  template: `
    <section
      aria-labelledby="gasto-nuevo"
      class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
    >
      <h2 id="gasto-nuevo" class="text-lg font-bold">Registrar gasto</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label class="flex flex-col gap-1 font-semibold" for="gasto-categoria">
          Categoría
          <select
            id="gasto-categoria"
            [class]="inputClass"
            [value]="category()"
            (change)="category.set($any($event.target).value)"
          >
            @for (c of categories; track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </label>
        <label class="flex flex-col gap-1 font-semibold lg:col-span-2" for="gasto-desc">
          En qué se gastó
          <input
            id="gasto-desc"
            [class]="inputClass"
            [value]="description()"
            (input)="description.set($any($event.target).value)"
          />
        </label>
        <label class="flex flex-col gap-1 font-semibold" for="gasto-valor">
          Valor
          <input
            id="gasto-valor"
            inputmode="numeric"
            placeholder="$ 0"
            [class]="inputClass"
            [value]="amount()"
            (input)="amount.set($any($event.target).value)"
          />
        </label>
        <label class="flex flex-col gap-1 font-semibold" for="gasto-origen">
          Se pagó con
          <select
            id="gasto-origen"
            [class]="inputClass"
            [value]="paidFrom()"
            (change)="paidFrom.set($any($event.target).value)"
          >
            <option value="CAJA">Efectivo de la caja</option>
            <option value="OTRO">Otro (banco, tarjeta…)</option>
          </select>
        </label>
      </div>
      <div>
        <button appButton type="button" [loading]="busy()" (click)="add()">Registrar gasto</button>
      </div>
      @if (paidFrom() === 'CAJA') {
        <p class="text-sm text-muted">
          Sale del efectivo del turno abierto: el cierre lo descuenta solo.
        </p>
      }
    </section>

    <section aria-labelledby="gastos-lista" class="flex flex-col gap-3">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <h2 id="gastos-lista" class="text-lg font-bold">Gastos del día · {{ money(total()) }}</h2>
        <label class="flex flex-col gap-1 text-sm font-semibold" for="gastos-dia">
          Día
          <input
            id="gastos-dia"
            type="date"
            [class]="inputClass"
            [value]="day()"
            (change)="day.set($any($event.target).value)"
          />
        </label>
      </div>
      <ul class="flex flex-col gap-2">
        @for (e of list(); track e.id) {
          <li
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3"
            [class.opacity-70]="e.voidReason"
          >
            <div class="min-w-0">
              <p class="font-semibold" [class.line-through]="e.voidReason">
                {{ e.description }} · {{ money(e.amountCop) }}
              </p>
              <p class="text-sm text-muted">
                {{ e.category }} · {{ e.paidFrom === 'CAJA' ? 'de la caja' : 'otro medio' }} ·
                {{ e.createdBy }} · {{ time(e.createdAt) }}
                @if (e.voidReason) {
                  · anulado: {{ e.voidReason }}
                }
              </p>
            </div>
            @if (canVoid() && !e.voidReason) {
              <button
                appButton
                variant="ghost"
                type="button"
                [attr.aria-label]="'Anular gasto ' + e.description"
                (click)="voidExpense(e)"
              >
                Anular
              </button>
            }
          </li>
        } @empty {
          <li class="text-muted">Sin gastos ese día.</li>
        }
      </ul>
    </section>
  `,
  host: { class: 'flex flex-col gap-6' },
})
export class ExpensesPanel {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastService);
  /** Solo la administración anula gastos. */
  readonly canVoid = input(false);

  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly time = (iso: string) =>
    new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });

  protected readonly day = signal(todayCo());
  protected readonly data = httpResource<{ expenses: Expense[] }>(
    () => `/api/expenses?from=${this.day()}`,
  );
  protected readonly list = computed(() => this.data.value()?.expenses ?? []);
  protected readonly total = computed(() =>
    this.list()
      .filter((e) => !e.voidReason)
      .reduce((s, e) => s + e.amountCop, 0),
  );

  protected readonly category = signal<string>('Insumos');
  protected readonly description = signal('');
  protected readonly amount = signal('');
  protected readonly paidFrom = signal<PaidFrom>('CAJA');
  protected readonly busy = signal(false);

  protected async add() {
    const amountCop = parseCop(this.amount());
    if (!amountCop) {
      this.toasts.show('Escribe el valor en pesos, como 12.000.', 'error');
      return;
    }
    this.busy.set(true);
    try {
      await firstValueFrom(
        this.http.post('/api/expenses', {
          category: this.category(),
          description: this.description(),
          amountCop,
          paidFrom: this.paidFrom(),
        }),
      );
      this.toasts.show(`Gasto de ${formatCop(amountCop)} registrado.`);
      this.description.set('');
      this.amount.set('');
      this.data.reload();
    } catch (e) {
      this.toasts.show(toApiError(e).message, 'error', 8000);
    } finally {
      this.busy.set(false);
    }
  }

  protected async voidExpense(e: Expense) {
    const reason = globalThis.prompt?.(`¿Por qué se anula «${e.description}»?`)?.trim();
    if (!reason) return;
    try {
      await firstValueFrom(this.http.post(`/api/expenses/${e.id}/void`, { reason }));
      this.toasts.show('Gasto anulado.');
      this.data.reload();
    } catch (err) {
      this.toasts.show(toApiError(err).message, 'error', 8000);
    }
  }
}
