import { Component, computed, effect, input, output, signal } from '@angular/core';
import { priceFrom } from './carta-source';
import { formatCop } from './money';
import { Photo } from './photo';
import { sentenceCase } from './text';
import type { CartaProduct } from './types';

export const AUTO_MS = 5000;
const SWIPE_PX = 40;

const reducedMotion = () =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;

/**
 * El plato destacado: tarjeta con foto arriba en el teléfono; en escritorio, una banda con el texto
 * a la izquierda y la foto a la derecha. Con varios destacados es un carrusel del MISMO tamaño:
 * los platos están apilados en la misma celda (manda el más alto) y cambian con un fundido. Avanza
 * solo cada 5 s, salvo con el mouse encima, el foco dentro, después de tocarlo, con "Pausar" o con
 * "reducir movimiento". Puntos abajo, flechas en escritorio y deslizar con el dedo.
 */
@Component({
  selector: 'carta-featured',
  imports: [Photo],
  host: { class: 'block' },
  template: `
    <section
      class="card relative overflow-hidden rounded-[24px] border border-line bg-surface"
      [attr.aria-roledescription]="many() ? 'carrusel' : null"
      [attr.aria-label]="many() ? 'Platos destacados' : null"
      [attr.aria-labelledby]="many() ? null : 'destacado-nombre-0'"
      (mouseenter)="hover.set(true)"
      (mouseleave)="hover.set(false)"
      (focusin)="focused.set(true)"
      (focusout)="onFocusOut($event)"
    >
      <div
        class="grid touch-pan-y"
        [attr.aria-live]="playing() ? 'off' : 'polite'"
        (pointerdown)="onPointerDown($event)"
        (pointerup)="onPointerUp($event)"
      >
        @for (p of products(); track p.id; let i = $index) {
          <div
            class="flex flex-col [grid-area:1/1] motion-safe:transition-opacity motion-safe:duration-500 xl:h-[420px] xl:flex-row-reverse"
            [class.opacity-0]="i !== index()"
            [class.invisible]="i !== index()"
            [attr.inert]="i !== index() ? '' : null"
            [attr.role]="many() ? 'group' : null"
            [attr.aria-roledescription]="many() ? 'plato' : null"
            [attr.aria-label]="many() ? i + 1 + ' de ' + products().length : null"
          >
            <carta-photo
              class="card-photo h-[210px] xl:h-full xl:min-w-0 xl:flex-[1.1]"
              [photo]="p.photo"
              [priority]="i === 0"
              sizes="(min-width: 75rem) 50vw, 100vw"
            />
            <div
              class="flex flex-col gap-2 p-5 xl:min-w-0 xl:flex-1 xl:justify-center xl:gap-4 xl:p-12"
            >
              <p class="text-[12px] font-extrabold tracking-[0.06em] text-primary xl:text-[13px]">
                {{ labels()[i] ?? 'EL FAVORITO DE LA CASA' }}
              </p>
              <h2
                [id]="'destacado-nombre-' + i"
                class="title text-[24px] leading-[1.1] xl:text-[52px] xl:leading-[1.02]"
              >
                {{ cap(p.name) }}
              </h2>
              @if (p.description; as d) {
                <p class="text-[13px] leading-relaxed text-muted xl:max-w-md xl:text-[16px]">
                  {{ d }}
                </p>
              }
              <div class="mt-2 flex items-center justify-between gap-4 xl:justify-start xl:gap-6">
                <p class="text-[18px] xl:text-[24px]">
                  @if (priceOf(p).varies) {
                    <span class="text-[13px] font-semibold text-muted">desde </span>
                  }
                  <span class="price">{{ money(priceOf(p).cop) }}</span>
                </p>
                <button
                  type="button"
                  class="btn min-h-14 rounded-full bg-primary px-7 text-[17px] font-extrabold text-on-primary"
                  [attr.aria-label]="'Agregar ' + cap(p.name)"
                  (click)="add.emit(p)"
                >
                  Agregar
                </button>
              </div>
            </div>
          </div>
        }
      </div>

      @if (many()) {
        <!-- Controles sobre el borde inferior de la foto: la tarjeta mide lo mismo que sin carrusel. -->
        <div
          class="absolute inset-x-0 top-[158px] flex justify-center xl:top-auto xl:right-0 xl:bottom-3 xl:left-auto xl:w-[52.4%]"
        >
          <div class="flex items-center gap-0.5 rounded-full border border-line bg-background px-1">
            <button
              type="button"
              class="btn hidden size-11 place-items-center rounded-full xl:grid"
              aria-label="Plato anterior"
              (click)="go(index() - 1)"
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
            </button>
            @for (p of products(); track p.id; let i = $index) {
              <button
                type="button"
                class="btn grid size-11 place-items-center rounded-full"
                [attr.aria-label]="'Ver plato ' + (i + 1) + ': ' + cap(p.name)"
                [attr.aria-current]="i === index() ? 'true' : null"
                (click)="go(i)"
              >
                <span
                  aria-hidden="true"
                  class="block h-2 rounded-full motion-safe:transition-all"
                  [class]="i === index() ? 'w-5 bg-primary' : 'w-2 bg-muted'"
                ></span>
              </button>
            }
            <button
              type="button"
              class="btn hidden size-11 place-items-center rounded-full xl:grid"
              aria-label="Plato siguiente"
              (click)="go(index() + 1)"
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
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
            @if (canAutoplay()) {
              <button
                type="button"
                class="btn grid size-11 place-items-center rounded-full"
                [attr.aria-label]="userPaused() ? 'Reanudar el carrusel' : 'Pausar el carrusel'"
                (click)="userPaused.set(!userPaused())"
              >
                @if (userPaused()) {
                  <svg aria-hidden="true" viewBox="0 0 24 24" class="size-4" fill="currentColor">
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                } @else {
                  <svg aria-hidden="true" viewBox="0 0 24 24" class="size-4" fill="currentColor">
                    <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
                  </svg>
                }
              </button>
            }
          </div>
        </div>
      }
    </section>
  `,
})
export class Featured {
  readonly products = input.required<CartaProduct[]>();
  /** Etiqueta de cada diapositiva (misma posición que `products`). */
  readonly labels = input<readonly string[]>([]);
  readonly add = output<CartaProduct>();

