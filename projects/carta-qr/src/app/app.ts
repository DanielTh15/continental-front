import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  InjectionToken,
  Injector,
  signal,
  untracked,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { CartStore, quickItem } from './cart';
import { CartView } from './cart-view';
import {
  resolveCode,
  slideList,
  fetchCarta,
  isAddonGroup,
  matches,
  normalize,
  staffLoginUrl,
} from './carta-source';
import { Featured } from './featured';
import { formatCop } from './money';
import { type Added, ProductDetail } from './product-detail';
import { ProductCard } from './product-card';
import { initials, sentenceCase } from './text';
import type { CartaProduct, PublicCarta } from './types';
import { Reveal } from './reveal';
import { applyCartaTheme, type CartaTheme, rememberCartaTheme, themeFrom } from './theme';
import { OrderStatus } from './order-status';
import { Loyalty } from './loyalty';
import { PointsView } from './points-view';
import { mesaFromSearch, QrOrder } from './qr-order';
import { WaiterView } from './waiter-view';
import {
  deliveryOn,
  type DeliveryInfo,
  loadDeliveryInfo,
  loadReservationsOn,
  wantsReserva,
  type Modo,
  modoFromSearch,
} from './delivery-info';

/** Lo que la carta usa de las pantallas de domicilio (cargadas aparte, ver `screens`). */
interface Screen {
  show(): void;
  close(): void;
}

/** Solo en desarrollo: la variante pedida por ?fondo=&color= (ver main.ts). */
export const DEV_THEME_PREVIEW = new InjectionToken<CartaTheme | null>('DEV_THEME_PREVIEW');

type State =
  { kind: 'loading' } | { kind: 'ready' } | { kind: 'error'; message: string; retry: boolean };

const reducedMotion = () =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;

/**
 * La carta pública del restaurante (/c/<código>): encabezado, buscador, plato destacado,
 * categorías, platos, detalle y pedido. Sin router, sin HttpClient y sin formularios de Angular:
 * debe cargar rápido en el teléfono del cliente con cualquier señal.
 */
