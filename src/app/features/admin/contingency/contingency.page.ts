import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type {
  ContingencyDay,
  ContingencyDayItem,
  InventoryView,
  PaymentMethod,
  WaiterBootstrap,
} from '../../../core/api/types';
import { printSheets } from '../../../core/print/sheet';
import { Button } from '../../../ui/button';
import { EmptyState } from '../../../ui/empty-state';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';
import { todayCo } from '../../backoffice/expenses.panel';
import { buildSheet, FORMS, type FormKind, isoAt, longDay } from './contingency-forms';

/**
 * Administración → Modo contingencia. Para cuando la app falle (sin luz, sin internet): 1) imprimir
 * los formatos y llenarlos a mano; 2) cuando vuelva, digitar la jornada en papel para que entre a
 * ventas, caja, gastos, inventario e informes con la fecha y hora del papel.
 */
@Component({
  selector: 'app-contingency-page',
  imports: [PageHeader, Button, EmptyState, RouterLink],
  template: `
    <div class="flex flex-col gap-8">
      <app-page-header
        title="Modo contingencia"
        description="Si la app falla, el día se lleva en papel. Después lo digitas aquí y todo queda en ventas, caja, gastos, inventario e informes."
      />

      <ol class="grid gap-3 sm:grid-cols-3" aria-label="Cómo funciona">
        @for (s of steps; track s.n) {
          <li class="flex gap-3 rounded-2xl border border-line bg-surface p-4">
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-on-primary"
              aria-hidden="true"
              >{{ s.n }}</span
            >
            <p>
              <b>{{ s.title }}</b><br /><span class="text-muted">{{ s.text }}</span>
            </p>
          </li>
        }
      </ol>

      <section aria-labelledby="cont-formatos" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="cont-formatos" class="text-xl font-bold">1. Formatos para imprimir</h2>
            <p class="text-muted">Imprímelos hoy y guárdalos en la caja. En hoja carta o PDF.</p>
          </div>
          <button appButton size="lg" type="button" [loading]="printing()" (click)="print(null)">
            Imprimir todos
          </button>
        </div>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          @for (f of forms; track f.kind) {
            <button
              type="button"
              class="flex min-h-24 items-center gap-4 rounded-2xl border-2 border-line bg-surface p-4 text-left hover:border-primary focus-visible:border-primary"
              [disabled]="printing()"
              (click)="print(f.kind)"
            >
              <span class="text-4xl" aria-hidden="true">{{ f.icon }}</span>
              <span>
                <span class="block text-lg font-bold">{{ f.title }}</span>
                <span class="block text-muted">{{ f.text }}</span>
              </span>
            </button>
          }
        </div>
      </section>

      <section aria-labelledby="cont-jornadas" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="cont-jornadas" class="text-xl font-bold">2. Digitar lo que se hizo en papel</h2>
            <p class="text-muted">
              Una jornada por cada día (o turno) sin sistema. Queda como borrador hasta que la
              cargues.
            </p>
          </div>
          <button appButton size="lg" type="button" [loading]="creating()" (click)="create()">
            + Nueva jornada en papel
          </button>
        </div>

        @if (days.error()) {
          <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            No se pudieron cargar las jornadas.
          </p>
        }
        @for (d of days.value()?.days ?? []; track d.id) {
          <a
            class="flex min-h-20 flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-line bg-surface p-4 hover:border-primary"
            [routerLink]="['/admin/contingencia', d.id]"
          >
            <span>
              <span class="block text-lg font-bold"
                >Jornada {{ d.number }} · {{ long(d.day) }}</span
              >
              <span class="block text-muted">{{ counts(d) }}</span>
            </span>
            <span
              class="rounded-full border-2 px-3 py-1 font-semibold"
              [class.border-primary]="d.status === 'BORRADOR'"
              [class.border-success]="d.status === 'CARGADA'"
            >
              {{ d.status === 'BORRADOR' ? 'Borrador: falta cargar' : 'Cargada ✓' }}
            </span>
          </a>
        } @empty {
          @if (days.hasValue()) {
            <app-empty-state
              icon="📝"
              title="No hay jornadas en papel"
              text="Cuando un día se lleve en papel, toca «Nueva jornada en papel» y digita los formatos."
            />
          }
        }
      </section>
    </div>
  `,
})
export class ContingencyPage {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly forms = FORMS;
  protected readonly long = longDay;
  protected readonly steps = [
    { n: 1, title: 'Imprime los formatos', text: 'Antes de que haga falta.' },
    { n: 2, title: 'Llena el papel', text: 'Pedidos, gastos, inventario y cierre.' },
    { n: 3, title: 'Digita y carga', text: 'Cuando la app vuelva, con la hora del papel.' },
  ];
  protected readonly days = httpResource<{ days: ContingencyDayItem[] }>(
    () => '/api/contingency/days',
  );
  protected readonly printing = signal(false);
  protected readonly creating = signal(false);

  protected counts(d: ContingencyDayItem) {
    return `${d.salesCount} pedidos · ${d.incomesCount} entradas · ${d.expensesCount} gastos · ${d.inventoryCount} de inventario`;
  }

  /** Imprime un formato (o todos) con la carta, los insumos y los medios de pago vigentes. */
  protected async print(kind: FormKind | null) {
    this.printing.set(true);
    try {
      const [boot, inv, methods] = await Promise.all([
        firstValueFrom(this.http.get<WaiterBootstrap>('/api/bootstrap/mesero')),
        firstValueFrom(this.http.get<InventoryView>('/api/inventory')),
        firstValueFrom(this.http.get<PaymentMethod[]>('/api/payment-methods')),
      ]);
      const data = { boot, ingredients: inv.ingredients, methods };
      const kinds = kind ? [kind] : this.forms.map((f) => f.kind);
      printSheets(
        boot.tenant.name,
        kinds.map((k) => buildSheet(k, data)),
      );
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.printing.set(false);
    }
  }

  /** Nueva jornada: ayer de 10:00 a 22:00 (se cambia en el primer paso). */
  protected async create() {
    this.creating.set(true);
    try {
      const day = new Date(new Date(`${todayCo()}T12:00:00Z`).getTime() - 86_400_000)
        .toISOString()
        .slice(0, 10);
      const created = await firstValueFrom(
        this.http.post<ContingencyDay>('/api/contingency/days', {
          day,
          openedAt: isoAt(day, '10:00'),
          closedAt: isoAt(day, '22:00'),
          openingFloatCop: 0,
          countedCashCop: null,
          notes: null,
          data: { sales: [], incomes: [], expenses: [], inventory: [] },
        }),
      );
      await this.router.navigate(['/admin/contingencia', created.id]);
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.creating.set(false);
    }
  }
}
