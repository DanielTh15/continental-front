import { Dialog } from '@angular/cdk/dialog';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type {
  ContingencyData,
  ContingencyDay,
  ContingencySummary,
  InventoryView,
  PaperExpense,
  PaperIncome,
  PaperInventory,
  PaperSale,
  PaymentMethod,
  WaiterBootstrap,
} from '../../../core/api/types';
import { formatCop } from '../../../core/format/money';
import { Button } from '../../../ui/button';
import { ConfirmDialog, type ConfirmDialogData } from '../../../ui/confirm-dialog';
import { DIALOG_CONFIG } from '../../../ui/dialog-frame';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';
import { hhmmOf, isoAt, longDay } from './contingency-forms';
import { type Entry, EntryDialog, type EntryDialogData, type EntryKind } from './entry.dialog';
import { SaleDialog, type SaleDialogData, variantsOf } from './sale.dialog';

type Tab = 'caja' | 'pedidos' | 'entradas' | 'gastos' | 'inventario' | 'revisar';
type ListKey = Exclude<keyof ContingencyData, 'sales'>;
const LIST_OF: Record<EntryKind, ListKey> = {
  income: 'incomes',
  expense: 'expenses',
  inventory: 'inventory',
};
const UNIT: Record<string, string> = { g: 'g', ml: 'ml', und: 'und' };
const KIND: Record<PaperInventory['kind'], string> = {
  COMPRA: 'Compra',
  MERMA: 'Merma',
  CONTEO: 'Conteo',
};

/** «HH:MM» de un instante y el día siguiente cuando la hora es menor que la de apertura. */
function toIsoFor(day: string, openHHMM: string) {
  return (hhmm: string) => {
    if (hhmm >= openHHMM) return isoAt(day, hhmm);
    const next = new Date(new Date(`${day}T12:00:00Z`).getTime() + 86_400_000)
      .toISOString()
      .slice(0, 10);
    return isoAt(next, hhmm);
  };
}

/**
 * Una jornada en papel: datos de la caja, pedidos, entradas, gastos e inventario, y al final
 * «Revisar y cargar». Cada cambio se guarda solo en el borrador.
 */
