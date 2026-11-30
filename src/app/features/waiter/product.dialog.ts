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
                    class="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-xl border-2 px-3"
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
              <div class="flex flex-col gap-2">
                @for (mo of g.modifiers; track mo.id) {
                  <label
                    class="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-xl border-2 px-3"
                    [class]="picked().has(mo.id) ? 'border-primary bg-primary-soft' : 'border-line'"
                  >
                    <span class="flex items-center gap-2">
                      <input
                        type="checkbox"
                        class="size-5 accent-primary"
                        [attr.aria-describedby]="'regla-' + g.id"
                        [checked]="picked().has(mo.id)"
                        [disabled]="
                          g.maxSelect > 1 && !picked().has(mo.id) && countIn(g) >= g.maxSelect
                        "
                        (change)="toggle(g, mo.id)"
                      />
                      {{ mo.name }}
                    </span>
                    @if (mo.priceDeltaCop) {
                      <span class="tabular-nums">+{{ money(mo.priceDeltaCop) }}</span>
                    }
                  </label>
                }
              </div>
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
  protected readonly picked = signal(new Set<string>());
  protected readonly qty = signal(1);
  protected readonly notes = signal('');

  private readonly variant = computed(() =>
    this.data.product.variants.find((v) => v.id === this.variantId())!,
  );
  private readonly modifiers = computed(() =>
    this.data.groups.flatMap((g) => g.modifiers.filter((m) => this.picked().has(m.id))),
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

  protected countIn(g: Group) {
    const set = this.picked();
    return g.modifiers.filter((m) => set.has(m.id)).length;
  }

  protected rule(g: Group) {
    if (g.minSelect > 0 && g.minSelect === g.maxSelect)
      return g.minSelect === 1 ? 'Obligatorio: elige una' : `Obligatorio: elige ${g.minSelect}`;
    if (g.minSelect > 0) return `Elige de ${g.minSelect} a ${g.maxSelect}`;
    return g.maxSelect === 1 ? 'Opcional: hasta una' : `Opcional: hasta ${g.maxSelect}`;
  }

  /** En un grupo de una sola opción, elegir otra reemplaza la anterior. */
  protected toggle(g: Group, id: string) {
    this.picked.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else {
        if (g.maxSelect === 1) for (const m of g.modifiers) n.delete(m.id);
        n.add(id);
      }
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
