import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import type { PaperSale, PaymentMethod, WaiterBootstrap } from '../../../core/api/types';
import { formatCop } from '../../../core/format/money';
import { matchesProduct } from '../../../core/format/search';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { INPUT_CLASS } from '../../../ui/field';
import { hhmmOf } from './contingency-forms';

export interface SaleDialogData {
  /** «13:05» → ISO de la jornada (después de medianoche cuenta como el día siguiente). */
  toIso: (hhmm: string) => string;
  boot: WaiterBootstrap;
  methods: PaymentMethod[];
  sale: PaperSale | null;
  /** Hora sugerida para un pedido nuevo (la del último digitado). */
  suggestedTime: string;
}

interface Line {
  variantId: string;
  name: string;
  priceCop: number;
  qty: number;
}

/** Variantes de la carta con su nombre para mostrar y su precio. */
export function variantsOf(boot: WaiterBootstrap | null | undefined) {
  return (boot?.menu.categories ?? []).flatMap((c) =>
    c.products.flatMap((p) =>
      p.variants.map((v) => ({
        variantId: v.id,
        name: v.name === 'Único' ? p.name : `${p.name} · ${v.name}`,
        priceCop: v.priceCop,
        product: p,
        category: c.name,
      })),
    ),
  );
}

/** Un pedido de la planilla de papel: hoja, hora, mesa, platos y cómo pagó. */
@Component({
  selector: 'app-contingency-sale-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame
      [title]="data.sale ? 'Corregir pedido de papel' : 'Pedido de papel'"
      subtitle="Copia un renglón de la planilla de pedidos."
    >
      <div class="flex flex-col gap-4">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="flex flex-col gap-1 font-semibold" for="cs-hoja">
            Número de la hoja o renglón
            <input
              id="cs-hoja"
              [class]="inputClass"
              [value]="ref()"
              (input)="ref.set(val($event))"
            />
          </label>
          <label class="flex flex-col gap-1 font-semibold" for="cs-hora">
            Hora del pedido
            <input
              id="cs-hora"
              type="time"
              [class]="inputClass"
              [value]="time()"
              (change)="time.set(val($event))"
            />
          </label>
        </div>

        <div class="flex flex-wrap gap-2" role="group" aria-label="Tipo de pedido">
          @for (t of types; track t.value) {
            <button
              type="button"
              class="min-h-14 flex-1 rounded-xl border-2 px-4 text-lg font-semibold"
              [class.border-primary]="type() === t.value"
              [class.bg-primary-soft]="type() === t.value"
              [class.border-line]="type() !== t.value"
              [attr.aria-pressed]="type() === t.value"
              (click)="type.set(t.value)"
            >
              {{ t.label }}
            </button>
          }
        </div>
        @if (type() === 'MESA') {
          <label class="flex flex-col gap-1 font-semibold" for="cs-mesa">
            Mesa
            <select
              id="cs-mesa"
              [class]="inputClass"
              [value]="tableId()"
              (change)="tableId.set(val($event))"
            >
              <option value="">Elige la mesa…</option>
              @for (t of tables; track t.id) {
                <option [value]="t.id">{{ t.label }}</option>
              }
            </select>
          </label>
        } @else {
          <label class="flex flex-col gap-1 font-semibold" for="cs-cliente">
            Nombre del cliente (opcional)
            <input
              id="cs-cliente"
              [class]="inputClass"
              [value]="customer()"
              (input)="customer.set(val($event))"
            />
          </label>
        }

        <label class="flex flex-col gap-1 font-semibold" for="cs-buscar">
          Buscar plato
          <input
            id="cs-buscar"
            type="search"
            [class]="inputClass"
            [value]="query()"
            (input)="query.set(val($event))"
          />
        </label>
        <ul class="flex max-h-56 flex-col gap-1 overflow-y-auto" aria-label="Platos de la carta">
          @for (v of found(); track v.variantId) {
            <li>
              <button
                type="button"
                class="flex min-h-13 w-full items-center justify-between rounded-lg border border-line px-3 text-left hover:border-primary"
                (click)="add(v)"
              >
                <span>{{ v.name }}</span><span class="tabular-nums">{{ money(v.priceCop) }} +</span>
              </button>
            </li>
          }
        </ul>

        <section aria-labelledby="cs-lineas">
          <h3 id="cs-lineas" class="font-bold">En el pedido · {{ money(total()) }}</h3>
          <ul class="flex flex-col gap-1">
            @for (l of lines(); track l.variantId) {
              <li class="flex items-center justify-between gap-2">
                <span>{{ l.qty }} × {{ l.name }}</span>
                <span class="flex items-center gap-1">
                  <button
                    appButton
                    variant="secondary"
                    type="button"
                    [attr.aria-label]="'Quitar uno de ' + l.name"
                    (click)="dec(l.variantId)"
                  >
                    −
                  </button>
                  <button
                    appButton
                    variant="secondary"
                    type="button"
                    [attr.aria-label]="'Agregar uno de ' + l.name"
                    (click)="add(l)"
                  >
                    +
                  </button>
                </span>
              </li>
            } @empty {
              <li class="text-muted">Toca los platos de la carta para anotarlos.</li>
            }
          </ul>
        </section>

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 font-semibold">Pagó con</legend>
          <div class="flex flex-wrap gap-2">
            @for (m of methods; track m.id) {
              <button
                type="button"
                class="min-h-14 rounded-xl border-2 px-4 text-lg font-semibold"
                [class.border-primary]="methodId() === m.id"
                [class.bg-primary-soft]="methodId() === m.id"
                [class.border-line]="methodId() !== m.id"
                [attr.aria-pressed]="methodId() === m.id"
                (click)="methodId.set(m.id)"
              >
                {{ m.name }}
              </button>
            }
          </div>
        </fieldset>
        <label class="flex flex-col gap-1 font-semibold" for="cs-propina">
          Propina (si la anotaron)
          <input
            id="cs-propina"
            type="number"
            inputmode="numeric"
            min="0"
            [class]="inputClass"
            [value]="tip() || ''"
            (input)="tip.set(+val($event) || 0)"
          />
        </label>

        @if (error()) {
          <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            {{ error() }}
          </p>
        }
      </div>
      <div actions class="contents">
        <button appButton variant="secondary" type="button" (click)="ref_.close()">Cancelar</button>
        <button appButton type="button" (click)="save()">Guardar pedido</button>
      </div>
    </app-dialog-frame>
  `,
})
export class SaleDialog {
  protected readonly data = inject<SaleDialogData>(DIALOG_DATA);
  protected readonly ref_ = inject(DialogRef<PaperSale>);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly types = [
    { value: 'MESA' as const, label: 'Mesa' },
    { value: 'LLEVAR' as const, label: 'Para llevar' },
  ];
  protected readonly methods = this.data.methods.filter((m) => m.isActive);
  protected readonly tables = this.data.boot.zones.flatMap((z) => z.tables);
  private readonly variants = variantsOf(this.data.boot);

  private readonly s = this.data.sale;
  protected readonly ref = signal(this.s?.paperRef ?? '');
  protected readonly time = signal(this.s ? hhmmOf(this.s.paperAt) : this.data.suggestedTime);
  protected readonly type = signal<'MESA' | 'LLEVAR'>(this.s?.type ?? 'MESA');
  protected readonly tableId = signal(this.s?.tableId ?? '');
  protected readonly customer = signal(this.s?.customerName ?? '');
  protected readonly methodId = signal(
    this.s?.methodId ?? this.methods.find((m) => m.isCash)?.id ?? this.methods[0]?.id ?? '',
  );
  protected readonly tip = signal(this.s?.tipCop ?? 0);
  protected readonly lines = signal<Line[]>(
    (this.s?.lines ?? []).map((l) => {
      const v = this.variants.find((x) => x.variantId === l.variantId);
      return {
        variantId: l.variantId,
        qty: l.qty,
        name: v?.name ?? 'Plato que ya no está en la carta',
        priceCop: v?.priceCop ?? 0,
      };
    }),
  );
  protected readonly query = signal('');
  protected readonly found = computed(() => {
    const q = this.query().trim();
    return (
      q ? this.variants.filter((v) => matchesProduct(v.product, v.category, q)) : this.variants
    ).slice(0, 30);
  });
  protected readonly total = computed(() =>
    this.lines().reduce((s, l) => s + l.qty * l.priceCop, 0),
  );
  protected readonly error = signal<string | null>(null);

  protected val(e: Event) {
    return (e.target as HTMLInputElement).value;
  }
  protected add(v: Pick<Line, 'variantId' | 'name' | 'priceCop'>) {
    this.lines.update((ls) =>
      ls.some((l) => l.variantId === v.variantId)
        ? ls.map((l) => (l.variantId === v.variantId ? { ...l, qty: Math.min(99, l.qty + 1) } : l))
        : [...ls, { variantId: v.variantId, name: v.name, priceCop: v.priceCop, qty: 1 }],
    );
  }
  protected dec(id: string) {
    this.lines.update((ls) =>
      ls.map((l) => (l.variantId === id ? { ...l, qty: l.qty - 1 } : l)).filter((l) => l.qty > 0),
    );
  }

  protected save() {
    const ref = this.ref().trim();
    if (!ref) return this.error.set('Escribe el número de la hoja o renglón.');
    if (!this.time()) return this.error.set('Escribe la hora del pedido.');
    if (!this.lines().length) return this.error.set('Agrega al menos un plato.');
    if (!this.methodId()) return this.error.set('Elige con qué pagó.');
    const isMesa = this.type() === 'MESA';
    if (isMesa && !this.tableId()) return this.error.set('Elige la mesa (o marca «Para llevar»).');
    this.ref_.close({
      paperRef: ref,
      paperAt: this.data.toIso(this.time()),
      type: this.type(),
      tableId: isMesa ? this.tableId() || null : null,
      customerName: isMesa ? null : this.customer().trim() || null,
      lines: this.lines().map((l) => ({ variantId: l.variantId, qty: l.qty })),
      methodId: this.methodId(),
      tipCop: Math.max(0, Math.round(this.tip())),
    });
  }
}