@Component({
  selector: 'app-contingency-day-page',
  imports: [PageHeader, Button],
  template: `
    <div class="flex flex-col gap-6">
      @if (day(); as d) {
        <app-page-header
          [title]="'Jornada en papel ' + d.number"
          [description]="long(d.day) + (d.status === 'CARGADA' ? ' · ya cargada ✓' : ' · borrador')"
        >
          <span class="self-center text-muted" role="status" aria-live="polite">{{
            saveState()
          }}</span>
        </app-page-header>

        <div
          class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
          role="tablist"
          aria-label="Partes de la jornada"
        >
          @for (t of tabs(); track t.id) {
            <button
              type="button"
              role="tab"
              class="min-h-14 shrink-0 rounded-xl border-2 px-4 text-lg font-semibold"
              [class.border-primary]="tab() === t.id"
              [class.bg-primary-soft]="tab() === t.id"
              [class.border-line]="tab() !== t.id"
              [attr.aria-selected]="tab() === t.id"
              [attr.id]="'tab-' + t.id"
              (click)="tab.set(t.id)"
            >
              {{ t.label }}
            </button>
          }
        </div>

        <section
          role="tabpanel"
          [attr.aria-labelledby]="'tab-' + tab()"
          class="flex flex-col gap-4"
        >
          @switch (tab()) {
            @case ('caja') {
              <p class="text-muted">Copia la hoja de <b>cierre de caja</b>.</p>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label class="flex flex-col gap-1 font-semibold" for="cd-dia">
                  Día de la jornada
                  <input
                    id="cd-dia"
                    type="date"
                    [class]="inputClass"
                    [disabled]="locked()"
                    [value]="form.day()"
                    (change)="form.day.set(val($event))"
                  />
                </label>
                <label class="flex flex-col gap-1 font-semibold" for="cd-abre">
                  Hora de apertura
                  <input
                    id="cd-abre"
                    type="time"
                    [class]="inputClass"
                    [disabled]="locked()"
                    [value]="form.open()"
                    (change)="form.open.set(val($event))"
                  />
                </label>
                <label class="flex flex-col gap-1 font-semibold" for="cd-cierra">
                  Hora de cierre
                  <input
                    id="cd-cierra"
                    type="time"
                    [class]="inputClass"
                    [disabled]="locked()"
                    [value]="form.close()"
                    (change)="form.close.set(val($event))"
                  />
                </label>
                <label class="flex flex-col gap-1 font-semibold" for="cd-base">
                  Base inicial (efectivo al abrir)
                  <input
                    id="cd-base"
                    type="number"
                    inputmode="numeric"
                    min="0"
                    [class]="inputClass"
                    [disabled]="locked()"
                    [value]="form.float()"
                    (input)="form.float.set(num($event) ?? 0)"
                  />
                </label>
                <label class="flex flex-col gap-1 font-semibold" for="cd-contado">
                  Efectivo contado al cerrar
                  <input
                    id="cd-contado"
                    type="number"
                    inputmode="numeric"
                    min="0"
                    [class]="inputClass"
                    [disabled]="locked()"
                    [value]="form.counted() ?? ''"
                    (input)="form.counted.set(num($event))"
                  />
                </label>
                <label class="flex flex-col gap-1 font-semibold" for="cd-notas">
                  Nota (qué pasó)
                  <input
                    id="cd-notas"
                    [class]="inputClass"
                    [disabled]="locked()"
                    placeholder="Ej.: se fue la luz"
                    [value]="form.notes()"
                    (input)="form.notes.set(val($event))"
                  />
                </label>
              </div>
              @if (!locked()) {
                <div class="flex flex-wrap gap-2">
                  <button
                    appButton
                    size="lg"
                    type="button"
                    [loading]="saving()"
                    (click)="saveHeader()"
                  >
                    Guardar datos de caja
                  </button>
                  <button
                    appButton
                    size="lg"
                    variant="secondary"
                    type="button"
                    (click)="tab.set('pedidos')"
                  >
                    Siguiente: pedidos →
                  </button>
                </div>
              }
            }
            @case ('pedidos') {
              <div class="flex flex-wrap items-center justify-between gap-3">
                <p class="text-muted">
                  Planilla de pedidos · {{ salesCount() }} pedidos · {{ money(salesTotal()) }}
                </p>
                @if (!locked()) {
                  <button appButton size="lg" type="button" (click)="editSale(null)">
                    + Agregar pedido
                  </button>
                }
              </div>
              <ul class="flex flex-col gap-2">
                @for (s of sortedSales(); track s.i) {
                  <li
                    class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
                  >
                    <span>
                      <span class="block font-bold"
                        >Hoja {{ s.sale.paperRef }} · {{ hhmm(s.sale.paperAt) }} ·
                        {{ s.where }}</span
                      >
                      <span class="block text-muted">{{ s.items }}</span>
                      <span class="block"
                        >{{ money(s.total) }} · {{ s.method
                        }}{{ s.sale.tipCop ? ' · propina ' + money(s.sale.tipCop) : '' }}</span
                      >
                    </span>
                    @if (!locked()) {
                      <span class="flex gap-2">
                        <button appButton variant="secondary" type="button" (click)="editSale(s.i)">
                          Corregir
                        </button>
                        <button
                          appButton
                          variant="secondary"
                          type="button"
                          [attr.aria-label]="'Quitar hoja ' + s.sale.paperRef"
                          (click)="removeSale(s.i)"
                        >
                          Quitar
                        </button>
                      </span>
                    }
                  </li>
                } @empty {
                  <li
                    class="rounded-2xl border border-dashed border-line p-6 text-center text-muted"
                  >
                    Aún no hay pedidos digitados.
                  </li>
                }
              </ul>
            }
            @case ('revisar') {
              @if (d.status === 'CARGADA' && d.summary) {
                <p
                  class="rounded-xl border-2 border-success bg-success-soft px-4 py-3"
                  role="status"
                >
                  Jornada cargada. Ya está en ventas, turnos de caja, gastos, inventario e informes
                  con la fecha del papel.
                </p>
              } @else {
                <p class="text-muted">
                  Revisa los totales antes de cargar. Revisar no guarda nada; cargar sí, y ya no se
                  puede editar.
                </p>
                <div class="flex flex-wrap gap-2">
                  <button
                    appButton
                    size="lg"
                    variant="secondary"
                    type="button"
                    [loading]="checking()"
                    (click)="review()"
                  >
                    Revisar totales
                  </button>
                  <button
                    appButton
                    size="lg"
                    type="button"
                    [disabled]="!preview()"
                    (click)="load()"
                  >
                    Cargar jornada
                  </button>
                </div>
                @if (reviewError()) {
                  <p
                    class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3"
                    role="alert"
                  >
                    {{ reviewError() }}
                  </p>
                }
              }
              @if (shown(); as s) {
                <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  @for (c of cards(s); track c.label) {
                    <div
                      class="rounded-2xl border-2 bg-surface p-4"
                      [class.border-line]="!c.alert"
                      [class.border-danger]="c.alert"
                    >
                      <dt class="text-muted">{{ c.label }}</dt>
                      <dd class="text-2xl font-bold tabular-nums">{{ c.value }}</dd>
                    </div>
                  }
                </dl>
              }
              @if (d.status === 'BORRADOR') {
                <button
                  appButton
                  variant="danger"
                  type="button"
                  class="self-start"
                  (click)="discard()"
                >
                  Descartar borrador
                </button>
              }
            }
            @default {
              <div class="flex flex-wrap items-center justify-between gap-3">
                <p class="text-muted">{{ listHint() }}</p>
                @if (!locked()) {
                  <button appButton size="lg" type="button" (click)="editEntry(entryKind(), null)">
                    + Agregar
                  </button>
                }
              </div>
              <ul class="flex flex-col gap-2">
                @for (row of rows(); track row.i) {
                  <li
                    class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
                  >
                    <span>
                      <span class="block font-bold">{{ row.title }}</span>
                      <span class="block text-muted">{{ row.detail }}</span>
                    </span>
                    @if (!locked()) {
                      <span class="flex gap-2">
                        <button
                          appButton
                          variant="secondary"
                          type="button"
                          (click)="editEntry(entryKind(), row.i)"
                        >
                          Corregir
                        </button>
                        <button
                          appButton
                          variant="secondary"
                          type="button"
                          [attr.aria-label]="'Quitar ' + row.title"
                          (click)="removeEntry(entryKind(), row.i)"
                        >
                          Quitar
                        </button>
                      </span>
                    }
                  </li>
                } @empty {
                  <li
                    class="rounded-2xl border border-dashed border-line p-6 text-center text-muted"
                  >
                    Aún no hay nada digitado aquí.
                  </li>
                }
              </ul>
            }
          }
        </section>
      } @else if (res.error()) {
        <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
          No se pudo abrir la jornada.
        </p>
      } @else {
        <p class="text-muted" role="status">Abriendo la jornada…</p>
      }
    </div>
  `,
})
export class ContingencyDayPage {
  readonly id = input.required<string>();
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly hhmm = hhmmOf;
  protected readonly long = longDay;

