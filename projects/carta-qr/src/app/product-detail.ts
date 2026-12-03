import {
  Component,
  computed,
  type ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { type CartItem, MAX_NOTE, MAX_QTY } from './cart';
import { priceFrom } from './carta-source';
import { formatCop } from './money';
import { Photo } from './photo';
import { sentenceCase } from './text';
import type { CartaModifierGroup, CartaProduct } from './types';

export interface Added {
  item: CartItem;
  name: string;
}

/** Lo que exige un grupo de adicionales, en palabras. */
export function groupRule(g: CartaModifierGroup): string {
  if (g.minSelect === 0) return 'Opcional';
  if (g.minSelect === g.maxSelect) return `Elige ${g.minSelect}`;
  return `Elige de ${g.minSelect} a ${g.maxSelect}`;
}

/**
 * El detalle de un plato: foto, hoja con nombre y precio, descripción, tamaños, adicionales, nota
 * para la cocina y la barra con la cantidad y "Agregar". Es un <dialog> nativo: atrapa el foco,
 * cierra con Esc y devuelve el foco a la tarjeta.
 */
@Component({
  selector: 'carta-product-detail',
  imports: [Photo],
  template: `
    <dialog
      #dialog
      class="screen"
      aria-labelledby="detalle-nombre"
      (close)="closed.emit()"
      (click)="backdropClick($event)"
    >
      @if (product(); as p) {
        <div class="flex h-full max-h-[inherit] flex-col">
          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div class="relative">
              <carta-photo
                class="h-[260px] w-full"
                [photo]="p.photo"
                sizes="(min-width: 75rem) 36rem, 100vw"
              />
              <button
                type="button"
                class="btn absolute top-4 left-4 flex min-h-12 items-center gap-1.5 rounded-full pr-5 pl-3.5 text-[15px] font-bold bg-background text-text"
                (click)="close()"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  class="size-5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M15 5l-7 7 7 7" />
                </svg>
                Atrás
              </button>
            </div>

            <div
              class="relative -mt-6 flex flex-col gap-6 rounded-t-[24px] bg-background px-5 pt-6 pb-6"
            >
              <div class="flex flex-col gap-2">
                <div class="flex items-start justify-between gap-4">
                  <h2 id="detalle-nombre" class="title text-[22px] leading-tight">
                    {{ cap(p.name) }}
                  </h2>
                  <p class="price pt-0.5 text-[18px]">{{ money(unitCop()) }}</p>
                </div>
                @if (p.description) {
                  <p class="text-[13px] leading-relaxed text-muted">{{ p.description }}</p>
                }
                @if (p.promo; as promo) {
                  <p
                    class="self-start rounded-full bg-primary px-3 py-1 text-[14px] font-extrabold text-on-primary"
                  >
                    {{
                      promo.kind === 'DOS_X_UNO'
                        ? '2x1: por este precio llevas dos'
                        : promo.kind === 'COMBO'
                          ? 'Combo'
                          : 'Promoción: ' + promo.percent + ' % menos'
                    }}
                  </p>
                }
              </div>

              @if (p.variants.length > 1) {
                <fieldset>
                  <legend class="title mb-3 text-[16px]">Tamaño</legend>
                  <div class="flex flex-wrap gap-2">
                    @for (v of p.variants; track v.id) {
                      <label
                        class="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border px-4 text-[14px] font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
                        [class]="
                          variantId() === v.id
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-control bg-background text-text'
                        "
                      >
                        <input
                          type="radio"
                          name="variante"
                          class="sr-only"
                          [value]="v.id"
                          [checked]="variantId() === v.id"
                          (change)="variantId.set(v.id)"
                        />
                        {{ cap(v.name) }} · {{ money(v.priceCop) }}
                      </label>
                    }
                  </div>
                </fieldset>
              }

              @for (g of groups(); track g.id) {
                <fieldset [attr.aria-describedby]="'regla-' + g.id">
                  <legend class="mb-1 flex w-full items-center justify-between gap-3">
                    <span class="title text-[16px]">{{ cap(g.name) }}</span>
                    <span
                      [id]="'regla-' + g.id"
                      class="shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold"
                      [class]="
                        missing().includes(g.id) && tried()
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface text-muted'
                      "
                      >{{ rule(g) }}</span
                    >
                  </legend>
                  <ul class="divide-y divide-line">
                    @for (m of g.modifiers; track m.id) {
                      <li>
                        <label
                          class="flex min-h-[52px] cursor-pointer items-center gap-3 text-[14px]"
                        >
                          <input
                            class="check"
                            [type]="isSingle(g) ? 'radio' : 'checkbox'"
                            [name]="'grupo-' + g.id"
                            [checked]="isPicked(g.id, m.id)"
                            [disabled]="!isPicked(g.id, m.id) && isFull(g)"
                            (change)="toggle(g, m.id)"
                          />
                          <span class="flex-1">{{ cap(m.name) }}</span>
                          @if (m.priceDeltaCop > 0) {
                            <span class="font-semibold text-muted tabular-nums"
                              >+ {{ money(m.priceDeltaCop) }}</span
                            >
                          }
                        </label>
                      </li>
                    }
                  </ul>
                </fieldset>
              }

              @if (!p.isSoldOut) {
                <div class="flex flex-col gap-2">
                  <label for="detalle-nota" class="title text-[16px]">Nota para la cocina</label>
                  <textarea
                    id="detalle-nota"
                    rows="2"
                    [maxLength]="maxNote"
                    placeholder="Ej.: sin cebolla, salsas aparte"
                    class="w-full resize-none rounded-[16px] border border-control bg-surface px-4 py-3 text-[14px] placeholder:text-muted"
                    [value]="note()"
                    (input)="note.set($any($event.target).value)"
                  ></textarea>
                </div>
              }
            </div>
          </div>

          <div
            class="flex items-center gap-3 border-t border-line bg-background px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            @if (p.isSoldOut) {
              <p class="flex-1 py-3 text-center text-[15px] font-semibold">Agotado por hoy</p>
            } @else {
              <div
                class="flex items-center rounded-full bg-surface"
                role="group"
                aria-label="Cantidad"
              >
                <button
                  type="button"
                  class="btn grid size-11 place-items-center rounded-full text-[20px] font-bold disabled:text-muted"
                  aria-label="Uno menos"
                  [disabled]="qty() <= 1"
                  (click)="qty.set(qty() - 1)"
                >
                  −
                </button>
                <span
                  class="w-6 text-center text-[16px] font-bold tabular-nums"
                  aria-live="polite"
                  >{{ qty() }}</span
                >
                <button
                  type="button"
                  class="btn grid size-11 place-items-center rounded-full text-[20px] font-bold disabled:text-muted"
                  aria-label="Uno más"
                  [disabled]="qty() >= maxQty"
                  (click)="qty.set(qty() + 1)"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                class="btn flex min-h-14 flex-1 items-center justify-center rounded-full bg-primary px-5 text-[17px] font-extrabold text-on-primary"
                [attr.aria-describedby]="tried() && missing().length ? 'detalle-falta' : null"
                (click)="add()"
              >
                Agregar · {{ money(totalCop()) }}
              </button>
            }
          </div>
          @if (tried() && missing().length) {
            <p
              id="detalle-falta"
              class="bg-background px-5 pb-3 text-[13px] font-semibold text-primary"
              role="alert"
            >
              Te falta elegir: {{ missingNames() }}.
            </p>
          }
        </div>
      }
    </dialog>
  `,
})
export class ProductDetail {
  readonly modifierGroups = input.required<CartaModifierGroup[]>();
  readonly added = output<Added>();
  readonly closed = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly product = signal<CartaProduct | null>(null);
  protected readonly variantId = signal('');
  protected readonly picked = signal<Record<string, string[]>>({});
  protected readonly qty = signal(1);
  protected readonly note = signal('');
  protected readonly tried = signal(false);
  protected readonly maxQty = MAX_QTY;
  protected readonly maxNote = MAX_NOTE;

  protected readonly cap = sentenceCase;
  protected readonly money = formatCop;
  protected readonly rule = groupRule;

  protected readonly groups = computed(() => {
    const ids = this.product()?.modifierGroupIds ?? [];
    const byId = new Map(this.modifierGroups().map((g) => [g.id, g]));
    return ids.map((id) => byId.get(id)).filter((g): g is CartaModifierGroup => !!g);
  });

  protected readonly missing = computed(() =>
    this.groups()
      .filter((g) => (this.picked()[g.id]?.length ?? 0) < g.minSelect)
      .map((g) => g.id),
  );
  protected readonly missingNames = computed(() =>
    this.groups()
      .filter((g) => this.missing().includes(g.id))
      .map((g) => sentenceCase(g.name))
      .join(', '),
  );

  /** Precio de una unidad con el tamaño y los adicionales elegidos. */
  protected readonly unitCop = computed(() => {
    const p = this.product();
    if (!p) return 0;
    const variant = p.variants.find((v) => v.id === this.variantId());
    const base = variant?.priceCop ?? priceFrom(p).cop;
    const mods = new Map(
      this.groups().flatMap((g) => g.modifiers.map((m) => [m.id, m.priceDeltaCop])),
    );
    return (
      base +
      Object.values(this.picked())
        .flat()
        .reduce((s, id) => s + (mods.get(id) ?? 0), 0)
    );
  });
  protected readonly totalCop = computed(() => this.unitCop() * this.qty());

  show(product: CartaProduct) {
    this.product.set(product);
    this.variantId.set(product.variants[0]?.id ?? '');
    this.picked.set({});
    this.qty.set(1);
    this.note.set('');
    this.tried.set(false);
    const d = this.dialog().nativeElement;
    if (!d.open) d.showModal?.();
  }

  close() {
    this.dialog().nativeElement.close?.();
  }

  protected backdropClick(event: MouseEvent) {
    // En pantalla grande, el clic en el velo llega al propio <dialog>.
    if (event.target === this.dialog().nativeElement) this.close();
  }

  protected isPicked(groupId: string, id: string) {
    return this.picked()[groupId]?.includes(id) ?? false;
  }

  /** Obligatorio y de una sola opción: botones de radio. Si es opcional, casillas (se desmarcan). */
  protected isSingle(g: CartaModifierGroup) {
    return g.minSelect >= 1 && g.maxSelect === 1;
  }

  protected isFull(g: CartaModifierGroup) {
    return g.maxSelect > 1 && (this.picked()[g.id]?.length ?? 0) >= g.maxSelect;
  }

  protected toggle(g: CartaModifierGroup, id: string) {
    this.picked.update((all) => {
      const current = all[g.id] ?? [];
      let next: string[];
      if (g.maxSelect === 1) next = current.includes(id) && g.minSelect === 0 ? [] : [id];
      else next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
      return { ...all, [g.id]: next };
    });
  }

  protected add() {
    const p = this.product();
    if (!p || p.isSoldOut) return;
    if (this.missing().length) {
      this.tried.set(true);
      return;
    }
    this.added.emit({
      item: {
        productId: p.id,
        variantId: this.variantId(),
        modifierIds: Object.values(this.picked()).flat(),
        qty: this.qty(),
        note: this.note().trim(),
      },
      name: sentenceCase(p.name),
    });
    this.close();
  }
}
