import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type Ingredient,
  type PaidFrom,
  type PaperExpense,
  type PaperIncome,
  type PaperInventory,
} from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { INPUT_CLASS } from '../../../ui/field';
import { hhmmOf } from './contingency-forms';

export type EntryKind = 'income' | 'expense' | 'inventory';
export type Entry = PaperIncome | PaperExpense | PaperInventory;

export interface EntryDialogData {
  kind: EntryKind;
  /** «13:05» → ISO de la jornada (después de medianoche cuenta como el día siguiente). */
  toIso: (hhmm: string) => string;
  suggestedTime: string;
  ingredients: Ingredient[];
  entry: Entry | null;
}

const TITLES: Record<EntryKind, string> = {
  income: 'Entrada de efectivo',
  expense: 'Gasto',
  inventory: 'Movimiento de inventario',
};
const UNIT: Record<string, string> = { g: 'gramos', ml: 'ml', und: 'unidades' };

/** Un renglón de los formatos de ingresos y egresos o de inventario. */
@Component({
  selector: 'app-contingency-entry-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame [title]="title" subtitle="Copia el renglón tal como está en el papel.">
      <div class="flex flex-col gap-4">
        <label class="flex flex-col gap-1 font-semibold" for="ce-hora">
          Hora
          <input
            id="ce-hora"
            type="time"
            [class]="inputClass"
            [value]="time()"
            (change)="time.set(val($event))"
          />
        </label>

        @switch (data.kind) {
          @case ('inventory') {
            <div class="flex flex-wrap gap-2" role="group" aria-label="Qué pasó con el insumo">
              @for (k of invKinds; track k.value) {
                <button
                  type="button"
                  class="min-h-14 flex-1 rounded-xl border-2 px-4 text-lg font-semibold"
                  [class.border-primary]="invKind() === k.value"
                  [class.bg-primary-soft]="invKind() === k.value"
                  [class.border-line]="invKind() !== k.value"
                  [attr.aria-pressed]="invKind() === k.value"
                  (click)="invKind.set(k.value)"
                >
                  {{ k.label }}
                </button>
              }
            </div>
            <label class="flex flex-col gap-1 font-semibold" for="ce-insumo">
              Insumo
              <select
                id="ce-insumo"
                [class]="inputClass"
                [value]="ingredientId()"
                (change)="ingredientId.set(val($event))"
              >
                <option value="">Elige…</option>
                @for (i of data.ingredients; track i.id) {
                  <option [value]="i.id">{{ i.name }} ({{ unit(i.unit) }})</option>
                }
              </select>
            </label>
            <label class="flex flex-col gap-1 font-semibold" for="ce-cant">
              {{ invKind() === 'CONTEO' ? 'Cantidad contada' : 'Cantidad' }}
              <input
                id="ce-cant"
                type="number"
                inputmode="numeric"
                min="0"
                [class]="inputClass"
                [value]="qty() ?? ''"
                (input)="qty.set(num($event))"
              />
            </label>
            @if (invKind() === 'COMPRA') {
              <label class="flex flex-col gap-1 font-semibold" for="ce-costo">
                Valor total de la compra
                <input
                  id="ce-costo"
                  type="number"
                  inputmode="numeric"
                  min="0"
                  [class]="inputClass"
                  [value]="amount() ?? ''"
                  (input)="amount.set(num($event))"
                />
              </label>
            }
            <label class="flex flex-col gap-1 font-semibold" for="ce-nota">
              Nota {{ invKind() === 'MERMA' ? '(motivo de la merma)' : '(opcional)' }}
              <input
                id="ce-nota"
                [class]="inputClass"
                [value]="text()"
                (input)="text.set(val($event))"
              />
            </label>
          }
          @case ('expense') {
            <label class="flex flex-col gap-1 font-semibold" for="ce-cat">
              Categoría
              <select
                id="ce-cat"
                [class]="inputClass"
                [value]="category()"
                (change)="category.set($any(val($event)))"
              >
                @for (c of categories; track c) {
                  <option [value]="c">{{ c }}</option>
                }
              </select>
            </label>
            <label class="flex flex-col gap-1 font-semibold" for="ce-desc">
              En qué se gastó
              <input
                id="ce-desc"
                [class]="inputClass"
                [value]="text()"
                (input)="text.set(val($event))"
              />
            </label>
            <label class="flex flex-col gap-1 font-semibold" for="ce-valor">
              Valor
              <input
                id="ce-valor"
                type="number"
                inputmode="numeric"
                min="1"
                [class]="inputClass"
                [value]="amount() ?? ''"
                (input)="amount.set(num($event))"
              />
            </label>
            <div class="flex flex-wrap gap-2" role="group" aria-label="De dónde salió la plata">
              @for (p of paidFromOptions; track p.value) {
                <button
                  type="button"
                  class="min-h-14 flex-1 rounded-xl border-2 px-4 text-lg font-semibold"
                  [class.border-primary]="paidFrom() === p.value"
                  [class.bg-primary-soft]="paidFrom() === p.value"
                  [class.border-line]="paidFrom() !== p.value"
                  [attr.aria-pressed]="paidFrom() === p.value"
                  (click)="paidFrom.set(p.value)"
                >
                  {{ p.label }}
                </button>
              }
            </div>
          }
          @default {
            <label class="flex flex-col gap-1 font-semibold" for="ce-valor">
              Valor
              <input
                id="ce-valor"
                type="number"
                inputmode="numeric"
                min="1"
                [class]="inputClass"
                [value]="amount() ?? ''"
                (input)="amount.set(num($event))"
              />
            </label>
            <label class="flex flex-col gap-1 font-semibold" for="ce-motivo">
              Motivo
              <input
                id="ce-motivo"
                [class]="inputClass"
                [value]="text()"
                (input)="text.set(val($event))"
              />
            </label>
          }
        }

        @if (error()) {
          <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            {{ error() }}
          </p>
        }
      </div>
      <div actions class="contents">
        <button appButton variant="secondary" type="button" (click)="ref.close()">Cancelar</button>
        <button appButton type="button" (click)="save()">Guardar</button>
      </div>
    </app-dialog-frame>
  `,
})
export class EntryDialog {
  protected readonly data = inject<EntryDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<Entry>);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly title = (this.data.entry ? 'Corregir: ' : '') + TITLES[this.data.kind];
  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly invKinds = [
    { value: 'COMPRA' as const, label: 'Compra' },
    { value: 'MERMA' as const, label: 'Merma' },
    { value: 'CONTEO' as const, label: 'Conteo' },
  ];
  protected readonly paidFromOptions = [
    { value: 'CAJA' as const, label: 'Salió de la caja' },
    { value: 'OTRO' as const, label: 'De otro lado' },
  ];

  private readonly e = this.data.entry as Partial<
    PaperIncome & PaperExpense & PaperInventory
  > | null;
  protected readonly time = signal(this.e?.at ? hhmmOf(this.e.at) : this.data.suggestedTime);
  protected readonly amount = signal<number | null>(this.e?.amountCop ?? this.e?.totalCop ?? null);
  protected readonly text = signal(this.e?.reason ?? this.e?.description ?? this.e?.note ?? '');
  protected readonly category = signal<ExpenseCategory>(this.e?.category ?? 'Insumos');
  protected readonly paidFrom = signal<PaidFrom>(this.e?.paidFrom ?? 'CAJA');
  protected readonly invKind = signal<PaperInventory['kind']>(this.e?.kind ?? 'COMPRA');
  protected readonly ingredientId = signal(this.e?.ingredientId ?? '');
  protected readonly qty = signal<number | null>(this.e?.qty ?? null);
  protected readonly error = signal<string | null>(null);

  protected unit(u: string) {
    return UNIT[u] ?? u;
  }
  protected val(e: Event) {
    return (e.target as HTMLInputElement).value;
  }
  protected num(e: Event): number | null {
    const v = (e.target as HTMLInputElement).value;
    return v === '' ? null : Math.round(Number(v));
  }

  protected save() {
    if (!this.time()) return this.error.set('Escribe la hora.');
    const at = this.data.toIso(this.time());
    const text = this.text().trim();
    const amount = this.amount();
    switch (this.data.kind) {
      case 'income':
        if (!amount || amount < 1) return this.error.set('Escribe el valor.');
        if (text.length < 3) return this.error.set('Escribe el motivo (mínimo 3 letras).');
        return this.ref.close({ at, amountCop: amount, reason: text });
      case 'expense':
        if (text.length < 3) return this.error.set('Escribe en qué se gastó (mínimo 3 letras).');
        if (!amount || amount < 1) return this.error.set('Escribe el valor.');
        return this.ref.close({
          at,
          category: this.category(),
          description: text,
          amountCop: amount,
          paidFrom: this.paidFrom(),
        });
      case 'inventory': {
        const kind = this.invKind();
        const qty = this.qty();
        if (!this.ingredientId()) return this.error.set('Elige el insumo.');
        if (qty === null || qty < 0 || (kind !== 'CONTEO' && qty === 0))
          return this.error.set('Escribe la cantidad.');
        if (kind === 'MERMA' && text.length < 3)
          return this.error.set('Escribe el motivo de la merma.');
        return this.ref.close({
          at,
          kind,
          ingredientId: this.ingredientId(),
          qty,
          totalCop: kind === 'COMPRA' ? (amount ?? 0) : null,
          note: text || null,
        });
      }
    }
  }
}