  protected readonly res = httpResource<ContingencyDay>(() => `/api/contingency/days/${this.id()}`);
  private readonly boot = httpResource<WaiterBootstrap>(() => '/api/bootstrap/mesero');
  private readonly inv = httpResource<InventoryView>(() => '/api/inventory');
  private readonly methods = httpResource<PaymentMethod[]>(() => '/api/payment-methods');

  /** La jornada tal como está (se actualiza con cada guardado). */
  protected readonly day = signal<ContingencyDay | null>(null);
  protected readonly tab = signal<Tab>('caja');
  protected readonly saving = signal(false);
  protected readonly saveState = signal('');
  protected readonly checking = signal(false);
  protected readonly preview = signal<ContingencySummary | null>(null);
  protected readonly reviewError = signal<string | null>(null);
  protected readonly locked = computed(() => this.day()?.status !== 'BORRADOR');

  protected readonly form = {
    day: signal(''),
    open: signal('10:00'),
    close: signal('22:00'),
    float: signal(0),
    counted: signal<number | null>(null),
    notes: signal(''),
  };

  constructor() {
    effect(() => {
      const d = this.res.value();
      if (d) this.setDay(d);
    });
  }

  private setDay(d: ContingencyDay) {
    this.day.set(d);
    this.form.day.set(d.day);
    this.form.open.set(hhmmOf(d.openedAt));
    this.form.close.set(hhmmOf(d.closedAt));
    this.form.float.set(d.openingFloatCop);
    this.form.counted.set(d.countedCashCop);
    this.form.notes.set(d.notes ?? '');
    if (d.status === 'CARGADA') this.tab.set('revisar');
  }

