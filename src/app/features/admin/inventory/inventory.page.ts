import { HttpClient, httpResource } from '@angular/common/http';
import {
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChildren,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type {
  CountVariance,
  Ingredient,
  IngredientUnit,
  InventoryMove,
  InventoryView,
  RecipeView,
} from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { formatCop, parseCop } from '../../../core/format/money';
import { Button } from '../../../ui/button';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';

type Tab = 'insumos' | 'recetas' | 'conteo' | 'libro';
const TABS: { id: Tab; label: string }[] = [
  { id: 'insumos', label: 'Insumos' },
  { id: 'recetas', label: 'Recetas' },
  { id: 'conteo', label: 'Conteo' },
  { id: 'libro', label: 'Movimientos' },
];
const UNITS: { id: IngredientUnit; label: string }[] = [
  { id: 'g', label: 'Gramos (g)' },
  { id: 'ml', label: 'Mililitros (ml)' },
  { id: 'und', label: 'Unidades' },
];
const KIND_LABEL: Record<InventoryMove['kind'], string> = {
  COMPRA: 'Compra',
  VENTA: 'Venta',
  REVERSA: 'Devuelto (anulado)',
  MERMA: 'Merma',
  AJUSTE: 'Ajuste por conteo',
};

/** 1.250 g · 3 und */
export function qtyLabel(qty: number, unit: IngredientUnit): string {
  return `${qty.toLocaleString('es-CO')} ${unit}`;
}

/** Costo por unidad: 12500 milésimas → «$ 12,5 / g». */
export function unitCostLabel(milli: number, unit: IngredientUnit): string {
  const pesos = milli / 1000;
  const txt =
    pesos >= 100
      ? formatCop(Math.round(pesos))
      : `$ ${pesos.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;
  return `${txt} / ${unit}`;
}

/** Administración → Inventario: insumos, compras y merma, recetas con costo, conteo y libro. */
@Component({
  selector: 'app-inventory-page',
  imports: [PageHeader, Button],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Inventario"
        description="Insumos, compras, recetas y conteos. Cada venta descuenta su receta sola."
      />

      @if (data.hasValue()) {
        @if (lowStock().length || data.value().soldWithoutRecipe.length) {
          <section
            class="flex flex-col gap-2 rounded-2xl border-2 border-warning bg-warning-soft px-4 py-3"
            aria-labelledby="inv-alertas"
          >
            <h2 id="inv-alertas" class="font-bold">
              <span aria-hidden="true">⚠ </span>Para revisar
            </h2>
            @if (lowStock().length) {
              <p>
                Hay que comprar:
                @for (i of lowStock(); track i.id; let last = $last) {
                  <strong>{{ i.name }}</strong> ({{ qty(i.stockQty, i.unit) }}){{
                    last ? '.' : ', '
                  }}
                }
              </p>
            }
            @if (data.value().soldWithoutRecipe.length) {
              <p>
                Vendidos sin receta esta semana (no descuentan inventario):
                @for (s of data.value().soldWithoutRecipe; track s.variantId; let last = $last) {
                  <strong>{{ s.name }}</strong> ×{{ s.qty }}{{ last ? '.' : ', ' }}
                }
              </p>
            }
          </section>
        }
      }

      <div
        role="tablist"
        aria-label="Partes del inventario"
        class="flex gap-1 overflow-x-auto border-b border-line"
      >
        @for (t of tabs; track t.id; let i = $index) {
          <button
            #tabButton
            type="button"
            role="tab"
            [id]="'inv-pestana-' + t.id"
            [attr.aria-selected]="tab() === t.id"
            aria-controls="inv-panel"
            [tabIndex]="tab() === t.id ? 0 : -1"
            class="min-h-12 shrink-0 border-b-4 px-4 font-semibold"
            [class.border-primary]="tab() === t.id"
            [class.border-transparent]="tab() !== t.id"
            [class.text-muted]="tab() !== t.id"
            (click)="selectTab(t.id)"
            (keydown)="onTabKey($event, i)"
          >
            {{ t.label }}
          </button>
        }
      </div>

      <div
        role="tabpanel"
        id="inv-panel"
        [attr.aria-labelledby]="'inv-pestana-' + tab()"
        class="flex flex-col gap-6"
      >
        @switch (tab()) {
          @case ('insumos') {
            @if (!readOnly()) {
              <section
                aria-labelledby="inv-mov"
                class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
              >
                <h2 id="inv-mov" class="text-lg font-bold">Registrar compra o merma</h2>
                <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <label class="flex flex-col gap-1 font-semibold" for="mov-insumo">
                    Insumo
                    <select
                      id="mov-insumo"
                      [class]="inputClass"
                      [value]="movIngredient()"
                      (change)="movIngredient.set($any($event.target).value)"
                    >
                      <option value="">Elige…</option>
                      @for (i of active(); track i.id) {
                        <option [value]="i.id">{{ i.name }} ({{ i.unit }})</option>
                      }
                    </select>
                  </label>
                  <label class="flex flex-col gap-1 font-semibold" for="mov-tipo">
                    Qué pasó
                    <select
                      id="mov-tipo"
                      [class]="inputClass"
                      [value]="movKind()"
                      (change)="movKind.set($any($event.target).value)"
                    >
                      <option value="compra">Compra</option>
                      <option value="merma">Merma (se dañó o perdió)</option>
                    </select>
                  </label>
                  <label class="flex flex-col gap-1 font-semibold" for="mov-cantidad">
                    Cantidad{{ movUnit() ? ' (' + movUnit() + ')' : '' }}
                    <input
                      id="mov-cantidad"
                      inputmode="numeric"
                      [class]="inputClass"
                      [value]="movQty()"
                      (input)="movQty.set($any($event.target).value)"
                    />
                  </label>
                  @if (movKind() === 'compra') {
                    <label class="flex flex-col gap-1 font-semibold" for="mov-costo">
                      Costo total
                      <input
                        id="mov-costo"
                        inputmode="numeric"
                        placeholder="$ 0"
                        [class]="inputClass"
                        [value]="movCost()"
                        (input)="movCost.set($any($event.target).value)"
                      />
                    </label>
                  } @else {
                    <label class="flex flex-col gap-1 font-semibold" for="mov-motivo">
                      Motivo
                      <input
                        id="mov-motivo"
                        [class]="inputClass"
                        [value]="movReason()"
                        (input)="movReason.set($any($event.target).value)"
                      />
                    </label>
                  }
                  <div class="flex items-end">
                    <button
                      appButton
                      type="button"
                      class="w-full"
                      [loading]="busy()"
                      (click)="registerMove()"
                    >
                      Registrar
                    </button>
                  </div>
                </div>
              </section>
            }

            @if (data.hasValue()) {
              <div class="overflow-x-auto rounded-3xl border border-line bg-surface shadow-md">
                <table class="w-full text-left">
                  <caption class="sr-only">
                    Insumos con su stock y costo
                  </caption>
                  <thead class="border-b border-line text-sm text-muted">
                    <tr>
                      <th scope="col" class="p-3">Insumo</th>
                      <th scope="col" class="p-3 text-right">Hay</th>
                      <th scope="col" class="p-3 text-right">Mínimo</th>
                      <th scope="col" class="p-3 text-right">Costo</th>
                      <th scope="col" class="p-3 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (i of data.value().ingredients; track i.id) {
                      <tr
                        class="border-b border-line last:border-0"
                        [class.opacity-70]="!i.isActive"
                      >
                        <th scope="row" class="p-3 font-semibold">
                          {{ i.name }}
                          @if (i.low) {
                            <span
                              class="ml-1 rounded-full border border-warning bg-warning-soft px-2 text-xs"
                              >Comprar</span
                            >
                          }
                        </th>
                        <td
                          class="p-3 text-right tabular-nums"
                          [class.text-danger]="i.stockQty < 0"
                        >
                          {{ qty(i.stockQty, i.unit) }}
                        </td>
                        <td class="p-3 text-right tabular-nums">{{ qty(i.minQty, i.unit) }}</td>
                        <td class="p-3 text-right tabular-nums">
                          {{ unitCost(i.unitCostMilli, i.unit) }}
                        </td>
                        <td class="p-3 text-right tabular-nums">{{ money(i.valueCop) }}</td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="5" class="p-4 text-muted">
                          Aún no hay insumos. Crea el primero abajo.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="text-sm text-muted">
                Valor total del inventario: <strong>{{ money(totalValue()) }}</strong>
              </p>
            }

            @if (!readOnly()) {
              <section
                aria-labelledby="inv-nuevo"
                class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
              >
                <h2 id="inv-nuevo" class="text-lg font-bold">Nuevo insumo</h2>
                <div class="grid gap-3 sm:grid-cols-4">
                  <label class="flex flex-col gap-1 font-semibold" for="ins-nombre">
                    Nombre
                    <input
                      id="ins-nombre"
                      [class]="inputClass"
                      [value]="newName()"
                      (input)="newName.set($any($event.target).value)"
                    />
                  </label>
                  <label class="flex flex-col gap-1 font-semibold" for="ins-unidad">
                    Se mide en
                    <select
                      id="ins-unidad"
                      [class]="inputClass"
                      [value]="newUnit()"
                      (change)="newUnit.set($any($event.target).value)"
                    >
                      @for (u of units; track u.id) {
                        <option [value]="u.id">{{ u.label }}</option>
                      }
                    </select>
                  </label>
                  <label class="flex flex-col gap-1 font-semibold" for="ins-minimo">
                    Avisar por debajo de
                    <input
                      id="ins-minimo"
                      inputmode="numeric"
                      [class]="inputClass"
                      [value]="newMin()"
                      (input)="newMin.set($any($event.target).value)"
                    />
                  </label>
                  <div class="flex items-end">
                    <button
                      appButton
                      type="button"
                      class="w-full"
                      [loading]="busy()"
                      (click)="createIngredient()"
                    >
                      Crear insumo
                    </button>
                  </div>
                </div>
              </section>
            }
          }

          @case ('recetas') {
            <label class="flex max-w-xl flex-col gap-1 font-semibold" for="rec-plato">
              Plato
              <select
                id="rec-plato"
                [class]="inputClass"
                [value]="variantId()"
                (change)="pickVariant($any($event.target).value)"
              >
                <option value="">Elige un plato…</option>
                @for (r of recipes.value()?.recipes ?? []; track r.variantId) {
                  <option [value]="r.variantId">
                    {{ dish(r) }}{{ r.items.length ? '' : ' · sin receta' }}
                  </option>
                }
              </select>
            </label>

            @if (current(); as r) {
              <section
                aria-labelledby="rec-titulo"
                class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
              >
                <h2 id="rec-titulo" class="text-lg font-bold">Receta de {{ dish(r) }}</h2>
                <p class="text-muted">
                  Lo que lleva UNA unidad del plato. Precio {{ money(r.priceCop) }}.
                </p>
                <ul class="flex flex-col gap-2">
                  @for (it of draft(); track $index; let i = $index) {
                    <li class="flex flex-wrap items-end gap-2">
                      <label
                        class="flex min-w-48 flex-1 flex-col gap-1 text-sm font-semibold"
                        [for]="'rec-insumo-' + i"
                      >
                        Insumo
                        <select
                          [id]="'rec-insumo-' + i"
                          [class]="inputClass"
                          [value]="it.ingredientId"
                          [disabled]="readOnly()"
                          (change)="setItem(i, 'ingredientId', $any($event.target).value)"
                        >
                          <option value="">Elige…</option>
                          @for (g of active(); track g.id) {
                            <option [value]="g.id">{{ g.name }} ({{ g.unit }})</option>
                          }
                        </select>
                      </label>
                      <label
                        class="flex w-28 flex-col gap-1 text-sm font-semibold"
                        [for]="'rec-cant-' + i"
                      >
                        Cantidad
                        <input
                          [id]="'rec-cant-' + i"
                          inputmode="numeric"
                          [class]="inputClass"
                          [value]="it.qty"
                          [disabled]="readOnly()"
                          (input)="setItem(i, 'qty', $any($event.target).value)"
                        />
                      </label>
                      @if (!readOnly()) {
                        <button
                          appButton
                          variant="ghost"
                          type="button"
                          (click)="removeItem(i)"
                          [attr.aria-label]="'Quitar insumo ' + (i + 1)"
                        >
                          Quitar
                        </button>
                      }
                    </li>
                  }
                </ul>
                @if (!readOnly()) {
                  <div class="flex flex-wrap gap-2">
                    <button appButton variant="secondary" type="button" (click)="addItem()">
                      + Insumo
                    </button>
                    <button appButton type="button" [loading]="busy()" (click)="saveRecipe()">
                      Guardar receta
                    </button>
                  </div>
                }
                <p role="status" class="rounded-xl bg-surface-muted px-4 py-3">
                  Costo del plato: <strong>{{ money(r.costCop) }}</strong>
                  @if (r.marginBp !== null) {
                    · margen <strong>{{ percent(r.marginBp) }}</strong>
                  }
                </p>
              </section>
            }

            @if (recipes.hasValue()) {
              <div class="overflow-x-auto rounded-3xl border border-line bg-surface shadow-md">
                <table class="w-full text-left">
                  <caption class="sr-only">
                    Costo y margen de cada plato
                  </caption>
                  <thead class="border-b border-line text-sm text-muted">
                    <tr>
                      <th scope="col" class="p-3">Plato</th>
                      <th scope="col" class="p-3 text-right">Precio</th>
                      <th scope="col" class="p-3 text-right">Costo</th>
                      <th scope="col" class="p-3 text-right">Margen</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of withRecipe(); track r.variantId) {
                      <tr class="border-b border-line last:border-0">
                        <th scope="row" class="p-3 font-semibold">{{ dish(r) }}</th>
                        <td class="p-3 text-right tabular-nums">{{ money(r.priceCop) }}</td>
                        <td class="p-3 text-right tabular-nums">{{ money(r.costCop) }}</td>
                        <td class="p-3 text-right tabular-nums">
                          {{ r.marginBp === null ? '—' : percent(r.marginBp) }}
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="4" class="p-4 text-muted">
                          Ningún plato tiene receta todavía.
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }

          @case ('conteo') {
            <p class="text-muted">
              Cuenta lo que hay de verdad y escríbelo. Al guardar, el inventario queda igual a lo
              contado y ves cuánto faltó o sobró.
            </p>
            @if (data.hasValue()) {
              <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                @for (i of active(); track i.id) {
                  <li class="rounded-xl border border-line bg-surface p-3">
                    <label class="flex flex-col gap-1 font-semibold" [for]="'conteo-' + i.id">
                      {{ i.name }} ({{ i.unit }})
                      <input
                        [id]="'conteo-' + i.id"
                        inputmode="numeric"
                        [class]="inputClass"
                        [placeholder]="'Sistema: ' + i.stockQty"
                        [disabled]="readOnly()"
                        [value]="counts()[i.id] ?? ''"
                        (input)="setCount(i.id, $any($event.target).value)"
                      />
                    </label>
                  </li>
                }
              </ul>
              @if (!readOnly()) {
                <div>
                  <button
                    appButton
                    type="button"
                    [loading]="busy()"
                    [disabled]="!countItems().length"
                    (click)="saveCount()"
                  >
                    Guardar conteo ({{ countItems().length }})
                  </button>
                </div>
              }
            }
            @if (variance(); as v) {
              <section
                aria-labelledby="var-titulo"
                class="overflow-x-auto rounded-3xl border border-line bg-surface shadow-md"
              >
                <h2 id="var-titulo" class="p-3 text-lg font-bold">Resultado del conteo</h2>
                <table class="w-full text-left">
                  <thead class="border-y border-line text-sm text-muted">
                    <tr>
                      <th scope="col" class="p-3">Insumo</th>
                      <th scope="col" class="p-3 text-right">Sistema</th>
                      <th scope="col" class="p-3 text-right">Contado</th>
                      <th scope="col" class="p-3 text-right">Diferencia</th>
                      <th scope="col" class="p-3 text-right">En pesos</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (x of v.variance; track x.ingredientId) {
                      <tr class="border-b border-line last:border-0">
                        <th scope="row" class="p-3 font-semibold">{{ x.name }}</th>
                        <td class="p-3 text-right tabular-nums">
                          {{ qty(x.expectedQty, x.unit) }}
                        </td>
                        <td class="p-3 text-right tabular-nums">{{ qty(x.countedQty, x.unit) }}</td>
                        <td
                          class="p-3 text-right font-semibold tabular-nums"
                          [class.text-danger]="x.diffQty < 0"
                        >
                          {{ x.diffQty > 0 ? '+' : '' }}{{ qty(x.diffQty, x.unit) }}
                        </td>
                        <td class="p-3 text-right tabular-nums">{{ money(x.diffCop) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </section>
            }
          }

          @case ('libro') {
            @if (moves.hasValue()) {
              <div class="overflow-x-auto rounded-3xl border border-line bg-surface shadow-md">
                <table class="w-full text-left">
                  <caption class="sr-only">
                    Últimos movimientos del inventario
                  </caption>
                  <thead class="border-b border-line text-sm text-muted">
                    <tr>
                      <th scope="col" class="p-3">Cuándo</th>
                      <th scope="col" class="p-3">Insumo</th>
                      <th scope="col" class="p-3">Qué</th>
                      <th scope="col" class="p-3 text-right">Cantidad</th>
                      <th scope="col" class="p-3">Nota</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (m of moves.value().moves; track m.id) {
                      <tr class="border-b border-line last:border-0">
                        <td class="p-3 text-sm whitespace-nowrap">{{ when(m.createdAt) }}</td>
                        <td class="p-3 font-semibold">{{ m.ingredientName }}</td>
                        <td class="p-3">{{ kind(m.kind) }}</td>
                        <td class="p-3 text-right tabular-nums" [class.text-danger]="m.qty < 0">
                          {{ m.qty > 0 ? '+' : '' }}{{ m.qty.toLocaleString('es-CO') }}
                        </td>
                        <td class="p-3 text-sm text-muted">{{ m.note ?? '' }}</td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="5" class="p-4 text-muted">Sin movimientos todavía.</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }
        }
      </div>
    </div>
  `,
})
export class InventoryPage {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastService);
  protected readonly readOnly = inject(AuthStore).readOnly;
  protected readonly tabs = TABS;
  protected readonly units = UNITS;
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly qty = qtyLabel;
  protected readonly unitCost = unitCostLabel;
  protected readonly kind = (k: InventoryMove['kind']) => KIND_LABEL[k];
  protected readonly percent = (bp: number) =>
    `${(bp / 100).toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`;
  protected readonly dish = (r: Pick<RecipeView, 'productName' | 'variantName'>) =>
    r.variantName === 'Único' ? r.productName : `${r.productName} · ${r.variantName}`;
  protected readonly when = (iso: string) =>
    new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });

  protected readonly tab = signal<Tab>('insumos');
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');
  protected readonly busy = signal(false);

  protected readonly data = httpResource<InventoryView>(() => '/api/inventory');
  protected readonly recipes = httpResource<{ recipes: RecipeView[] }>(() =>
    this.tab() === 'recetas' ? '/api/inventory/recipes' : undefined,
  );
  protected readonly moves = httpResource<{ moves: InventoryMove[] }>(() =>
    this.tab() === 'libro' ? '/api/inventory/moves' : undefined,
  );

  protected readonly active = computed(() =>
    (this.data.value()?.ingredients ?? []).filter((i) => i.isActive),
  );
  protected readonly lowStock = computed(() => this.active().filter((i) => i.low));
  protected readonly totalValue = computed(() => this.active().reduce((s, i) => s + i.valueCop, 0));

  protected selectTab(t: Tab) {
    this.tab.set(t);
  }
  protected onTabKey(event: KeyboardEvent, i: number) {
    const n = TABS.length;
    const moves: Record<string, number> = {
      ArrowRight: (i + 1) % n,
      ArrowLeft: (i - 1 + n) % n,
      Home: 0,
      End: n - 1,
    };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    this.tab.set(TABS[to]!.id);
    this.tabButtons()[to]?.nativeElement.focus();
  }

  /** Corre una acción con aviso; recarga lo que corresponda. */
  private async act(fn: () => Promise<unknown>, done: string) {
    if (this.busy()) return false;
    this.busy.set(true);
    try {
      await fn();
      this.toasts.show(done);
      return true;
    } catch (e) {
      this.toasts.show(toApiError(e).message, 'error', 8000);
      return false;
    } finally {
      this.busy.set(false);
      this.data.reload();
    }
  }

  // ---- Compra o merma
  protected readonly movIngredient = signal('');
  protected readonly movKind = signal<'compra' | 'merma'>('compra');
  protected readonly movQty = signal('');
  protected readonly movCost = signal('');
  protected readonly movReason = signal('');
  protected readonly movUnit = computed(
    () => this.active().find((i) => i.id === this.movIngredient())?.unit ?? null,
  );

  protected async registerMove() {
    const ingredientId = this.movIngredient();
    const qty = Number(this.movQty());
    if (!ingredientId || !Number.isInteger(qty) || qty <= 0) {
      this.toasts.show('Elige el insumo y escribe la cantidad en números enteros.', 'error');
      return;
    }
    const isBuy = this.movKind() === 'compra';
    const totalCop = parseCop(this.movCost() || '0');
    if (isBuy && totalCop === null) {
      this.toasts.show('Escribe el costo en pesos, como 25.000.', 'error');
      return;
    }
    const ok = await this.act(
      () =>
        firstValueFrom(
          isBuy
            ? this.http.post('/api/inventory/purchases', { ingredientId, qty, totalCop })
            : this.http.post('/api/inventory/waste', {
                ingredientId,
                qty,
                reason: this.movReason(),
              }),
        ),
      isBuy ? 'Compra registrada.' : 'Merma registrada.',
    );
    if (ok) {
      this.movQty.set('');
      this.movCost.set('');
      this.movReason.set('');
    }
  }

  // ---- Nuevo insumo
  protected readonly newName = signal('');
  protected readonly newUnit = signal<IngredientUnit>('g');
  protected readonly newMin = signal('0');

  protected async createIngredient() {
    const minQty = Number(this.newMin() || '0');
    const ok = await this.act(
      () =>
        firstValueFrom(
          this.http.post<Ingredient>('/api/inventory/ingredients', {
            name: this.newName(),
            unit: this.newUnit(),
            minQty: Number.isInteger(minQty) ? minQty : -1,
          }),
        ),
      `Insumo «${this.newName().trim()}» creado.`,
    );
    if (ok) {
      this.newName.set('');
      this.newMin.set('0');
    }
  }

  // ---- Recetas
  protected readonly variantId = signal('');
  protected readonly current = computed(
    () => this.recipes.value()?.recipes.find((r) => r.variantId === this.variantId()) ?? null,
  );
  protected readonly withRecipe = computed(() =>
    (this.recipes.value()?.recipes ?? []).filter((r) => r.items.length),
  );
  protected readonly draft = linkedSignal<{ ingredientId: string; qty: string }[]>(
    () =>
      this.current()?.items.map((i) => ({ ingredientId: i.ingredientId, qty: String(i.qty) })) ??
      [],
  );

  protected pickVariant(id: string) {
    this.variantId.set(id);
  }
  protected addItem() {
    this.draft.update((d) => [...d, { ingredientId: '', qty: '' }]);
  }
  protected removeItem(i: number) {
    this.draft.update((d) => d.filter((_, j) => j !== i));
  }
  protected setItem(i: number, key: 'ingredientId' | 'qty', value: string) {
    this.draft.update((d) => d.map((x, j) => (j === i ? { ...x, [key]: value } : x)));
  }

  protected async saveRecipe() {
    const items = this.draft()
      .filter((x) => x.ingredientId)
      .map((x) => ({ ingredientId: x.ingredientId, qty: Number(x.qty) }));
    if (items.some((x) => !Number.isInteger(x.qty) || x.qty <= 0)) {
      this.toasts.show('Cada insumo necesita una cantidad entera mayor que cero.', 'error');
      return;
    }
    await this.act(
      () => firstValueFrom(this.http.put(`/api/inventory/recipes/${this.variantId()}`, { items })),
      'Receta guardada.',
    );
    this.recipes.reload();
  }

  // ---- Conteo
  protected readonly counts = signal<Record<string, string>>({});
  protected readonly variance = signal<CountVariance | null>(null);
  protected readonly countItems = computed(() =>
    Object.entries(this.counts())
      .filter(([, v]) => v.trim() !== '')
      .map(([ingredientId, v]) => ({ ingredientId, countedQty: Number(v) })),
  );

  protected setCount(id: string, value: string) {
    this.counts.update((c) => ({ ...c, [id]: value }));
  }

  protected async saveCount() {
    const items = this.countItems();
    if (items.some((x) => !Number.isInteger(x.countedQty) || x.countedQty < 0)) {
      this.toasts.show('Escribe lo contado en números enteros.', 'error');
      return;
    }
    await this.act(async () => {
      const v = await firstValueFrom(
        this.http.post<CountVariance>('/api/inventory/counts', { items }),
      );
      this.variance.set(v);
      this.counts.set({});
    }, 'Conteo guardado.');
  }
}
