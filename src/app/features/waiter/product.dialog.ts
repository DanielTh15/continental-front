import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import type { WaiterBootstrap, WaiterProduct } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { DialogFrame } from '../../ui/dialog-frame';
import { INPUT_CLASS } from '../../ui/field';
import { type DraftLine, unitPrice } from './orders.service';

type Group = WaiterBootstrap['menu']['modifierGroups'][number];

export interface ProductDialogData {
  product: WaiterProduct;
  groups: Group[];
}

/** Elegir tamaño, adiciones, cantidad y nota de un plato antes de sumarlo al pedido. */
@Component({
  selector: 'app-product-dialog',
  imports: [DialogFrame, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame [title]="data.product.name" [subtitle]="data.product.description">
        <div class="flex flex-col gap-5">
          @if (data.product.variants.length > 1) {
            <fieldset>
              <legend class="mb-2 font-bold">Tamaño</legend>
              <div class="grid grid-cols-2 gap-2">
                @for (v of data.product.variants; track v.id) {
                  <label
                    class="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-full border-2 px-4"
                    [class]="
                      v.id === variantId() ? 'border-primary bg-primary-soft' : 'border-line'
                    "
                  >
                    <span class="flex items-center gap-2">
                      <input
                        type="radio"
                        name="variante"
                        class="size-5 accent-primary"
                        [checked]="v.id === variantId()"
                        (change)="variantId.set(v.id)"
                      />
                      {{ v.name }}
                    </span>
                    <span class="tabular-nums">{{ money(v.priceCop) }}</span>
                  </label>
                }
              </div>
            </fieldset>
          }

          @for (g of data.groups; track g.id) {
            <fieldset>
              <legend class="mb-1 font-bold">{{ g.name }}</legend>
              <p class="mb-2 text-sm text-muted" [id]="'regla-' + g.id">{{ rule(g) }}</p>
              <ul class="flex flex-col gap-2">
                @for (mo of g.modifiers; track mo.id) {
                  <li
                    class="flex min-h-12 items-center justify-between gap-2 rounded-full border-2 px-4"
                    [class]="units(mo.id) ? 'border-primary bg-primary-soft' : 'border-line'"
                  >
                    <span>
                      {{ mo.name }}
                      @if (mo.priceDeltaCop) {
                        <span class="text-sm text-muted tabular-nums">
                          +{{ money(mo.priceDeltaCop) }}</span
                        >
                      }
                    </span>
                    @if (g.maxSelect === 1) {
                      <input
                        type="checkbox"
                        class="size-6 accent-primary"
                        [attr.aria-label]="mo.name"
                        [attr.aria-describedby]="'regla-' + g.id"
                        [checked]="units(mo.id) > 0"
                        (change)="pickOne(g, mo.id)"
                      />
                    } @else {
                      <span
                        class="flex items-center gap-1"
                        role="group"
                        [attr.aria-label]="mo.name"
                      >
                        @if (units(mo.id)) {
                          <button
                            appButton
                            variant="secondary"
                            type="button"
                            [attr.aria-label]="'Una ' + mo.name + ' menos'"
                            (click)="step(g, mo.id, -1)"
                          >
                            −
                          </button>
                          <span class="min-w-6 text-center font-bold tabular-nums">{{
                            units(mo.id)
                          }}</span>
                        }
                        <button
                          appButton
                          variant="secondary"
                          type="button"
                          [attr.aria-label]="'Agregar ' + mo.name"
                          [attr.aria-describedby]="'regla-' + g.id"
                          [disabled]="countIn(g) >= g.maxSelect || units(mo.id) >= 10"
                          (click)="step(g, mo.id, 1)"
                        >
                          +
                        </button>
                      </span>
                    }
                  </li>
                }
              </ul>
            </fieldset>
          }

          <div>
            <label for="plato-nota" class="mb-1 block font-bold">Nota para cocina</label>
            <input
              id="plato-nota"
              type="text"
              maxlength="140"
              [class]="inputClass"
              placeholder="Ej.: sin cebolla, término medio"
              [value]="notes()"
              (input)="notes.set($any($event.target).value)"
            />
          </div>

          <div class="flex items-center justify-between gap-3">
            <span class="font-bold" id="cantidad-label">Cantidad</span>
            <div class="flex items-center gap-2" role="group" aria-labelledby="cantidad-label">
              <button
                appButton
                variant="secondary"
                type="button"
                aria-label="Quitar uno"
                [disabled]="qty() <= 1"
                (click)="qty.set(qty() - 1)"
              >
                −
              </button>
              <span class="min-w-8 text-center text-xl font-bold tabular-nums" aria-live="polite">{{
                qty()
              }}</span>
              <button
                appButton
                variant="secondary"
                type="button"
                aria-label="Agregar uno"
                [disabled]="qty() >= 99"
                (click)="qty.set(qty() + 1)"
              >
                +
              </button>
            </div>
          </div>

          @if (missing()) {
            <p class="text-sm font-semibold" role="status">
              <span aria-hidden="true" class="text-danger">! </span>{{ missing() }}
            </p>
          }
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [disabled]="!!missing()">
            Agregar · {{ money(total()) }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class ProductDialog {
  protected readonly data = inject<ProductDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<Omit<DraftLine, 'key'>>);
  protected readonly money = formatCop;
  protected readonly inputClass = INPUT_CLASS;
  protected readonly variantId = signal(this.data.product.variants[0]!.id);
  /** Unidades elegidas de cada adición. */
  protected readonly picked = signal(new Map<string, number>());
  protected readonly qty = signal(1);
  protected readonly notes = signal('');

  private readonly variant = computed(() =>
    this.data.product.variants.find((v) => v.id === this.variantId())!,
  );
  private readonly modifiers = computed(() =>
    this.data.groups.flatMap((g) =>
      g.modifiers.flatMap((m) => {
        const qty = this.picked().get(m.id) ?? 0;
        return qty ? [{ ...m, qty }] : [];
      }),
    ),
  );
  protected readonly total = computed(
    () => this.qty() * unitPrice({ variant: this.variant(), modifiers: this.modifiers() }),
  );
  /** Primer grupo al que le faltan opciones obligatorias. */
  protected readonly missing = computed(() => {
    const g = this.data.groups.find((x) => this.countIn(x) < x.minSelect);
    return g
      ? `Elige ${g.minSelect === 1 ? 'una opción' : g.minSelect + ' opciones'} en ${g.name}`
      : null;
  });

  protected units(id: string) {
    return this.picked().get(id) ?? 0;
  }

  /** Unidades elegidas en el grupo: es lo que cuenta contra su mínimo y su máximo. */
  protected countIn(g: Group) {
    return g.modifiers.reduce((s, m) => s + this.units(m.id), 0);
  }

  protected rule(g: Group) {
    if (g.minSelect > 0 && g.minSelect === g.maxSelect)
      return g.minSelect === 1 ? 'Obligatorio: elige una' : `Obligatorio: elige ${g.minSelect}`;
    if (g.minSelect > 0) return `Elige de ${g.minSelect} a ${g.maxSelect}`;
    return g.maxSelect === 1 ? 'Opcional: hasta una' : `Opcional: hasta ${g.maxSelect} en total`;
  }

  /** En un grupo de una sola opción, elegir otra reemplaza la anterior. */
  protected pickOne(g: Group, id: string) {
    this.picked.update((s) => {
      const n = new Map(s);
      const had = n.has(id);
      for (const m of g.modifiers) n.delete(m.id);
      if (!had) n.set(id, 1);
      return n;
    });
  }

  protected step(g: Group, id: string, by: 1 | -1) {
    if (by > 0 && (this.countIn(g) >= g.maxSelect || this.units(id) >= 10)) return;
    this.picked.update((s) => {
      const n = new Map(s);
      const next = (n.get(id) ?? 0) + by;
      if (next > 0) n.set(id, next);
      else n.delete(id);
      return n;
    });
  }

  protected onSubmit(event: Event) {
    event.preventDefault();
    if (this.missing()) return;
    this.ref.close({
      product: this.data.product,
      variant: this.variant(),
      modifiers: this.modifiers(),
      qty: this.qty(),
      notes: this.notes().trim(),
    });
  }
}