  protected readonly tabs = computed(() => {
    const d = this.day()?.data;
    return [
      { id: 'caja' as const, label: 'Caja' },
      { id: 'pedidos' as const, label: `Pedidos (${d?.sales.length ?? 0})` },
      { id: 'entradas' as const, label: `Entradas (${d?.incomes.length ?? 0})` },
      { id: 'gastos' as const, label: `Gastos (${d?.expenses.length ?? 0})` },
      { id: 'inventario' as const, label: `Inventario (${d?.inventory.length ?? 0})` },
      { id: 'revisar' as const, label: this.locked() ? 'Resumen' : 'Revisar y cargar' },
    ];
  });

  // ---- Pedidos ------------------------------------------------------------------------------

  private readonly priceOf = computed(
    () => new Map(variantsOf(this.boot.value()).map((v) => [v.variantId, v])),
  );
  private saleTotal(s: PaperSale) {
    const p = this.priceOf();
    return s.lines.reduce((t, l) => t + l.qty * (p.get(l.variantId)?.priceCop ?? 0), 0);
  }
  protected readonly salesCount = computed(() => this.day()?.data.sales.length ?? 0);
  protected readonly salesTotal = computed(() =>
    (this.day()?.data.sales ?? []).reduce((t, s) => t + this.saleTotal(s), 0),
  );
  protected readonly sortedSales = computed(() => {
    const tables = new Map(
      (this.boot.value()?.zones ?? []).flatMap((z) => z.tables).map((t) => [t.id, t.label]),
    );
    const methods = new Map((this.methods.value() ?? []).map((m) => [m.id, m.name]));
    const p = this.priceOf();
    return (this.day()?.data.sales ?? [])
      .map((sale, i) => ({
        i,
        sale,
        total: this.saleTotal(sale),
        where:
          sale.type === 'MESA'
            ? `Mesa ${tables.get(sale.tableId ?? '') ?? '?'}`
            : `Para llevar${sale.customerName ? ' · ' + sale.customerName : ''}`,
        items: sale.lines
          .map((l) => `${l.qty} × ${p.get(l.variantId)?.name ?? 'plato'}`)
          .join(', '),
        method: methods.get(sale.methodId) ?? 'medio de pago',
      }))
      .sort((a, b) => a.sale.paperAt.localeCompare(b.sale.paperAt));
  });

  private toIso() {
    return toIsoFor(this.form.day(), this.form.open());
  }
  private lastTime(list: { at?: string; paperAt?: string }[]) {
    const last = list.at(-1);
    return last ? hhmmOf(last.paperAt ?? last.at!) : this.form.open();
  }

  protected editSale(i: number | null) {
    const d = this.day();
    const boot = this.boot.value();
    if (!d || !boot)
      return this.toast.show('Cargando la carta, intenta de nuevo en un momento.', 'error');
    const data: SaleDialogData = {
      toIso: this.toIso(),
      boot,
      methods: this.methods.value() ?? [],
      sale: i === null ? null : d.data.sales[i]!,
      suggestedTime: this.lastTime(d.data.sales),
    };
    this.dialog.open<PaperSale>(SaleDialog, { ...DIALOG_CONFIG, data }).closed.subscribe((s) => {
      if (!s) return;
      const sales = [...d.data.sales];
      if (i === null) sales.push(s);
      else sales[i] = s;
      void this.saveData({ ...d.data, sales });
    });
  }
  protected removeSale(i: number) {
    const d = this.day()!;
    void this.saveData({ ...d.data, sales: d.data.sales.filter((_, k) => k !== i) });
  }

  // ---- Entradas, gastos e inventario ----------------------------------------------------------