@Component({
  selector: 'carta-root',
  imports: [
    Featured,
    ProductCard,
    ProductDetail,
    CartView,
    WaiterView,
    Reveal,
    OrderStatus,
    PointsView,
  ],
  template: `
    @switch (state().kind) {
      @case ('loading') {
        <!-- Esqueleto con las mismas medidas de la carta: al llegar, nada salta de lugar. -->
        <div class="mx-auto max-w-[90rem]" aria-busy="true">
          <p class="sr-only" role="status">Cargando la carta…</p>
          <div
            class="flex flex-col gap-3 px-4 pt-4 md:px-6 xl:flex-row xl:items-center xl:justify-between xl:gap-8 xl:px-8 xl:pt-6"
            aria-hidden="true"
          >
            <div class="flex items-center gap-3">
              <div class="skeleton size-11 shrink-0 rounded-full xl:size-13"></div>
              <div class="flex flex-col gap-1.5">
                <div class="skeleton h-[18px] w-40 rounded-full"></div>
                <div class="skeleton h-[13px] w-52 rounded-full"></div>
              </div>
            </div>
            <div class="skeleton h-11 rounded-full xl:w-[360px]"></div>
          </div>
          <div
            class="skeleton mx-4 mt-4 h-[372px] rounded-[24px] md:mx-6 xl:mx-8 xl:mt-6 xl:h-[420px]"
            aria-hidden="true"
          ></div>
          <div
            class="flex gap-2 overflow-hidden px-4 pt-4 pb-3 md:px-6 xl:hidden"
            aria-hidden="true"
          >
            @for (w of skeletonChips; track $index) {
              <div class="skeleton h-11 shrink-0 rounded-full" [style.width.px]="w"></div>
            }
          </div>
          <div
            class="xl:grid xl:grid-cols-[200px_minmax(0,1fr)_340px] xl:gap-8 xl:px-8 xl:pt-4"
            aria-hidden="true"
          >
            <div class="hidden xl:block"></div>
            <div class="px-4 pt-6 md:px-6 xl:px-0">
              <div class="skeleton mb-3 h-[26px] w-36 rounded-full"></div>
              <div
                class="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] md:gap-4"
              >
                @for (n of skeletonCards; track n) {
                  <div
                    class="flex flex-col overflow-hidden rounded-[20px] border border-line bg-surface xl:rounded-[22px]"
                  >
                    <div class="skeleton h-[140px] xl:h-[160px]"></div>
                    <div class="flex flex-col gap-2 p-3 xl:p-4">
                      <div class="skeleton h-4 w-3/4 rounded-full"></div>
                      <div class="skeleton h-3 w-full rounded-full"></div>
                      <div class="mt-2 flex items-center justify-between">
                        <div class="skeleton h-4 w-16 rounded-full"></div>
                        <div class="skeleton size-11 rounded-full"></div>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      }
      @case ('error') {
        <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
          <h1 class="title text-[28px] leading-tight">{{ errorTitle() }}</h1>
          <p class="text-[15px] leading-relaxed text-muted">{{ errorMessage() }}</p>
          @if (canRetry()) {
            <button
              type="button"
              class="min-h-12 self-start rounded-full bg-primary px-6 text-[15px] font-bold text-on-primary"
              (click)="load()"
            >
              Intentar de nuevo
            </button>
          }
        </main>
      }
      @case ('ready') {
        @if (carta(); as c) {
          <div class="mx-auto max-w-[90rem] pb-32 xl:pb-12">
            <header
              class="flex flex-col gap-3 px-4 pt-4 md:px-6 xl:flex-row xl:items-center xl:justify-between xl:gap-8 xl:px-8 xl:pt-6"
            >
              <div class="flex flex-wrap items-center gap-3">
                @if (c.restaurant.logo; as logo) {
                  <img
                    [src]="logo.small"
                    width="192"
                    height="192"
                    [alt]="'Logo de ' + c.restaurant.name"
                    class="size-11 shrink-0 rounded-full border border-line object-cover xl:size-13"
                  />
                } @else {
                  <span
                    class="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-[15px] font-extrabold text-on-primary xl:size-13"
                    aria-hidden="true"
                    >{{ monogram() }}</span
                  >
                }
                <div class="min-w-0 flex-1 basis-44">
                  <h1 class="title truncate text-[18px] leading-tight">{{ c.restaurant.name }}</h1>
                  <p class="text-[13px] text-muted">{{ subtitle() }}</p>
                </div>
                @if (deliveryEnabled() || reservationsEnabled()) {
                  <button
                    type="button"
                    class="btn flex min-h-12 shrink-0 items-center gap-2 rounded-full border-2 border-primary px-4 text-[14px] font-bold"
                    [attr.aria-label]="modeLabel() + '. Cambiar'"
                    (click)="askMode()"
                  >
                    {{ modeLabel() }} <span class="text-muted" aria-hidden="true">· Cambiar</span>
                  </button>
                }
                <div class="ml-auto flex shrink-0 items-center gap-2">
                  @if (points()?.enabled()) {
                    <button
                      type="button"
                      class="btn flex min-h-12 shrink-0 items-center gap-2 rounded-full border border-control px-4 text-[14px] font-bold xl:hidden"
                      (click)="openPoints()"
                    >
                      {{ pointsButton() }}
                    </button>
                  }
                  <!-- El personal entra desde aquí; según su rol ve su menú. -->
                  <a
                    data-staff-login
                    [href]="loginUrl"
                    class="btn flex min-h-12 shrink-0 items-center rounded-full bg-primary px-4 text-[14px] font-bold whitespace-nowrap text-on-primary xl:hidden"
                    >Iniciar sesión</a
                  >
                </div>
              </div>
              <div class="flex items-center gap-3 xl:w-[680px]">
                @if (points()?.enabled()) {
                  <button
                    type="button"
                    class="btn hidden min-h-12 shrink-0 items-center gap-2 rounded-full border border-control px-4 text-[14px] font-bold xl:flex"
                    (click)="openPoints()"
                  >
                    {{ pointsButton() }}
                  </button>
                }
                <div role="search" class="relative min-w-0 flex-1">
                  <label for="buscar" class="sr-only">Buscar en la carta</label>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    class="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                  >
                    <circle cx="11" cy="11" r="6.5" />
                    <path d="m16 16 4 4" />
                  </svg>
                  <input
                    id="buscar"
                    type="search"
                    autocomplete="off"
                    placeholder="Buscar platos"
                    class="h-11 w-full rounded-full border border-control bg-surface pr-4 pl-11 text-[14px] placeholder:text-muted"
                    [value]="query()"
                    (input)="query.set($any($event.target).value)"
                  />
                </div>
                <a
                  data-staff-login
                  [href]="loginUrl"
                  class="btn hidden min-h-12 shrink-0 items-center rounded-full bg-primary px-4 text-[14px] font-bold whitespace-nowrap text-on-primary xl:flex"
                  >Iniciar sesión</a
                >
              </div>
            </header>

            @if (!query()) {
              <!-- Bienvenida: lo primero que ve el cliente, antes de los destacados y la carta. -->
              <section
                class="mx-4 mt-6 md:mx-6 xl:mx-8 xl:mt-8"
                aria-labelledby="bienvenida-titulo"
              >
                <p class="text-[13px] font-extrabold tracking-[0.08em] text-primary">
                  BIENVENIDO A
                </p>
                <h2
                  id="bienvenida-titulo"
                  class="title mt-1 text-[30px] leading-[1.05] md:text-[40px] xl:text-[52px]"
                >
                  {{ c.restaurant.name }}
                </h2>
                <p class="mt-1 text-[18px] font-bold md:text-[22px]">Un mundo de sabor.</p>
                <p class="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted md:text-[16px]">
                  Comida de calidad, preparada al momento con los mejores ingredientes y sabores
                  únicos que no vas a encontrar en otro lugar. Mira nuestros recomendados, elige lo
                  que se te antoje y arma tu pedido.
                </p>
              </section>
            }

            @if (!query() && featured().length) {
              <carta-featured
                class="mx-4 mt-4 md:mx-6 xl:mx-8 xl:mt-6"
                [products]="featured()"
                [labels]="featuredLabels()"
                (add)="quickAdd($event)"
              />
            }

            <div
              class="xl:grid xl:grid-cols-[200px_minmax(0,1fr)_340px] xl:items-start xl:gap-8 xl:px-8 xl:pt-4"
            >
              <!-- Escritorio: categorías en una lista vertical. -->
              <nav aria-label="Categorías" class="sticky top-6 hidden pt-6 xl:block">
                <ul class="flex flex-col gap-1">
                  <li>
                    <button
                      type="button"
                      (click)="goHome()"
                      class="btn flex min-h-12 w-full items-center gap-2 rounded-full border border-control px-4 text-[15px] font-bold"
                    >
                      <span aria-hidden="true">⌂</span> Inicio
                    </button>
                  </li>
                  @for (cat of visible(); track cat.id) {
                    <li>
                      <a
                        [href]="path + '#cat-' + cat.id"
                        (click)="goTo($event, cat.id)"
                        class="flex min-h-12 items-center rounded-full px-4 text-[15px] font-semibold hover:bg-surface aria-[current=true]:bg-primary aria-[current=true]:text-on-primary"
                        [attr.aria-current]="active() === cat.id ? 'true' : null"
                        >{{ cap(cat.name) }}</a
                      >
                    </li>
                  }
                  @if (addons().length) {
                    <li>
                      <a
                        [href]="path + '#cat-adiciones'"
                        (click)="goTo($event, 'adiciones')"
                        class="flex min-h-12 items-center rounded-full px-4 text-[15px] font-semibold hover:bg-surface aria-[current=true]:bg-primary aria-[current=true]:text-on-primary"
                        [attr.aria-current]="active() === 'adiciones' ? 'true' : null"
                        >Adiciones</a
                      >
                    </li>
                  }
                </ul>
              </nav>

              <main class="min-w-0">
                <!-- Teléfono y tableta: chips con desplazamiento horizontal. -->
                <nav
                  aria-label="Ir a una categoría"
                  class="sticky top-0 z-20 bg-background pt-4 pb-3 xl:hidden"
                >
                  <ul #chips class="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:px-6">
                    <!-- Siempre a la vista (la barra es fija): vuelve al comienzo de la carta. -->
                    <li class="shrink-0">
                      <button
                        type="button"
                        (click)="goHome()"
                        class="btn inline-flex min-h-12 items-center gap-1.5 rounded-full border border-primary px-4 text-[14px] font-bold whitespace-nowrap text-primary"
                      >
                        <span aria-hidden="true">⌂</span> Inicio
                      </button>
                    </li>
                    @for (cat of visible(); track cat.id) {
                      <li class="shrink-0">
                        <a
                          [href]="path + '#cat-' + cat.id"
                          [attr.data-chip]="cat.id"
                          (click)="goTo($event, cat.id)"
                          class="btn inline-flex min-h-12 items-center rounded-full border border-control bg-background px-4 text-[14px] font-semibold whitespace-nowrap aria-[current=true]:border-primary aria-[current=true]:bg-primary aria-[current=true]:text-on-primary"
                          [attr.aria-current]="active() === cat.id ? 'true' : null"
                          >{{ cap(cat.name) }}</a
                        >
                      </li>
                    }
                    @if (addons().length) {
                      <li class="shrink-0">
                        <a
                          [href]="path + '#cat-adiciones'"
                          data-chip="adiciones"
                          (click)="goTo($event, 'adiciones')"
                          class="btn inline-flex min-h-12 items-center rounded-full border border-control bg-background px-4 text-[14px] font-semibold whitespace-nowrap aria-[current=true]:border-primary aria-[current=true]:bg-primary aria-[current=true]:text-on-primary"
                          [attr.aria-current]="active() === 'adiciones' ? 'true' : null"
                          >Adiciones</a
                        >
                      </li>
                    }
                  </ul>
                </nav>

                <p class="sr-only" aria-live="polite">{{ searchStatus() }}</p>
                @if (query() && visible().length === 0 && addons().length === 0) {
                  <p class="px-4 pt-6 text-[15px] text-muted md:px-6 xl:px-0">
                    No encontramos “{{ query() }}” en la carta. Prueba con otra palabra.
                  </p>
                }

                @for (cat of visible(); track cat.id) {
                  <section
                    [id]="'cat-' + cat.id"
                    [attr.data-category]="cat.id"
                    tabindex="-1"
                    class="scroll-mt-[72px] px-4 pt-6 outline-none md:px-6 xl:scroll-mt-0 xl:px-0"
                    [attr.aria-labelledby]="'cat-titulo-' + cat.id"
                  >
                    <div class="mb-3 flex items-baseline justify-between gap-3">
                      <h2 [id]="'cat-titulo-' + cat.id" class="title text-[22px] xl:text-[28px]">
                        {{ cap(cat.name) }}
                      </h2>
                      <p class="text-[13px] text-muted">
                        {{
                          cat.products.length === 1 ? '1 plato' : cat.products.length + ' platos'
                        }}
                      </p>
                    </div>
                    <ul
                      class="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] md:gap-4"
                    >
                      @for (p of cat.products; track p.id) {
                        <li [cartaReveal]="p.id">
                          <carta-product-card
                            class="h-full"
                            [product]="p"
                            (open)="openProduct(p)"
                            (add)="quickAdd(p)"
                          />
                        </li>
                      }
                    </ul>
                  </section>
                }

                <!-- Adiciones: al final, con su precio. Se eligen dentro de cada plato. -->
                @if (addons().length) {
                  <section
                    id="cat-adiciones"
                    data-category="adiciones"
                    tabindex="-1"
                    class="scroll-mt-[72px] px-4 pt-6 outline-none md:px-6 xl:scroll-mt-0 xl:px-0"
                    aria-labelledby="cat-titulo-adiciones"
                  >
                    <div class="mb-1 flex items-baseline justify-between gap-3">
                      <h2 id="cat-titulo-adiciones" class="title text-[22px] xl:text-[28px]">
                        Adiciones
                      </h2>
                      <p class="text-[13px] text-muted">
                        {{ addons().length === 1 ? '1 adición' : addons().length + ' adiciones' }}
                      </p>
                    </div>
                    <p class="mb-3 text-[14px] text-muted">
                      Se agregan a tu plato: tócalo y elige las que quieras.
                    </p>
                    <ul
                      class="grid grid-cols-1 divide-y divide-line rounded-[22px] border border-line px-4 md:grid-cols-2 md:gap-x-8 md:divide-y-0"
                    >
                      @for (a of addons(); track a.id) {
                        <li class="flex min-h-12 items-center justify-between gap-3 py-2">
                          <span class="text-[15px] font-semibold">{{ cap(a.name) }}</span>
                          <span class="price shrink-0 text-[15px]"
                            >+{{ money(a.priceDeltaCop) }}</span
                          >
                        </li>
                      }
                    </ul>
                  </section>
                }

                <p class="px-4 pt-10 text-[12px] text-muted md:px-6 xl:px-0">
                  Precios en pesos colombianos. Las fotos son de referencia.
                </p>
              </main>

              <!-- Tableta: el pedido debajo de la carta. Escritorio: columna derecha fija. -->
              <aside
                #panel
                id="pedido"
                class="hidden px-6 pt-10 md:block xl:sticky xl:top-6 xl:px-0 xl:pt-6"
                aria-labelledby="panel-titulo"
              >
                <div
                  class="flex flex-col overflow-hidden rounded-[22px] border border-line bg-background xl:max-h-[calc(100dvh-3rem)]"
                >
                  <carta-cart-view
                    idPrefix="panel"
                    [lines]="cart.lines()"
                    [count]="cart.count()"
                    [cartaCode]="carta()?.restaurant?.code ?? ''"
                    [(code)]="cart.code"
                    [discountCop]="cart.discountCop()"
                    [codeApplies]="cart.codeApplies()"
                    [totalCop]="cart.totalCop()"
                    (qty)="cart.setQty($event.key, $event.qty)"
                    (showWaiter)="waiter()?.show()"
                    [ordering]="qr()?.canOrder() ?? false"
                    [table]="qr()?.table()?.label ?? null"
                    [mesaNumero]="qr()?.mesaNumero() ?? ''"
                    (mesaNumeroChange)="qr()?.mesaNumero.set($event)"
                    [sending]="qr()?.sending() ?? false"
                    [waiting]="qr()?.waiting() ?? false"
                    [error]="qr()?.error() ?? null"
                    (send)="sendOrder()"
                    [mode]="mode()"
                    [deliveryFeeCop]="deliveryInfo()?.feeCop ?? 0"
                    [feeVaries]="!!deliveryInfo()?.zones?.length"
                    [minOrderCop]="deliveryInfo()?.minOrderCop ?? 0"
                    (deliver)="openDelivery()"
                  />
                </div>
              </aside>
            </div>
          </div>

          <!-- Teléfono y tableta: barra flotante del pedido (la única sombra de la carta). -->
          @if (qr()?.request() || !panelInView()) {
            <div
              class="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6"
            >
              @if (qr()?.request(); as r) {
                <carta-order-status
                  class="mx-auto w-full max-w-xl"
                  [request]="r"
                  (dismiss)="qr()?.dismiss()"
                />
              }
              @if (!panelInView()) {
                <!-- El carrito siempre a la vista: grande, con el número de productos, y salta al agregar. -->
                <button
                  #bar
                  type="button"
                  class="btn mx-auto flex min-h-[4.5rem] w-full max-w-xl xl:hidden items-center gap-3 rounded-full bg-ink py-2 pr-2 pl-2 text-on-ink shadow-[0_12px_28px_-10px_var(--carta-scrim)]"
                  (click)="openCart()"
                >
                  <span
                    class="relative grid size-14 shrink-0 place-items-center rounded-full bg-primary text-on-primary"
                    [class.cart-bump]="bump() % 2 === 1"
                    [class.cart-bump-2]="bump() > 0 && bump() % 2 === 0"
                    aria-hidden="true"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      class="size-7"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path
                        d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L21 8H6"
                      />
                      <circle cx="9.5" cy="20" r="1.3" />
                      <circle cx="17" cy="20" r="1.3" />
                    </svg>
                    <span
                      class="absolute -top-1 -right-1 grid h-7 min-w-7 place-items-center rounded-full bg-on-ink px-1.5 text-[15px] font-extrabold text-ink tabular-nums"
                      >{{ cart.count() }}</span
                    >
                  </span>
                  <span class="flex min-w-0 flex-col items-start text-left leading-tight">
                    <span class="text-[18px] font-extrabold">{{
                      cart.count() ? 'Ver mi pedido' : 'Tu pedido'
                    }}</span>
                    <span class="text-[13px] opacity-80">{{
                      cart.count() === 0
                        ? 'Aún vacío: toca «Agregar»'
                        : cart.count() === 1
                          ? '1 producto'
                          : cart.count() + ' productos'
                    }}</span>
                  </span>
                  @if (cart.count() > 0) {
                    <span
                      class="ml-auto shrink-0 rounded-full bg-on-ink px-5 py-3 text-[18px] font-extrabold text-ink tabular-nums"
                      >{{ money(cart.totalCop() - cart.discountCop()) }}</span
                    >
                  }
                </button>
              }
            </div>
          }

          <!-- Teléfono: el pedido en pantalla completa. -->
          <dialog
            #cartScreen
            class="screen"
            aria-labelledby="hoja-titulo"
            (click)="screenBackdrop($event)"
          >
            <carta-cart-view
              class="h-full max-h-[inherit]"
              idPrefix="hoja"
              [lines]="cart.lines()"
              [count]="cart.count()"
              [cartaCode]="carta()?.restaurant?.code ?? ''"
              [(code)]="cart.code"
              [discountCop]="cart.discountCop()"
              [codeApplies]="cart.codeApplies()"
              [totalCop]="cart.totalCop()"
              (qty)="cart.setQty($event.key, $event.qty)"
              (showWaiter)="waiter()?.show()"
              [ordering]="qr()?.canOrder() ?? false"
              [table]="qr()?.table()?.label ?? null"
              [mesaNumero]="qr()?.mesaNumero() ?? ''"
              (mesaNumeroChange)="qr()?.mesaNumero.set($event)"
              [sending]="qr()?.sending() ?? false"
              [waiting]="qr()?.waiting() ?? false"
              [error]="qr()?.error() ?? null"
              (send)="sendOrder()"
              [mode]="mode()"
              [deliveryFeeCop]="deliveryInfo()?.feeCop ?? 0"
              [feeVaries]="!!deliveryInfo()?.zones?.length"
              [minOrderCop]="deliveryInfo()?.minOrderCop ?? 0"
              (deliver)="openDelivery()"
            >
              <button
                type="button"
                class="btn flex min-h-12 shrink-0 items-center gap-1.5 rounded-full pr-5 pl-3.5 text-[15px] font-bold border border-control"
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
                  stroke-linejoin="round"
                >
                  <path d="M15 5l-7 7 7 7" />
                </svg>
                Atrás
              </button>
            </carta-cart-view>
          </dialog>

          <carta-product-detail [modifierGroups]="c.modifierGroups" (added)="onAdded($event)" />
          @if (points(); as l) {
            @if (l.enabled()) {
              <carta-points [loyalty]="l" />
            }
          }
          <!-- Domicilios (experimental): sus pantallas se cargan aparte, solo si se usan. -->
          <ng-container #lazyHost />
          <carta-waiter-view
            [lines]="cart.lines()"
            [totalCop]="cart.totalCop()"
            [restaurant]="c.restaurant.name"
          />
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
  protected readonly query = signal('');
  protected readonly active = signal<string | null>(null);
  protected readonly announcement = signal('');
  /** En tableta el pedido está bajo la carta: cuando ya se ve, la barra flotante sobra. */
  protected readonly panelInView = signal(false);
  /** Sube cada vez que se agrega algo: el carrito «salta» para que se note. */
  protected readonly bump = signal(0);
  private lastCount = 0;
  protected readonly cart = new CartStore(this.carta);
  /** Pedir desde la carta (QR único; el cliente escribe su mesa): se crea al saber el restaurante. */
  protected readonly qr = signal<QrOrder | null>(null);
  /** Domicilios por link (experimental): se crea al saber el restaurante. */
  protected readonly deliveryInfo = signal<DeliveryInfo | null>(null);
  protected readonly deliveryEnabled = computed(() => deliveryOn(this.deliveryInfo()));
  /** Reservas desde la carta (experimental). */
  protected readonly reservationsEnabled = signal(false);
  private deliveryAsked = false;
  /** Cómo entró: QR del restaurante, link de domicilios o null (se le pregunta). */
  private readonly modo = signal<Modo | null>(modoFromSearch(globalThis.location?.search ?? ''));
  /** El modo en uso: domicilio solo si el restaurante lo tiene encendido. */
  protected readonly mode = computed<Modo>(() =>
    this.modo() === 'domicilio' && this.deliveryEnabled() ? 'domicilio' : 'mesa',
  );
  protected readonly modeLabel = computed(() =>
    this.mode() === 'domicilio' ? 'Domicilio' : 'En el restaurante',
  );
  protected readonly subtitle = computed(() =>
    this.mode() === 'domicilio'
      ? 'Arma tu pedido y te lo llevamos'
      : 'Mira la carta y arma tu pedido',
  );
  private readonly lazyHost = viewChild('lazyHost', { read: ViewContainerRef });
  private lazyScreens: Promise<{
    view: Screen | null;
    choice: Screen;
    reserve: Screen | null;
  }> | null = null;
  /** Puntos Continental (si el restaurante los tiene encendidos). */
  protected readonly points = signal<Loyalty | null>(null);
  protected readonly pointsButton = computed(() => {
    const me = this.points()?.me();
    return me
      ? `Mis puntos · ${new Intl.NumberFormat('es-CO').format(me.balance)}`
      : 'Puntos Continental';
  });

  protected readonly cap = sentenceCase;
  protected readonly money = formatCop;
  /** Los enlaces a las categorías llevan la ruta: con <base href="/">, "#cat-x" saldría de la carta. */
  protected readonly path = globalThis.location?.pathname ?? '';

  /** Los platos de la portada: los destacados (carrusel) o uno elegido por la regla. */
  private readonly slides = computed(() => {
    const c = this.carta();
    return c ? slideList(c) : [];
  });
  protected readonly featured = computed(() => this.slides().map((s) => s.product));
  protected readonly featuredLabels = computed(() => this.slides().map((s) => s.label));
  protected readonly skeletonChips = [80, 96, 90, 84, 104];
  protected readonly skeletonCards = [1, 2, 3, 4, 5, 6];
  private readonly devPreview = inject(DEV_THEME_PREVIEW, { optional: true });
  protected readonly monogram = computed(() => initials(this.carta()?.restaurant.name ?? ''));
  /** Categorías con los platos que coinciden con la búsqueda (las vacías no se muestran). */
  protected readonly visible = computed(() => {
    const q = this.query();
    return (this.carta()?.categories ?? [])
      .map((c) => ({ ...c, products: c.products.filter((p) => matches(p, c.name, q)) }))
      .filter((c) => c.products.length > 0);
  });
  /**
   * Las adiciones (grupos «Adicionales»/«Adiciones») van como última sección, con su precio, para
   * que el cliente las vea; se eligen dentro de cada plato. Siguen la búsqueda.
   */
  protected readonly addons = computed(() => {
    const q = this.query();
    const seen = new Set<string>();
    return (this.carta()?.modifierGroups ?? [])
      .filter((g) => isAddonGroup(g.name))
      .flatMap((g) => g.modifiers)
      .filter((m) => !seen.has(m.id) && (seen.add(m.id), true))
      .filter((m) => !q.trim() || normalize(m.name).includes(normalize(q)));
  });
  /** «Iniciar sesión» lleva a la app del personal (según el rol, ve su menú). */
  protected readonly loginUrl = staffLoginUrl(globalThis.location);
  protected readonly searchStatus = computed(() => {
    if (!this.query().trim()) return '';
    const n = this.visible().reduce((s, c) => s + c.products.length, 0);
    if (n === 0) return this.addons().length ? 'Solo se encontraron adiciones' : 'Sin resultados';
    return n === 1 ? '1 plato encontrado' : `${n} platos encontrados`;
  });
  private readonly groups = computed(
    () => new Map((this.carta()?.modifierGroups ?? []).map((g) => [g.id, g])),
  );

  private readonly detail = viewChild(ProductDetail);
  protected readonly waiter = viewChild(WaiterView);
  private readonly cartScreen = viewChild<ElementRef<HTMLDialogElement>>('cartScreen');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly bar = viewChild<ElementRef<HTMLElement>>('bar');
  private readonly chips = viewChild<ElementRef<HTMLElement>>('chips');
  private observer: IntersectionObserver | null = null;
  private panelObserver: IntersectionObserver | null = null;

  constructor() {
    void this.load();
    effect(() => {
      const n = this.cart.count();
      if (n > this.lastCount) untracked(() => this.bump.update((b) => b + 1));
      this.lastCount = n;
    });
    this.destroyRef.onDestroy(() => {
      this.observer?.disconnect();
      this.panelObserver?.disconnect();
    });
    effect(() => {
      const panel = this.panel()?.nativeElement;
      this.panelObserver?.disconnect();
      if (!panel || typeof IntersectionObserver === 'undefined') return;
      this.panelObserver = new IntersectionObserver(
        ([e]) => this.panelInView.set(!!e?.isIntersecting),
        {
          threshold: 0.25,
        },
      );
      this.panelObserver.observe(panel);
    });
    // Cada vez que cambian las secciones visibles (al buscar), se vuelven a observar.
    effect(() => {
      this.visible();
      afterNextRender(() => this.watchSections(), { injector: this.injector });
    });
    // Mantiene a la vista la categoría activa en la tira de chips.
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
    const code = await resolveCode(globalThis.location?.pathname ?? '');
    if (!code) {
      this.state.set({
        kind: 'error',
        retry: false,
        message: 'Escanea el código QR del restaurante o pide la dirección de su carta.',
      });
      return;
    }
    this.state.set({ kind: 'loading' });
    const result = await fetchCarta(code);
    if (!result.ok) {
      this.state.set({ kind: 'error', message: result.message, retry: result.kind === 'network' });
      return;
    }
    // La apariencia que eligió el administrador (o, en desarrollo, la de ?fondo=&color=).
    const theme = this.devPreview ?? themeFrom(result.carta.theme);
    applyCartaTheme(document.documentElement, theme);
    if (!this.devPreview) rememberCartaTheme(globalThis.localStorage, code, theme);
    this.carta.set(result.carta);
    this.state.set({ kind: 'ready' });
    if (!this.qr()) {
      const qr = new QrOrder(code, mesaFromSearch(globalThis.location?.search ?? ''));
      this.qr.set(qr);
      this.destroyRef.onDestroy(() => qr.stop());
      void qr.init();
    }
    if (!this.deliveryAsked) {
      this.deliveryAsked = true;
      void Promise.all([loadDeliveryInfo(code), loadReservationsOn(code)]).then(
        ([info, reservas]) => {
          this.deliveryInfo.set(info);
          this.reservationsEnabled.set(reservas);
          this.afterDeliveryInfo(code);
        },
      );
    }
    if (!this.points()) {
      const l = new Loyalty(code);
      this.points.set(l);
      void l.init();
    }
    document.title = `Carta de ${result.carta.restaurant.name}`;
  }

  /**
   * Tocar una categoría lleva a su sección (sin cambiar de página: la carta puede vivir en una ruta
   * o dentro de otra página). El foco pasa a la sección para quien usa teclado o lector.
   */
  /** Inicio: borra la búsqueda y sube al comienzo de la carta (bienvenida y recomendados). */
  protected goHome() {
    this.closeCart();
    this.query.set('');
    globalThis.scrollTo?.({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  protected goTo(event: Event, id: string) {
    const section = document.getElementById(`cat-${id}`);
    if (!section) return;
    event.preventDefault();
    this.active.set(id);
    section.scrollIntoView?.({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    section.focus?.({ preventScroll: true });
  }

  /** Marca la categoría que se está viendo (los chips y la lista la resaltan). */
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

  protected openProduct(product: CartaProduct) {
    this.detail()?.show(product);
  }

  /** "+" y "Agregar": directo si no hay nada que elegir; si no, abre el detalle. */
  protected quickAdd(product: CartaProduct) {
    const item = quickItem(product, this.groups());
    if (!item) {
      this.openProduct(product);
      return;
    }
    this.onAdded({ item, name: sentenceCase(product.name) });
  }

  protected onAdded(event: Added) {
    this.cart.add(event.item);
    this.announcement.set(
      `Agregado: ${event.item.qty} ${event.name}. Tu pedido va en ${formatCop(this.cart.totalCop())}.`,
    );
    // La barra aparece con el primer plato: el latido va cuando ya está pintada.
    afterNextRender(
      () => {
        const bar = this.bar()?.nativeElement;
        if (!bar || reducedMotion() || typeof bar.animate !== 'function') return;
        bar.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }],
          { duration: 260, easing: 'ease-out' },
        );
      },
      { injector: this.injector },
    );
  }

  private modeKey(code: string) {
    return `carta:${code}:modo`;
  }

  /** Sin QR de mesa ni link de domicilios: se recuerda lo elegido en esta visita o se pregunta. */
  private afterDeliveryInfo(code: string) {
    // El link de reservas (?reserva) abre directo la pantalla de reservas.
    if (this.reservationsEnabled() && wantsReserva(globalThis.location?.search ?? '')) {
      this.modo.set('mesa');
      this.openReservation();
      return;
    }
    if (!(this.deliveryEnabled() || this.reservationsEnabled()) || this.modo()) return;
    let saved: string | null = null;
    try {
      saved = globalThis.sessionStorage?.getItem(this.modeKey(code)) ?? null;
    } catch {
      /* sin almacenamiento */
    }
    if (saved === 'mesa' || saved === 'domicilio') this.modo.set(saved);
    else this.askMode();
  }

  /**
   * Las pantallas de domicilio (pregunta y datos de entrega) van en otro archivo: la carta de mesa
   * no las descarga.
   */
  private screens() {
    this.lazyScreens ??= (async () => {
      const [{ DeliveryView }, { ModeChoice }, { ReservationView }] = await Promise.all([
        import('./delivery-view'),
        import('./mode-choice'),
        import('./reservation-view'),
      ]);
      const host = this.lazyHost();
      if (!host) throw new Error('La carta aún no está lista');
      const name = this.carta()?.restaurant.name ?? '';
      const code = this.carta()?.restaurant.code ?? '';
      const info = this.deliveryInfo();
      let view: Screen | null = null;
      if (info && this.deliveryEnabled()) {
        const ref = host.createComponent(DeliveryView);
        ref.setInput('code', code);
        ref.setInput('info', info);
        ref.setInput('cart', this.cart);
        ref.setInput('restaurant', name);
        ref.instance.back.subscribe(() => this.openCart());
        ref.instance.home.subscribe(() => this.goHome());
        ref.instance.done.subscribe(() => this.cart.clear());
        this.destroyRef.onDestroy(() => ref.destroy());
        view = ref.instance;
      }
      let reserve: Screen | null = null;
      if (this.reservationsEnabled()) {
        const ref = host.createComponent(ReservationView);
        ref.setInput('code', code);
        ref.instance.home.subscribe(() => this.goHome());
        this.destroyRef.onDestroy(() => ref.destroy());
        reserve = ref.instance;
      }
      const choice = host.createComponent(ModeChoice);
      choice.setInput('restaurant', name);
      choice.setInput('delivery', this.deliveryEnabled());
      choice.setInput('reservations', this.reservationsEnabled());
      choice.instance.chosen.subscribe((m) => this.chooseMode(m));
      this.destroyRef.onDestroy(() => choice.destroy());
      return { view, choice: choice.instance as Screen, reserve };
    })();
    this.lazyScreens.catch(() => (this.lazyScreens = null));
    return this.lazyScreens;
  }

  /** Muestra la pregunta cuando ya terminó el logo animado de la entrada. */
  protected askMode() {
    const show = async () => {
      if (document.getElementById('carta-splash')) setTimeout(() => void show(), 200);
      else (await this.screens()).choice.show();
    };
    void show();
  }

  protected chooseMode(m: Modo | 'reserva') {
    void this.screens().then((s) => s.choice.close());
    if (m === 'reserva') {
      // Reservar no cambia cómo se pide: al volver, la carta queda como en el restaurante.
      if (!this.modo()) this.modo.set('mesa');
      this.openReservation();
      return;
    }
    this.modo.set(m);
    const code = this.carta()?.restaurant.code;
    if (code)
      try {
        globalThis.sessionStorage?.setItem(this.modeKey(code), m);
      } catch {
        /* sin almacenamiento */
      }
    this.announcement.set(
      m === 'domicilio'
        ? 'Modo domicilio: arma tu pedido y te lo llevamos.'
        : 'Pedido en el restaurante.',
    );
  }

  /** «Continuar con el domicilio»: los datos de entrega en pantalla completa. */
  protected openDelivery() {
    this.closeCart();
    void this.screens().then((s) => s.view?.show());
  }

  /** «Reservar una mesa»: día, hora, personas, mesa y datos en pantalla completa. */
  protected openReservation() {
    this.closeCart();
    const show = async () => {
      if (document.getElementById('carta-splash')) setTimeout(() => void show(), 200);
      else (await this.screens()).reserve?.show();
    };
    void show();
  }

  /** Teléfono: el pedido en pantalla completa. Tableta: baja al panel que está bajo la carta. */
  /** Envía el pedido al mesero; si llegó, el carrito se vacía y se ve el estado abajo. */
  protected openPoints() {
    this.points()?.openRequests.update((n) => n + 1);
  }

  protected async sendOrder() {
    const qr = this.qr();
    if (!qr) return;
    if (await qr.send(this.cart.lines(), this.cart.code()?.code ?? null)) {
      this.cart.clear();
      this.closeCart();
      this.announcement.set('Pedido enviado. Esperando que el mesero lo confirme.');
    }
  }

  protected openCart() {
    const wide = globalThis.matchMedia?.('(min-width: 48rem)').matches ?? false;
    const panel = this.panel()?.nativeElement;
    if (wide && panel) {
      panel.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    const d = this.cartScreen()?.nativeElement;
    if (d && !d.open) d.showModal?.();
  }

  protected closeCart() {
    this.cartScreen()?.nativeElement.close?.();
  }

  protected screenBackdrop(event: MouseEvent) {
    if (event.target === this.cartScreen()?.nativeElement) this.closeCart();
  }
}
