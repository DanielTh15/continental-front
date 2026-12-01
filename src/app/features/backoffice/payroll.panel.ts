import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import type { Employee, PaidFrom, PayrollEntry } from '../../core/api/types';
import { formatCop, parseCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { INPUT_CLASS } from '../../ui/field';
import { ToastService } from '../../ui/toast';
import { todayCo } from './expenses.panel';

const KIND: Record<PayrollEntry['kind'], string> = {
  PAGO: 'Pago',
  ADELANTO: 'Adelanto o préstamo',
  DESCUENTO: 'Descuento de deuda',
};

/** Lo que recibe: días × pago diario + bono − descuento. */
export function netPay(daily: number, days: number, bonus: number, deduct: number) {
  return days * daily + bonus - deduct;
}

/** Nómina: empleados, pagos por día con bono y descuento de adelantos, y su historial. */
@Component({
  selector: 'app-payroll-panel',
  imports: [Button],
  template: `
    <section aria-labelledby="nom-empleados" class="flex flex-col gap-3">
      <h2 id="nom-empleados" class="text-lg font-bold">Empleados</h2>
      <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        @for (e of employees(); track e.id) {
          <li
            class="flex flex-col gap-1 rounded-xl border border-line bg-surface p-3"
            [class.opacity-70]="!e.isActive"
          >
            <p class="font-bold">{{ e.name }}</p>
            <p class="text-sm text-muted">
              {{ e.position || 'Sin cargo' }} · {{ money(e.dailyPayCop) }} por día
            </p>
            <p class="text-sm">
              Debe: <strong [class.text-danger]="e.debtCop > 0">{{ money(e.debtCop) }}</strong>
              @if (e.lastPaidAt) {
                · último pago {{ date(e.lastPaidAt) }}
              }
            </p>
          </li>
        } @empty {
          <li class="text-muted">Aún no hay empleados. Agrega el primero abajo.</li>
        }
      </ul>
    </section>

    <section
      aria-labelledby="nom-pagar"
      class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
    >
      <h2 id="nom-pagar" class="text-lg font-bold">Pagar o adelantar</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label class="flex flex-col gap-1 font-semibold" for="nom-empleado">
          Empleado
          <select
            id="nom-empleado"
            [class]="inputClass"
            [value]="who()"
            (change)="who.set($any($event.target).value)"
          >
            <option value="">Elige…</option>
            @for (e of active(); track e.id) {
              <option [value]="e.id">{{ e.name }}</option>
            }
          </select>
        </label>
        <label class="flex flex-col gap-1 font-semibold" for="nom-dias">
          Días trabajados
          <input
            id="nom-dias"
            inputmode="numeric"
            [class]="inputClass"
            [value]="days()"
            (input)="days.set($any($event.target).value)"
          />
        </label>
        <label class="flex flex-col gap-1 font-semibold" for="nom-bono">
          Bono
          <input
            id="nom-bono"
            inputmode="numeric"
            placeholder="$ 0"
            [class]="inputClass"
            [value]="bonus()"
            (input)="bonus.set($any($event.target).value)"
          />
        </label>
        <label class="flex flex-col gap-1 font-semibold" for="nom-descuento">
          Descontar de lo que debe{{
            selected() ? ' (máx. ' + money(selected()!.debtCop) + ')' : ''
          }}
          <input
            id="nom-descuento"
            inputmode="numeric"
            placeholder="$ 0"
            [class]="inputClass"
            [value]="deduct()"
            (input)="deduct.set($any($event.target).value)"
          />
        </label>
        <label class="flex flex-col gap-1 font-semibold" for="nom-origen">
          Se paga con
          <select
            id="nom-origen"
            [class]="inputClass"
            [value]="paidFrom()"
            (change)="paidFrom.set($any($event.target).value)"
          >
            <option value="CAJA">Efectivo de la caja</option>
            <option value="OTRO">Otro (transferencia…)</option>
          </select>
        </label>
      </div>
      @if (selected(); as e) {
        <p role="status" class="rounded-xl bg-surface-muted px-4 py-3">
          Recibe <strong>{{ money(net()) }}</strong> ({{ num(days()) }} ×
          {{ money(e.dailyPayCop) }} + bono {{ money(num(bonus())) }} − descuento
          {{ money(num(deduct())) }})
        </p>
      }
      <div class="flex flex-wrap gap-2">
        <button appButton type="button" [loading]="busy()" (click)="pay()">Pagar</button>
      </div>
      <div class="flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <label class="flex flex-col gap-1 font-semibold" for="nom-adelanto">
          Adelanto o préstamo
          <input
            id="nom-adelanto"
            inputmode="numeric"
            placeholder="$ 0"
            [class]="inputClass"
            [value]="advanceAmount()"
            (input)="advanceAmount.set($any($event.target).value)"
          />
        </label>
        <button appButton variant="secondary" type="button" [disabled]="busy()" (click)="advance()">
          Dar adelanto
        </button>
      </div>
    </section>

    <section
      aria-labelledby="nom-nuevo"
      class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
    >
      <h2 id="nom-nuevo" class="text-lg font-bold">Nuevo empleado</h2>
      <div class="grid gap-3 sm:grid-cols-4">
        <label class="flex flex-col gap-1 font-semibold" for="emp-nombre">
          Nombre
          <input
            id="emp-nombre"
            [class]="inputClass"
            [value]="newName()"
            (input)="newName.set($any($event.target).value)"
          />
        </label>
        <label class="flex flex-col gap-1 font-semibold" for="emp-cargo">
          Cargo
          <input
            id="emp-cargo"
            [class]="inputClass"
            [value]="newPosition()"
            (input)="newPosition.set($any($event.target).value)"
          />
        </label>
        <label class="flex flex-col gap-1 font-semibold" for="emp-pago">
          Pago por día
          <input
            id="emp-pago"
            inputmode="numeric"
            placeholder="$ 0"
            [class]="inputClass"
            [value]="newDaily()"
            (input)="newDaily.set($any($event.target).value)"
          />
        </label>
        <div class="flex items-end">
          <button
            appButton
            type="button"
            class="w-full"
            [disabled]="busy()"
            (click)="addEmployee()"
          >
            Agregar
          </button>
        </div>
      </div>
    </section>

    <section aria-labelledby="nom-historial" class="flex flex-col gap-2">
      <h2 id="nom-historial" class="text-lg font-bold">Movimientos de hoy</h2>
      <ul class="flex flex-col gap-2">
        @for (x of entries.value()?.entries ?? []; track x.id) {
          <li class="rounded-xl border border-line bg-surface p-3">
            <span class="font-semibold">{{ x.employeeName }}</span> · {{ kind(x.kind) }} ·
            {{ money(x.amountCop) }}
            <span class="text-sm text-muted"
              >· {{ x.note ?? '' }} {{ x.paidFrom === 'CAJA' ? '(de la caja)' : '' }}</span
            >
          </li>
        } @empty {
          <li class="text-muted">Sin pagos hoy.</li>
        }
      </ul>
    </section>
  `,
  host: { class: 'flex flex-col gap-6' },
})
export class PayrollPanel {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly kind = (k: PayrollEntry['kind']) => KIND[k];
  protected readonly date = (iso: string) =>
    new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  protected readonly num = (v: string) => parseCop(v || '0') ?? 0;

  protected readonly data = httpResource<{ employees: Employee[] }>(() => '/api/payroll/employees');
  protected readonly entries = httpResource<{ entries: PayrollEntry[] }>(
    () => `/api/payroll/entries?from=${todayCo()}`,
  );
  protected readonly employees = computed(() => this.data.value()?.employees ?? []);
  protected readonly active = computed(() => this.employees().filter((e) => e.isActive));

  protected readonly who = signal('');
  protected readonly days = signal('1');
  protected readonly bonus = signal('');
  protected readonly deduct = signal('');
  protected readonly paidFrom = signal<PaidFrom>('CAJA');
  protected readonly advanceAmount = signal('');
  protected readonly busy = signal(false);
  protected readonly selected = computed(
    () => this.employees().find((e) => e.id === this.who()) ?? null,
  );
  protected readonly net = computed(() =>
    netPay(
      this.selected()?.dailyPayCop ?? 0,
      this.num(this.days()),
      this.num(this.bonus()),
      this.num(this.deduct()),
    ),
  );

  private async send(url: string, body: object, done: string) {
    this.busy.set(true);
    try {
      await firstValueFrom(this.http.post(url, body));
      this.toasts.show(done);
      this.data.reload();
      this.entries.reload();
      return true;
    } catch (e) {
      this.toasts.show(toApiError(e).message, 'error', 8000);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  protected async pay() {
    const e = this.selected();
    if (!e) return this.toasts.show('Elige el empleado.', 'error');
    const ok = await this.send(
      '/api/payroll/pay',
      {
        employeeId: e.id,
        days: this.num(this.days()),
        bonusCop: this.num(this.bonus()),
        deductCop: this.num(this.deduct()),
        paidFrom: this.paidFrom(),
      },
      `Pago a ${e.name}: ${formatCop(this.net())}.`,
    );
    if (ok) {
      this.bonus.set('');
      this.deduct.set('');
    }
  }

  protected async advance() {
    const e = this.selected();
    const amountCop = this.num(this.advanceAmount());
    if (!e || !amountCop)
      return this.toasts.show('Elige el empleado y escribe el valor del adelanto.', 'error');
    const ok = await this.send(
      '/api/payroll/advance',
      { employeeId: e.id, amountCop, paidFrom: this.paidFrom() },
      `Adelanto de ${formatCop(amountCop)} a ${e.name}.`,
    );
    if (ok) this.advanceAmount.set('');
  }

  protected readonly newName = signal('');
  protected readonly newPosition = signal('');
  protected readonly newDaily = signal('');

  protected async addEmployee() {
    const ok = await this.send(
      '/api/payroll/employees',
      {
        name: this.newName(),
        position: this.newPosition(),
        dailyPayCop: this.num(this.newDaily()),
      },
      `${this.newName().trim()} agregado.`,
    );
    if (ok) {
      this.newName.set('');
      this.newPosition.set('');
      this.newDaily.set('');
    }
  }
}
