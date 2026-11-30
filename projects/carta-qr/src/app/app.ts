import {
  afterNextRender,
  Component,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { CartStore } from './cart';
import { CartView } from './cart-view';
import { codeFromPath, fetchCarta } from './carta-source';
import { Cover } from './cover';
import { formatCop } from './money';
import { flyToCart } from './motion';
import { type Added, ProductDetail } from './product-detail';
import { ProductCard } from './product-card';
import { sentenceCase } from './text';
import type { CartaCategory, CartaProduct, PublicCarta } from './types';

type State =
  { kind: 'loading' } | { kind: 'ready' } | { kind: 'error'; message: string; retry: boolean };

/**
 * La carta pública del restaurante (/c/<código>): portada, categorías, platos, detalle y pedido.
 * Sin router, sin HttpClient y sin formularios de Angular: la carta debe cargar rápido en el
 * teléfono del cliente con cualquier señal.
 */
@Component({
  selector: 'carta-root',
  imports: [Cover, ProductCard, ProductDetail, CartView],
  template: `
    @switch (state().kind) {
      @case ('loading') {
        <div class="mx-auto max-w-[90rem] xl:px-8 xl:pt-6" aria-busy="true">
          <div
            class="h-[min(58svh,32rem)] rounded-b-[2.5rem] bg-surface-muted xl:rounded-[2.5rem]"
          ></div>
          <p class="px-5 py-8 text-lg text-muted">Cargando la carta…</p>
        </div>
      }
      @case ('error') {
        <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6">
          <span class="price-tag self-start text-2xl" aria-hidden="true">¡Uy!</span>
          <h1 class="display text-4xl">{{ errorTitle() }}</h1>
          <p class="text-lg leading-relaxed text-muted">{{ errorMessage() }}</p>
          @if (canRetry()) {
            <button
              type="button"
              class="min-h-14 self-start rounded-full bg-primary px-7 text-lg font-bold text-on-primary"
              (click)="load()"
            >
              Intentar de nuevo
            </button>
          }
        </main>
      }
      @case ('ready') {
        @if (carta(); as c) {
          <div
            class="mx-auto max-w-[90rem] pb-28 xl:grid xl:grid-cols-[12.5rem_minmax(0,1fr)_23rem] xl:gap-8 xl:px-8 xl:pb-12"
          >
            <!-- Pantalla grande: categorías en una columna fija a la izquierda. -->
            <nav aria-label="Categorías" class="hidden xl:block">
              <ul class="sticky top-6 flex flex-col gap-1 pt-6">
                @for (cat of c.categories; track cat.id) {
                  <li>
                    <a
                      [href]="'#cat-' + cat.id"
                      class="flex min-h-11 items-center gap-3 rounded-full px-4 font-semibold hover:bg-surface-muted aria-[current=true]:bg-primary aria-[current=true]:text-on-primary"
                      [attr.aria-current]="active() === cat.id ? 'true' : null"
                    >
                      <span
                        class="size-2.5 shrink-0 rounded-full bg-[var(--cat)]"
                        [style.--cat]="cat.color"
                        aria-hidden="true"
                      ></span>
                      {{ cap(cat.name) }}
                    </a>
                  </li>
                }
              </ul>
            </nav>

            <main class="min-w-0">
              <carta-cover [carta]="c" (open)="openProduct($event)" />

              <!-- Teléfono y tableta: categorías en una tira que se queda arriba. -->
              <nav
                aria-label="Ir a una categoría"
                class="sticky top-0 z-10 -mb-2 bg-background/95 pt-3 pb-3 backdrop-blur xl:hidden"
              >
                <ul #chips class="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:px-8">
                  @for (cat of c.categories; track cat.id) {
                    <li class="shrink-0">
                      <a
                        [href]="'#cat-' + cat.id"
                        [attr.data-chip]="cat.id"
                        class="inline-flex min-h-11 items-center rounded-full border-2 border-line bg-surface px-4 font-semibold whitespace-nowrap aria-[current=true]:border-primary aria-[current=true]:bg-primary aria-[current=true]:text-on-primary"
                        [attr.aria-current]="active() === cat.id ? 'true' : null"
                        >{{ cap(cat.name) }}</a
                      >
                    </li>
                  }
                </ul>
              </nav>

              @for (cat of c.categories; track cat.id) {
                <section
                  [id]="'cat-' + cat.id"
                  [attr.data-category]="cat.id"
                  class="px-4 pt-8 [contain-intrinsic-size:auto_40rem] [content-visibility:auto] sm:px-8 xl:px-0"
                  [attr.aria-labelledby]="'cat-titulo-' + cat.id"
                >
                  <h2
                    [id]="'cat-titulo-' + cat.id"
                    class="display mb-4 flex items-center gap-3 text-3xl"
                  >
                    <span
                      class="h-7 w-2 shrink-0 rounded-full bg-[var(--cat)]"
                      [style.--cat]="cat.color"
                      aria-hidden="true"
                    ></span>
                    {{ cap(cat.name) }}
                  </h2>
                  <ul class="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
                    @for (p of cat.products; track p.id) {
                      <li>
                        <carta-product-card
                          class="h-full"
                          [product]="p"
                          [category]="cat"
                          (open)="openProduct(p, cat)"
                        />
                      </li>
                    }
                  </ul>
                </section>
              }

              <p class="px-4 pt-12 text-sm text-muted sm:px-8 xl:px-0">
                Precios en pesos colombianos. Las fotos son de referencia.
              </p>
            </main>

            <!-- Pantalla grande: el pedido siempre a la vista. -->
            <aside class="hidden xl:block" aria-labelledby="panel-titulo">
              <div
                class="sticky top-6 mt-6 flex max-h-[calc(100dvh-3rem)] flex-col overflow-hidden rounded-[2rem] bg-surface shadow-[0_18px_40px_-28px_var(--color-text)]"
                data-cart-target
              >
                <carta-cart-view
                  idPrefix="panel"
                  [lines]="cart.lines()"
                  [totalCop]="cart.totalCop()"
                  (qty)="cart.setQty($event.key, $event.qty)"
                  (clear)="cart.clear()"
                />
              </div>
            </aside>
          </div>

          <!-- Teléfono y tableta: barra del pedido abajo, abre la hoja del pedido. -->
          @if (cart.count() > 0) {
            <div
              class="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 xl:hidden"
            >
              <button
                type="button"
                data-cart-target
                class="mx-auto flex min-h-16 w-full max-w-xl items-center gap-3 rounded-full bg-primary py-2 pr-2 pl-6 text-on-primary shadow-[0_14px_30px_-14px_var(--color-text)]"
                (click)="openCart()"
              >
                <span
                  class="grid size-8 place-items-center rounded-full bg-on-primary font-bold text-primary tabular-nums"
                  aria-hidden="true"
                  >{{ cart.count() }}</span
                >
                <span class="text-lg font-bold"
                  >Ver pedido<span class="sr-only">
                    de {{ cart.count() }} {{ cart.count() === 1 ? 'plato' : 'platos' }}</span
                  ></span
                >
                <span class="price-tag ml-auto px-4 py-2 text-xl">{{
                  money(cart.totalCop())
                }}</span>
              </button>
            </div>
          }

          <dialog
            #cartSheet
            class="sheet xl:hidden"
            aria-labelledby="hoja-titulo"
            (click)="sheetBackdrop($event)"
          >
            <div class="flex max-h-[inherit] flex-col">
              <carta-cart-view
                idPrefix="hoja"
                [lines]="cart.lines()"
                [totalCop]="cart.totalCop()"
                (qty)="cart.setQty($event.key, $event.qty)"
                (clear)="cart.clear()"
              >
                <button
                  type="button"
                  class="grid shrink-0 size-11 place-items-center rounded-full bg-surface-muted"
                  aria-label="Cerrar"
                  (click)="closeCart()"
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
              </carta-cart-view>
            </div>
          </dialog>

          <carta-product-detail [modifierGroups]="c.modifierGroups" (added)="onAdded($event)" />
        }
      }
    }
    <p class="sr-only" aria-live="polite">{{ announcement() }}</p>
  `,
})
export class CartaApp {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly state = signal<State>({ kind: 'loading' });
  protected readonly carta = signal<PublicCarta | null>(null);
  protected readonly active = signal<string | null>(null);
  protected readonly announcement = signal('');
  protected readonly cart = new CartStore(this.carta);

  protected readonly cap = sentenceCase;
  protected readonly money = formatCop;

  private readonly detail = viewChild(ProductDetail);
  private readonly cartSheet = viewChild<ElementRef<HTMLDialogElement>>('cartSheet');
  private readonly chips = viewChild<ElementRef<HTMLElement>>('chips');
  private observer: IntersectionObserver | null = null;

  constructor() {
    void this.load();
    this.destroyRef.onDestroy(() => this.observer?.disconnect());
    // Mantiene a la vista la categoría activa en la tira de arriba.
    effect(() => {
      const id = this.active();
      const strip = this.chips()?.nativeElement;
      const chip = id ? strip?.querySelector<HTMLElement>(`[data-chip="${id}"]`) : null;
      if (!strip || !chip || typeof strip.scrollTo !== 'function') return;
      strip.scrollTo({ left: chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2 });
    });
  }

  protected errorTitle() {
    const s = this.state();
    return s.kind === 'error' && !s.retry ? 'Esta carta no existe' : 'No cargó la carta';
  }

  protected errorMessage() {
    const s = this.state();
    return s.kind === 'error' ? s.message : '';
  }

  protected canRetry() {
    const s = this.state();
    return s.kind === 'error' && s.retry;
  }

  async load() {
    const code = codeFromPath(globalThis.location?.pathname ?? '');
    if (!code) {
      this.state.set({
        kind: 'error',
        retry: false,
        message:
          'Escanea el código QR de tu mesa o pide en el restaurante la dirección de su carta.',
      });
      return;
    }
    this.state.set({ kind: 'loading' });
    const result = await fetchCarta(code);
    if (!result.ok) {
      this.state.set({ kind: 'error', message: result.message, retry: result.kind === 'network' });
      return;
    }
    this.carta.set(result.carta);
    this.state.set({ kind: 'ready' });
    document.title = `Carta de ${result.carta.restaurant.name}`;
    afterNextRender(() => this.watchSections(), { injector: this.injector });
  }

  /** Marca la categoría que se está viendo (la tira y la columna la resaltan). */
  private watchSections() {
    this.observer?.disconnect();
    const sections = document.querySelectorAll<HTMLElement>('[data-category]');
    this.active.set(sections[0]?.dataset['category'] ?? null);
    if (typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        const top = visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const id = (top?.target as HTMLElement | undefined)?.dataset['category'];
        if (id) this.active.set(id);
      },
      { rootMargin: '-20% 0px -70% 0px' },
    );
    sections.forEach((s) => this.observer!.observe(s));
  }

  protected openProduct(product: CartaProduct, category?: CartaCategory) {
    const cat =
      category ?? this.carta()?.categories.find((c) => c.products.some((p) => p.id === product.id));
    if (cat) this.detail()?.show(product, cat);
  }

  protected onAdded(event: Added) {
    const before = this.cart.totalCop();
    this.cart.add(event.item);
    const added = this.cart.totalCop() - before;
    this.announcement.set(
      `Agregado: ${event.item.qty} ${event.name}. Tu pedido va en ${formatCop(this.cart.totalCop())}.`,
    );
    // La barra del pedido aparece con el primer plato: se anima cuando ya está pintada.
    afterNextRender(() => flyToCart(event.from, `+${formatCop(added)}`), {
      injector: this.injector,
    });
  }

  protected openCart() {
    const d = this.cartSheet()?.nativeElement;
    if (d && !d.open) d.showModal?.();
  }

  protected closeCart() {
    this.cartSheet()?.nativeElement.close?.();
  }

  protected sheetBackdrop(event: MouseEvent) {
    if (event.target === this.cartSheet()?.nativeElement) this.closeCart();
  }
}