  protected readonly index = signal(0);
  protected readonly hover = signal(false);
  protected readonly focused = signal(false);
  /** Botón Pausar, o tocó el carrusel (en el teléfono no hay "quitar el mouse"). */
  protected readonly userPaused = signal(false);
  protected readonly many = computed(() => this.products().length > 1);
  /** Sin "reducir movimiento": con él, el carrusel no avanza solo (ni hace falta "Pausar"). */
  protected readonly canAutoplay = signal(!reducedMotion());
  protected readonly playing = computed(
    () =>
      this.many() && this.canAutoplay() && !this.userPaused() && !this.hover() && !this.focused(),
  );

  protected readonly cap = sentenceCase;
  protected readonly money = formatCop;
  private pointerX: number | null = null;

  constructor() {
    // Si la lista cambia (la carta se actualizó), vuelve a un plato que exista.
    effect(() => {
      if (this.index() >= this.products().length) this.index.set(0);
    });
    effect((onCleanup) => {
      if (!this.playing()) return;
      const timer = setInterval(() => this.go(this.index() + 1), AUTO_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  protected priceOf(p: CartaProduct) {
    return priceFrom(p);
  }

  go(i: number) {
    const n = this.products().length;
    if (n) this.index.set(((i % n) + n) % n);
  }

  protected onFocusOut(event: FocusEvent) {
    const section = event.currentTarget as HTMLElement;
    if (!section.contains(event.relatedTarget as Node | null)) this.focused.set(false);
  }

  protected onPointerDown(event: PointerEvent) {
    this.pointerX = event.clientX;
    if (event.pointerType !== 'mouse') this.userPaused.set(true);
  }

  protected onPointerUp(event: PointerEvent) {
    if (this.pointerX === null || !this.many()) return;
    const dx = event.clientX - this.pointerX;
    this.pointerX = null;
    if (Math.abs(dx) >= SWIPE_PX) this.go(this.index() + (dx < 0 ? 1 : -1));
  }
}
