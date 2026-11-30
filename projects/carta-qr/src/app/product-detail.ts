import {
  Component,
  computed,
  type ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { type CartItem, MAX_QTY } from './cart';
import { formatCop } from './money';
import { Photo } from './photo';
import { sentenceCase } from './text';
import type { CartaCategory, CartaModifierGroup, CartaProduct } from './types';

export interface Added {
  item: CartItem;
  /** Desde dónde sale la etiqueta de precio hacia el pedido. */
  from: DOMRect;
  name: string;
}

/** Lo que exige un grupo de adicionales, en palabras. */
export function groupRule(g: CartaModifierGroup): string {
  if (g.minSelect === 0) return g.maxSelect === 1 ? 'Opcional, elige 1' : 'Opcional';
  if (g.minSelect === g.maxSelect) return `Elige ${g.minSelect}`;
  return `Elige de ${g.minSelect} a ${g.maxSelect}`;
}

/**
 * El detalle de un plato: foto grande, descripción, tamaños (variantes) y adicionales, cantidad y
 * "Agregar". Es un <dialog> nativo: atrapa el foco, cierra con Esc y devuelve el foco a la tarjeta.
 */
@Component({
  selector: 'carta-product-detail',
  imports: [Photo],
  template: `
    <dialog
      #dialog
      class="sheet"
      aria-labelledby="detalle-nombre"
      (close)="closed.emit()"
      (click)="backdropClick($event)"
    >
      @if (product(); as p) {
        <div class="flex max-h-[inherit] flex-col">
          <div class="overflow-y-auto overscroll-contain">
            <div class="relative">
              <carta-photo
                class="aspect-[4/3] max-h-[42dvh] w-full md:aspect-[16/10]"
                [photo]="p.photo"
                [color]="category()?.color ?? ''"
                [category]="category()?.name ?? ''"
                sizes="(min-width: 48rem) 40rem, 100vw"
              />
              <button
                type="button"
                class="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-surface text-text shadow-[0_4px_14px_-6px_var(--color-text)]"
                aria-label="Cerrar"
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
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            <div class="flex flex-col gap-6 px-5 pt-5 pb-6 sm:px-7">
              <div class="flex flex-col gap-2">
                @if (category(); as c) {
                  <p class="text-sm font-semibold text-primary">{{ cap(c.name) }}</p>
                }
                <h2 id="detalle-nombre" class="display text-3xl text-balance">{{ cap(p.name) }}</h2>
                @if (p.description) {
                  <p class="max-w-prose leading-relaxed text-muted">{{ p.description }}</p>
                }
              </div>

              @if (p.variants.length > 1) {
                <fieldset class="flex flex-col gap-3">
                  <legend class="mb-3 text-lg font-bold">Tamaño</legend>
                  <div class="flex flex-wrap gap-2">
                    @for (v of p.variants; track v.id) {
                      <label
                        class="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border-2 px-4 font-semibold has-[:checked]:border-primary has-[:checked]:bg-surface-muted has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
                        [class.border-line]="variantId() !== v.id"
                      >
                        <input
                          type="radio"
                          name="variante"
                          class="sr-only"
                          [value]="v.id"
                          [checked]="variantId() === v.id"
                          (change)="variantId.set(v.id)"
                        />
                        {{ cap(v.name) }}
                        <span class="font-normal text-muted">{{ money(v.priceCop) }}</span>
                      </label>
                    }
                  </div>
                </fieldset>
              }

              @for (g of groups(); track g.id) {
                <fieldset class="flex flex-col" [attr.aria-describedby]="'regla-' + g.id">
                  <legend class="mb-2 flex w-full items-center justify-between gap-3">
                    <span class="text-lg font-bold">{{ cap(g.name) }}</span>
                    <span
                      [id]="'regla-' + g.id"
                      class="shrink-0 rounded-full px-3 py-1 text-sm font-semibold"
                      [class]="
                        missing().includes(g.id)
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-muted text-text'
                      "
                      >{{ rule(g) }}</span
                    >
                  </legend>
                  <ul class="divide-y divide-line">
                    @for (m of g.modifiers; track m.id) {
                      <li>
                        <label class="flex min-h-13 cursor-pointer items-center gap-3 py-2">
                          <input
                            [type]="isSingle(g) ? 'radio' : 'checkbox'"
                            [name]="'grupo-' + g.id"
                            class="size-5 shrink-0 accent-primary"
                            [checked]="isPicked(g.id, m.id)"
                            [disabled]="!isPicked(g.id, m.id) && isFull(g)"
                            (change)="toggle(g, m.id)"
                          />
                          <span class="flex-1">{{ cap(m.name) }}</span>
                          @if (m.priceDeltaCop > 0) {
                            <span class="text-muted tabular-nums"
                              >+ {{ money(m.priceDeltaCop) }}</span
                            >
                          }
                        </label>
                      </li>
                    }
                  </ul>
                </fieldset>
              }
            </div>
          </div>

          <div
            class="flex items-center gap-3 border-t border-line bg-surface px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7"
          >
            @if (p.isSoldOut) {
              <p class="flex-1 py-3 text-center font-semibold">Agotado por hoy</p>
            } @else {
              <div
                class="flex items-center rounded-full bg-surface-muted"
                role="group"
                aria-label="Cantidad"
              >
                <button
                  type="button"
                  class="grid size-12 place-items-center rounded-full text-xl font-bold disabled:text-muted"
                  aria-label="Uno menos"
                  [disabled]="qty() <= 1"
                  (click)="qty.set(qty() - 1)"
                >
                  −
                </button>
                <span class="w-7 text-center text-lg font-bold tabular-nums" aria-live="polite">{{
                  qty()
                }}</span>
                <button
                  type="button"
                  class="grid size-12 place-items-center rounded-full text-xl font-bold disabled:text-muted"
                  aria-label="Uno más"
                  [disabled]="qty() >= maxQty"
                  (click)="qty.set(qty() + 1)"
                >
                  +
                </button>
              </div>
              <button
                #addButton
                type="button"
                class="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-lg font-bold text-on-primary active:scale-[0.98] motion-safe:transition-transform"
                [attr.aria-describedby]="missing().length ? 'detalle-falta' : null"
                (click)="add()"
              >
                Agregar <span class="font-semibold tabular-nums">{{ money(totalCop()) }}</span>
              </button>
            }
          </div>
          @if (tried() && missing().length) {
            <p
              id="detalle-falta"
              class="bg-surface px-5 pb-4 text-sm font-semibold text-primary sm:px-7"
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
  private readonly addButton = viewChild<ElementRef<HTMLButtonElement>>('addButton');

  protected readonly product = signal<CartaProduct | null>(null);
  protected readonly category = signal<CartaCategory | null>(null);
  protected readonly variantId = signal('');
  protected readonly picked = signal<Record<string, string[]>>({});
  protected readonly qty = signal(1);
  protected readonly tried = signal(false);
  protected readonly maxQty = MAX_QTY;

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

  protected readonly totalCop = computed(() => {
    const p = this.product();
    if (!p) return 0;
    const variant = p.variants.find((v) => v.id === this.variantId()) ?? p.variants[0]!;
    const mods = new Map(
      this.groups().flatMap((g) => g.modifiers.map((m) => [m.id, m.priceDeltaCop])),
    );
    const extra = Object.values(this.picked())
      .flat()
      .reduce((s, id) => s + (mods.get(id) ?? 0), 0);
    return (variant.priceCop + extra) * this.qty();
  });

  show(product: CartaProduct, category: CartaCategory) {
    this.product.set(product);
    this.category.set(category);
    this.variantId.set(product.variants[0]?.id ?? '');
    this.picked.set({});
    this.qty.set(1);
    this.tried.set(false);
    const d = this.dialog().nativeElement;
    if (!d.open) d.showModal?.();
  }

  close() {
    this.dialog().nativeElement.close?.();
  }

  protected backdropClick(event: MouseEvent) {
    // El clic en el fondo oscuro llega al propio <dialog>.
    if (event.target === this.dialog().nativeElement) this.close();
  }

  protected isPicked(groupId: string, id: string) {
    return this.picked()[groupId]?.includes(id) ?? false;
  }

  /** Obligatorio y de una sola opción: botones de radio. Si es opcional, casillas (se pueden desmarcar). */
  protected isSingle(g: CartaModifierGroup) {
    return g.minSelect >= 1 && g.maxSelect === 1;
  }

  protected isFull(g: CartaModifierGroup) {
    return g.maxSelect > 1 && (this.picked()[g.id]?.length ?? 0) >= g.maxSelect;
  }

  protected toggle(g: CartaModifierGroup, id: string) {
    this.picked.update((all) => {
      const current = all[g.id] ?? [];
      const next =
        g.maxSelect === 1
          ? current.includes(id) && g.minSelect === 0
            ? []
            : [id]
          : current.includes(id)
            ? current.filter((x) => x !== id)
            : [...current, id];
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
    const from = this.addButton()?.nativeElement.getBoundingClientRect() ?? new DOMRect(0, 0, 0, 0);
    this.added.emit({
      item: {
        productId: p.id,
        variantId: this.variantId(),
        modifierIds: Object.values(this.picked()).flat(),
        qty: this.qty(),
      },
      from,
      name: sentenceCase(p.name),
    });
    this.close();
  }
}