  protected readonly entryKind = computed<EntryKind>(() =>
    this.tab() === 'entradas' ? 'income' : this.tab() === 'gastos' ? 'expense' : 'inventory',
  );
  protected readonly listHint = computed(() => {
    const d = this.day()?.data;
    if (!d) return '';
    if (this.tab() === 'entradas')
      return `Efectivo que entró a la caja aparte de las ventas · ${formatCop(d.incomes.reduce((t, x) => t + x.amountCop, 0))}`;
    if (this.tab() === 'gastos')
      return `Formato de ingresos y egresos · ${formatCop(d.expenses.reduce((t, x) => t + x.amountCop, 0))}`;
    return 'Formato de inventario: compras, mermas y conteos. Las ventas descuentan solas por receta.';
  });
  protected readonly rows = computed(() => {
    const d = this.day()?.data;
    if (!d) return [];
    const ing = new Map((this.inv.value()?.ingredients ?? []).map((x) => [x.id, x]));
    let out: { i: number; at: string; title: string; detail: string }[];
    if (this.tab() === 'entradas')
      out = d.incomes.map((x: PaperIncome, i) => ({
        i,
        at: x.at,
        title: `${hhmmOf(x.at)} · ${formatCop(x.amountCop)}`,
        detail: x.reason,
      }));
    else if (this.tab() === 'gastos')
      out = d.expenses.map((x: PaperExpense, i) => ({
        i,
        at: x.at,
        title: `${hhmmOf(x.at)} · ${formatCop(x.amountCop)} · ${x.category}`,
        detail: `${x.description} · ${x.paidFrom === 'CAJA' ? 'salió de la caja' : 'de otro lado'}`,
      }));
    else
      out = d.inventory.map((x: PaperInventory, i) => {
        const g = ing.get(x.ingredientId);
        return {
          i,
          at: x.at,
          title: `${hhmmOf(x.at)} · ${KIND[x.kind]} · ${g?.name ?? 'insumo'}`,
          detail:
            `${x.qty} ${UNIT[g?.unit ?? ''] ?? ''}` +
            (x.kind === 'COMPRA' ? ` · ${formatCop(x.totalCop ?? 0)}` : '') +
            (x.note ? ` · ${x.note}` : ''),
        };
      });
    return out.sort((a, b) => a.at.localeCompare(b.at));
  });

  protected editEntry(kind: EntryKind, i: number | null) {
    const d = this.day();
    if (!d) return;
    const key = LIST_OF[kind];
    const list = d.data[key] as Entry[];
    const data: EntryDialogData = {
      kind,
      toIso: this.toIso(),
      suggestedTime: this.lastTime(list as { at: string }[]),
      ingredients: (this.inv.value()?.ingredients ?? []).filter((x) => x.isActive),
      entry: i === null ? null : list[i]!,
    };
    this.dialog.open<Entry>(EntryDialog, { ...DIALOG_CONFIG, data }).closed.subscribe((e) => {
      if (!e) return;
      const next = [...list];
      if (i === null) next.push(e);
      else next[i] = e;
      void this.saveData({ ...d.data, [key]: next });
    });
  }
  protected removeEntry(kind: EntryKind, i: number) {
    const d = this.day()!;
    const key = LIST_OF[kind];
    void this.saveData({ ...d.data, [key]: (d.data[key] as Entry[]).filter((_, k) => k !== i) });
  }

  // ---- Guardar --------------------------------------------------------------------------------

  /** Guarda los datos de caja. Si cambió el día o la apertura, mueve todas las horas a ese día. */
  protected saveHeader() {
    const d = this.day()!;
    const toIso = this.toIso();
    const move = (iso: string) => toIso(hhmmOf(iso));
    const data: ContingencyData = {
      sales: d.data.sales.map((s) => ({ ...s, paperAt: move(s.paperAt) })),
      incomes: d.data.incomes.map((x) => ({ ...x, at: move(x.at) })),
      expenses: d.data.expenses.map((x) => ({ ...x, at: move(x.at) })),
      inventory: d.data.inventory.map((x) => ({ ...x, at: move(x.at) })),
    };
    void this.saveData(data, true);
  }

