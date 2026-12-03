import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import type { MenuCategory, MenuProduct } from '../../../core/api/types';
import { formatCop } from '../../../core/format/money';
import { matchesProduct } from '../../../core/format/search';
import { Button } from '../../../ui/button';
import { EmptyState } from '../../../ui/empty-state';
import { INPUT_CLASS } from '../../../ui/field';
import { StatusBadge } from '../../../ui/status-badge';
import { CategoryDialog, type CategoryDialogData } from './category.dialog';
import { MAX_FEATURED, MenuEditor } from './menu-editor';
import { MenuFeatured } from './menu-featured';
import { MoveButtons } from '../../../ui/move-buttons';
import { ProductDialog, type ProductDialogData } from './product.dialog';

@Component({
  selector: 'app-menu-products',
  imports: [Button, EmptyState, StatusBadge, MoveButtons, NgTemplateOutlet, MenuFeatured],
  template: `
    @if (editor.categories().length === 0) {
      <app-empty-state
        icon="🍽"
        title="La carta está vacía"
        text="Empieza por una categoría (Perros, Hamburguesas, Bebidas…) y luego sus productos."
      >
        @if (!editor.readOnly()) {
          <button appButton type="button" (click)="editCategory()">+ Categoría</button>
        }
      </app-empty-state>
    } @else {
      <div class="flex flex-col gap-4">
        <app-menu-featured />
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label for="carta-buscar" class="sr-only">Buscar producto</label>
          <input
            id="carta-buscar"
            type="search"
            [class]="inputClass + ' sm:max-w-md'"
            placeholder="Buscar producto: perr, hamb esp…"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
          @if (!editor.readOnly()) {
            <button appButton variant="secondary" type="button" (click)="editCategory()">
              + Categoría
            </button>
          }
        </div>

        @if (query().trim()) {
          <section aria-labelledby="carta-resultados">
            <h2 id="carta-resultados" class="mb-3 text-lg font-bold" aria-live="polite">
              {{ results().length }}
              {{ results().length === 1 ? 'producto encontrado' : 'productos encontrados' }}
            </h2>
            <ul class="flex flex-col gap-3">
              @for (r of results(); track r.product.id) {
                <ng-container
                  *ngTemplateOutlet="
                    row;
                    context: { $implicit: r.product, category: r.category, ids: null, index: 0 }
                  "
                />
              }
            </ul>
          </section>
        } @else {
          <div class="grid gap-4 lg:grid-cols-[17rem_1fr]">
            <nav aria-label="Categorías" class="flex flex-col gap-1">
              @for (c of editor.categories(); track c.id) {
                <button
                  type="button"
                  class="flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface-muted"
                  [class.bg-primary-soft]="c.id === selectedId()"
                  [class.font-semibold]="c.id === selectedId()"
                  [attr.aria-current]="c.id === selectedId() ? 'true' : null"
                  (click)="selectedId.set(c.id)"
                >
                  <span
                    aria-hidden="true"
                    class="size-4 shrink-0 rounded-full border border-line"
                    [style.background-color]="c.color"
                  ></span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate" [class.line-through]="!c.isActive">{{
                      c.name
                    }}</span>
                    <span class="block text-sm text-muted"
                      >{{ c.products.length }} · {{ stationLabel(c)
                      }}{{ c.isActive ? '' : ' · desactivada' }}</span
                    >
                  </span>
                </button>
              }
            </nav>

            @if (selected(); as c) {
              <section aria-labelledby="carta-categoria" class="flex min-w-0 flex-col gap-3">
                <header
                  class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div class="min-w-0">
                    <h2 id="carta-categoria" class="flex items-center gap-2 text-xl font-bold">
                      <span
                        aria-hidden="true"
                        class="size-4 rounded-full border border-line"
                        [style.background-color]="c.color"
                      ></span>
                      {{ c.name }}
                    </h2>
                    <p class="text-sm text-muted">
                      Comandas a: {{ stationLabel(c) }} · {{ c.products.length }} productos
                    </p>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    @if (!c.isActive) {
                      <app-status-badge tone="off" label="Desactivada" />
                    } @else if (!c.stationId) {
                      <app-status-badge tone="pending" label="Sin estación" />
                    }
                    @if (!editor.readOnly()) {
                      <app-move-buttons
                        [index]="categoryIds().indexOf(c.id)"
                        [count]="categoryIds().length"
                        [name]="c.name"
                        [busy]="editor.busy()"
                        (moved)="
                          editor.move(
                            'categories',
                            categoryIds(),
                            categoryIds().indexOf(c.id),
                            $event
                          )
                        "
                      />
                      <button appButton variant="secondary" type="button" (click)="editCategory(c)">
                        Editar
                      </button>
                      <button
                        appButton
                        variant="ghost"
                        type="button"
                        [disabled]="editor.busy()"
                        (click)="toggleCategory(c)"
                      >
                        {{ c.isActive ? 'Desactivar' : 'Activar' }}
                      </button>
                      <button appButton type="button" (click)="editProduct(c.id)">
                        + Producto
                      </button>
                    }
                  </div>
                </header>

                @if (c.products.length === 0) {
                  <app-empty-state
                    icon="+"
                    title="Sin productos todavía"
                    text="Agrega el primero con su precio."
                  />
                }
                <ul class="flex flex-col gap-3">
                  @for (p of c.products; track p.id; let i = $index) {
                    <ng-container
                      *ngTemplateOutlet="
                        row;
                        context: { $implicit: p, category: c, ids: productIds(c), index: i }
                      "
                    />
                  }
                </ul>
              </section>
            }
          </div>
        }
      </div>
    }

    <ng-template #row let-p let-category="category" let-ids="ids" let-index="index">
      <li
        class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:flex-row md:items-start md:justify-between"
        [class.opacity-70]="!p.isActive"
      >
        <div class="flex min-w-0 gap-3">
          @if (p.photo) {
            <img
              [src]="p.photo.small"
              alt=""
              width="64"
              height="48"
              loading="lazy"
              class="h-12 w-16 shrink-0 rounded-lg object-cover"
            />
          }
          <div class="min-w-0">
            <p class="text-lg font-semibold">
              {{ p.name }}
              @if (!ids) {
                <span class="text-sm font-normal text-muted">· {{ category.name }}</span>
              }
            </p>
            @if (p.description) {
              <p class="text-sm text-muted">{{ p.description }}</p>
            }
            <p class="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
              @for (v of p.variants; track v.id) {
                <span [class.line-through]="!v.isActive" [class.text-muted]="!v.isActive">
                  {{ v.name }} <strong>{{ money(v.priceCop) }}</strong>
                  @if (!v.isActive) {
                    <span class="sr-only">(desactivado)</span>
                  }
                </span>
              }
            </p>
            @if (groupNames(p); as names) {
              <p class="text-sm text-muted">Adiciones: {{ names }}</p>
            }
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @if (!p.isActive) {
            <app-status-badge tone="off" label="Desactivado" />
          } @else if (p.isSoldOut) {
            <app-status-badge tone="error" label="Agotado" />
          }
          @if (p.promo; as promo) {
            <span class="rounded-full bg-primary px-3 py-1 text-sm font-bold text-on-primary">{{
              promo.kind === 'DOS_X_UNO'
                ? '2x1'
                : promo.kind === 'COMBO'
                  ? 'Combo'
                  : 'Descuento ' + promo.percent + ' %'
            }}</span>
          }
          @if (p.featuredRank) {
            <span class="rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold"
              ><span aria-hidden="true">★ </span>Destacado {{ p.featuredRank }}</span
            >
          }
          @if (!editor.readOnly()) {
            @if (p.isActive) {
              <button
                appButton
                [variant]="p.isSoldOut ? 'primary' : 'secondary'"
                type="button"
                [disabled]="editor.busy()"
                (click)="editor.setSoldOut(p, !p.isSoldOut)"
                [attr.aria-label]="(p.isSoldOut ? 'Hay de nuevo: ' : 'Marcar agotado: ') + p.name"
              >
                {{ p.isSoldOut ? 'Hay de nuevo' : 'Agotado' }}
              </button>
            }
            @if (p.isActive && (p.featuredRank || editor.featured().length < maxFeatured)) {
              <button
                appButton
                variant="secondary"
                type="button"
                [disabled]="editor.busy()"
                [attr.aria-label]="
                  (p.featuredRank ? 'Quitar de destacados: ' : 'Destacar en la carta: ') + p.name
                "
                (click)="editor.toggleFeatured(p)"
              >
                {{ p.featuredRank ? 'Quitar destacado' : 'Destacar en la carta' }}
              </button>
            }
            @if (ids) {
              <app-move-buttons
                [index]="index"
                [count]="ids.length"
                [name]="p.name"
                [busy]="editor.busy()"
                (moved)="editor.move('products', ids, index, $event)"
              />
            }
            <button
              appButton
              variant="secondary"
              type="button"
              (click)="editProduct(p.categoryId, p)"
              [attr.aria-label]="'Editar ' + p.name"
            >
              Editar
            </button>
            <button
              appButton
              variant="ghost"
              type="button"
              [disabled]="editor.busy()"
              (click)="toggleProduct(p)"
              [attr.aria-label]="(p.isActive ? 'Desactivar ' : 'Activar ') + p.name"
            >
              {{ p.isActive ? 'Desactivar' : 'Activar' }}
            </button>
          }
        </div>
      </li>
    </ng-template>
  `,
})
export class MenuProducts {
  protected readonly editor = inject(MenuEditor);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly query = signal('');
  protected readonly maxFeatured = MAX_FEATURED;