  private async saveData(data: ContingencyData, toast = false) {
    const toIso = this.toIso();
    this.saving.set(true);
    this.saveState.set('Guardando…');
    this.preview.set(null);
    try {
      const saved = await firstValueFrom(
        this.http.put<ContingencyDay>(`/api/contingency/days/${this.id()}`, {
          day: this.form.day(),
          openedAt: toIso(this.form.open()),
          closedAt: toIso(this.form.close()),
          openingFloatCop: this.form.float(),
          countedCashCop: this.form.counted(),
          notes: this.form.notes().trim() || null,
          data,
        }),
      );
      this.day.set(saved);
      this.saveState.set('Guardado ✓');
      if (toast) this.toast.show('Datos de caja guardados.');
    } catch (e) {
      this.saveState.set('');
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.saving.set(false);
    }
  }

  // ---- Revisar y cargar -----------------------------------------------------------------------

  protected readonly shown = computed(() => this.day()?.summary ?? this.preview());

  protected cards(s: ContingencySummary) {
    const diff = s.differenceCop;
    return [
      { label: 'Pedidos', value: String(s.salesCount), alert: false },
      { label: 'Ventas', value: formatCop(s.salesCop), alert: false },
      { label: 'Ventas en efectivo (con propina)', value: formatCop(s.cashSalesCop), alert: false },
      { label: 'Gastos', value: formatCop(s.expensesCop), alert: false },
      { label: 'Base inicial', value: formatCop(s.openingFloatCop), alert: false },
      { label: 'Entradas de efectivo', value: formatCop(s.incomesCop), alert: false },
      { label: 'Gastos pagados de la caja', value: formatCop(s.expensesFromCashCop), alert: false },
      { label: 'Efectivo esperado', value: formatCop(s.expectedCashCop), alert: false },
      { label: 'Efectivo contado', value: formatCop(s.countedCashCop), alert: false },
      {
        label: diff === 0 ? 'Diferencia: cuadra' : diff > 0 ? 'Sobrante' : 'Faltante',
        value: formatCop(Math.abs(diff)),
        alert: diff !== 0,
      },
      { label: 'Movimientos de inventario', value: String(s.inventoryMoves), alert: false },
    ];
  }

  protected async review() {
    this.checking.set(true);
    this.reviewError.set(null);
    this.preview.set(null);
    try {
      this.preview.set(
        await firstValueFrom(
          this.http.post<ContingencySummary>(`/api/contingency/days/${this.id()}/preview`, {}),
        ),
      );
    } catch (e) {
      this.reviewError.set(toApiError(e).message);
    } finally {
      this.checking.set(false);
    }
  }

  protected load() {
    const s = this.preview();
    if (!s) return;
    const data: ConfirmDialogData = {
      title: 'Cargar la jornada',
      description: `Se crearán ${s.salesCount} pedidos cobrados por ${formatCop(s.salesCop)}, un turno de caja cerrado y los gastos e inventario, con la hora del papel. Después ya no se puede editar.`,
      confirmLabel: 'Sí, cargar',
      action: () =>
        firstValueFrom(
          this.http.post<ContingencySummary>(`/api/contingency/days/${this.id()}/load`, {}),
        ),
    };
    this.dialog
      .open<{ result: unknown }>(ConfirmDialog, { ...DIALOG_CONFIG, data })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.show('Jornada cargada: ya está en ventas, caja, gastos e inventario.');
        this.res.reload();
      });
  }

  protected discard() {
    const data: ConfirmDialogData = {
      title: 'Descartar el borrador',
      description: 'Se bota lo digitado en esta jornada. No afecta ventas, caja ni inventario.',
      confirmLabel: 'Descartar',
      danger: true,
      action: () => firstValueFrom(this.http.delete(`/api/contingency/days/${this.id()}`)),
    };
    this.dialog
      .open<{ result: unknown }>(ConfirmDialog, { ...DIALOG_CONFIG, data })
      .closed.subscribe((r) => {
        if (r) void this.router.navigateByUrl('/admin/contingencia');
      });
  }

  protected val(e: Event) {
    return (e.target as HTMLInputElement).value;
  }
  protected num(e: Event): number | null {
    const v = (e.target as HTMLInputElement).value;
    return v === '' ? null : Math.max(0, Math.round(Number(v)));
  }
}