  /** La categoría elegida se conserva al recargar; si desaparece, la primera. */
  protected readonly selectedId = linkedSignal<MenuCategory[], string | null>({
    source: this.editor.categories,
    computation: (cats, prev) =>
      prev && cats.some((c) => c.id === prev.value) ? prev.value : (cats[0]?.id ?? null),
  });
  protected readonly selected = computed(
    () => this.editor.categories().find((c) => c.id === this.selectedId()) ?? null,
  );
  protected readonly categoryIds = computed(() => this.editor.categories().map((c) => c.id));
  protected readonly results = computed(() => {
    const q = this.query().trim();
    return this.editor
      .categories()
      .flatMap((category) =>
        category.products
          .filter((product) => matchesProduct(product, category.name, q))
          .map((product) => ({ product, category })),
      );
  });

  protected productIds(c: MenuCategory) {
    return c.products.map((p) => p.id);
  }

  protected stationLabel(c: MenuCategory) {
    return this.editor.stationName(c.stationId) ?? 'sin estación';
  }

  protected groupNames(p: MenuProduct) {
    return this.editor
      .groupsOf(p)
      .map((g) => g.name)
      .join(', ');
  }

  protected editCategory(category?: MenuCategory) {
    this.editor.open<CategoryDialogData>(CategoryDialog, {
      category,
      stations: this.editor.stations(),
    });
  }

  protected editProduct(categoryId: string, product?: MenuProduct) {
    this.editor.open<ProductDialogData>(ProductDialog, {
      product,
      categoryId,
      categories: this.editor.categories(),
      groups: this.editor.groups(),
    });
  }

  protected toggleCategory(c: MenuCategory) {
    void this.editor.patch(
      `/api/menu/categories/${c.id}`,
      { isActive: !c.isActive },
      c.isActive
        ? `${c.name} desactivada: no se verá en la carta.`
        : `${c.name} activada de nuevo.`,
    );
  }

  protected toggleProduct(p: MenuProduct) {
    void this.editor.patch(
      `/api/menu/products/${p.id}`,
      { isActive: !p.isActive },
      p.isActive
        ? `${p.name} desactivado: no se verá en la carta.`
        : `${p.name} activado de nuevo.`,
    );
  }
}
