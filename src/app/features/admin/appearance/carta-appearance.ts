import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  CARTA_COLOR_IDS,
  CARTA_COLORES,
  CARTA_DEFAULT,
  CARTA_FONDO_IDS,
  type CartaColor,
  type CartaFondo,
  cartaPalette,
  cartaVars,
  customColorProblem,
  darkVersion,
  fixCustomColor,
  HEX_RE,
  isCartaColorId,
} from '../../../../shared/theme/carta-presets';
import { toApiError } from '../../../core/api/api-error';
import type { CartaThemeView, MenuAdmin, MenuProduct } from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { sentenceCase } from '../../../../shared/text/sentence-case';
import { Button } from '../../../ui/button';
import { ToastService } from '../../../ui/toast';

const FONDO_LABELS: Record<CartaFondo, { name: string; text: string }> = {
  carbon: {
    name: 'Carbón',
    text: 'Negro ciruela con tarjetas redondeadas: el estilo de la marca.',
  },
  arena: {
    name: 'Arena',
    text: 'Arena cálida con tarjetas crema: suave a la vista, de día y de noche.',
  },
  negra: { name: 'Negra', text: 'Negro con detalles dorados, como el logo de Continental.' },
  clara: { name: 'Clara', text: 'Blanco con tarjetas crema.' },
  gris: { name: 'Gris', text: 'Tarjetas blancas sobre un gris suave.' },
  vainilla: { name: 'Vainilla', text: 'Un amarillo muy suave, cálido.' },
  oscura: { name: 'Oscura', text: 'Fondo oscuro. Luce de noche.' },
};
const COLOR_LABELS: Record<CartaColor, string> = {
  coral: 'Coral',
  dorado: 'Dorado',
  tomate: 'Rojo tomate',
  naranja: 'Naranja',
  verde: 'Verde',
  azul: 'Azul',
};

/**
 * Dirección de la carta pública. En desarrollo la carta corre en su propio servidor (puerto 4201,
 * junto al 4200 del POS); en producción vive en el mismo dominio.
 */
export function publicCartaUrl(
  code: string,
  loc: Pick<Location, 'protocol' | 'hostname' | 'port'>,
) {
  const path = `/c/${encodeURIComponent(code)}`;
  return loc.port === '4200' ? `${loc.protocol}//${loc.hostname}:4201${path}` : path;
}

/**
 * Administración → Apariencia → Carta del cliente: fondo y color de botones y precios de la carta
 * pública, con vista previa en vivo. Es aparte del tema del personal.
 */
@Component({
  selector: 'app-carta-appearance',
  imports: [Button],
  template: `
    @if (resource.isLoading() && !saved()) {
      <p class="text-muted" role="status">Cargando la apariencia de la carta…</p>
    } @else if (resource.error() && !saved()) {
      <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
        <span aria-hidden="true" class="font-bold">! </span>No se pudo cargar. {{ loadError() }}
      </p>
    } @else {
      <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div class="flex flex-col gap-8">
          <section aria-labelledby="carta-fondo" class="flex flex-col gap-3">
            <h2 id="carta-fondo" class="text-xl font-bold">Fondo</h2>
            <div class="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-labelledby="carta-fondo">
              @for (f of fondos; track f) {
                <label
                  class="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 bg-surface p-3"
                  [class.border-primary]="fondo() === f"
                  [class.border-line]="fondo() !== f"
                >
                  <input
                    type="radio"
                    name="carta-fondo"
                    class="size-5 shrink-0 accent-primary"
                    [value]="f"
                    [checked]="fondo() === f"
                    [disabled]="readOnly()"
                    (change)="fondo.set(f)"
                  />
                  <!-- Muestra: fondo, una tarjeta y el color elegido. -->
                  <span
                    aria-hidden="true"
                    class="flex h-12 w-16 shrink-0 items-end gap-1 rounded-lg border border-line bg-[var(--carta-background)] p-1.5"
                    [style]="swatchVars(f)"
                  >
                    <span class="h-full flex-1 rounded bg-[var(--carta-surface)]"></span>
                    <span class="size-3 rounded-full bg-[var(--carta-primary)]"></span>
                  </span>
                  <span class="min-w-0">
                    <span class="block font-semibold">{{ fondoLabel(f).name }}</span>
                    <span class="block text-sm text-muted">{{ fondoLabel(f).text }}</span>
                  </span>
                </label>
              }
            </div>
          </section>

          <section aria-labelledby="carta-color" class="flex flex-col gap-3">
            <h2 id="carta-color" class="text-xl font-bold">Color de botones y precios</h2>
            <div class="flex flex-wrap gap-3" role="radiogroup" aria-labelledby="carta-color">
              @for (c of colores; track c) {
                <label
                  class="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border-2 bg-surface py-1.5 pr-4 pl-1.5"
                  [class.border-primary]="choice() === c"
                  [class.border-line]="choice() !== c"
                >
                  <input
                    type="radio"
                    name="carta-color"
                    class="sr-only"
                    [value]="c"
                    [checked]="choice() === c"
                    [disabled]="readOnly()"
                    (change)="choice.set(c)"
                  />
                  <span
                    aria-hidden="true"
                    class="size-8 rounded-full border border-line bg-[var(--carta-primary)]"
                    [style]="colorVars(c)"
                  ></span>
                  <span class="font-semibold">{{ colorLabel(c) }}</span>
                </label>
              }
              <label
                class="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border-2 bg-surface py-1.5 pr-4 pl-1.5"
                [class.border-primary]="choice() === 'propio'"
                [class.border-line]="choice() !== 'propio'"
              >
                <input
                  type="radio"
                  name="carta-color"
                  class="sr-only"
                  value="propio"
                  [checked]="choice() === 'propio'"
                  [disabled]="readOnly()"
                  (change)="choice.set('propio')"
                />
                <span
                  aria-hidden="true"
                  class="size-8 rounded-full border border-line bg-[var(--carta-primary)]"
                  [style]="colorVars(custom())"
                ></span>
                <span class="font-semibold">Color propio</span>
              </label>
            </div>

            @if (choice() === 'propio') {
              <div
                class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
              >
                <div class="flex flex-wrap items-end gap-3">
                  <label class="flex flex-col gap-1">
                    <span class="text-sm font-semibold">Elegir</span>
                    <input
                      type="color"
                      class="h-11 w-16 cursor-pointer rounded-lg border border-line bg-background"
                      [value]="custom()"
                      [disabled]="readOnly()"
                      (input)="setCustom($any($event.target).value)"
                    />
                  </label>
                  <label class="flex flex-col gap-1">
                    <span class="text-sm font-semibold">Código</span>
                    <input
                      type="text"
                      class="h-11 w-32 rounded-lg border border-line bg-background px-3 font-mono"
                      maxlength="7"
                      spellcheck="false"
                      aria-describedby="color-propio-estado"
                      [value]="customText()"
                      [disabled]="readOnly()"
                      (input)="setCustomText($any($event.target).value)"
                    />
                  </label>
                </div>
                <div
                  id="color-propio-estado"
                  aria-live="polite"
                  class="flex flex-col gap-2 text-sm"
                >
                  @if (!customValid()) {
                    <p class="text-danger">
                      <span aria-hidden="true" class="font-bold">! </span>Escribe el código como #
                      seguido de 6 letras o números (el que trae el manual de tu marca).
                    </p>
                  } @else if (problem(); as p) {
                    <p class="text-danger">
                      <span aria-hidden="true" class="font-bold">! </span>{{ p }}
                    </p>
                    @if (!readOnly()) {
                      <button
                        appButton
                        variant="secondary"
                        type="button"
                        class="self-start"
                        (click)="fix()"
                      >
                        Corregir automáticamente
                      </button>
                    }
                  } @else {
                    <p>
                      <span aria-hidden="true" class="font-bold text-success">✓ </span>Se lee bien
                      (contraste AA).
                    </p>
                  }
                  @if (customValid()) {
                    <p class="flex items-center gap-2 text-muted">
                      <span
                        aria-hidden="true"
                        class="size-5 rounded-full border border-line"
                        [style.background-color]="darkOf(custom())"
                      ></span>
                      En el fondo oscuro se usa una versión más clara ({{ darkOf(custom()) }}),
                      también con contraste AA.
                    </p>
                  }
                </div>
              </div>
            }
          </section>

          @if (!readOnly()) {
            <div class="flex flex-col gap-3">
              <div class="flex flex-wrap items-center gap-2">
                <button
                  appButton
                  type="button"
                  size="lg"
                  [loading]="saving()"
                  [disabled]="!dirty() || !valid()"
                  (click)="save()"
                >
                  Guardar la apariencia de la carta
                </button>
                @if (dirty()) {
                  <button appButton variant="ghost" type="button" (click)="discard()">
                    Descartar cambios
                  </button>
                }
                <button
                  appButton
                  variant="ghost"
                  type="button"
                  [disabled]="isDefault()"
                  (click)="restoreDefault()"
                >
                  Restaurar por defecto
                </button>
              </div>
              @if (error()) {
                <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
                  <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
                </p>
              }
            </div>
          }
        </div>

        <aside
          aria-labelledby="carta-previa"
          class="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start"
        >
          <div class="flex items-baseline justify-between gap-3">
            <h2 id="carta-previa" class="text-xl font-bold">Vista previa</h2>
            @if (cartaUrl(); as url) {
              <a
                [href]="url"
                target="_blank"
                rel="noopener"
                class="font-semibold text-primary underline-offset-4 hover:underline"
                >Ver la carta<span class="sr-only"> (se abre en otra pestaña)</span>
                <span aria-hidden="true">↗</span></a
              >
            }
          </div>
          <!-- Miniatura de la carta con los colores elegidos (aún sin guardar). -->
          <div
            class="flex flex-col gap-3 rounded-3xl border border-line bg-[var(--carta-background)] p-4 text-[var(--carta-text)]"
            [style]="previewVars()"
            aria-label="Así verán la carta tus clientes"
            role="img"
          >
            <div
              class="overflow-hidden rounded-[18px] border border-[var(--carta-line)] bg-[var(--carta-surface)]"
            >
              @if (sample()?.photo; as ph) {
                <img
                  [src]="ph.small"
                  alt=""
                  width="480"
                  height="360"
                  class="h-28 w-full object-cover"
                />
              } @else {
                <div class="h-28 bg-[var(--carta-placeholder)]"></div>
              }
              <div class="flex flex-col gap-1 p-3">
                <p class="text-[10px] font-extrabold tracking-wide text-[var(--carta-primary)]">
                  EL FAVORITO DE LA CASA
                </p>
                <p class="text-lg leading-tight font-extrabold">{{ sampleName() }}</p>
                <div class="mt-1 flex items-center justify-between">
                  <span class="font-extrabold text-[var(--carta-primary)]">{{
                    samplePrice()
                  }}</span>
                  <span
                    class="rounded-full bg-[var(--carta-primary)] px-3 py-1.5 text-xs font-bold text-[var(--carta-on-primary)]"
                    >Agregar</span
                  >
                </div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div
                class="overflow-hidden rounded-[14px] border border-[var(--carta-line)] bg-[var(--carta-surface)]"
              >
                <div class="h-14 bg-[var(--carta-placeholder)]"></div>
                <div class="flex flex-col gap-1 p-2">
                  <p class="text-xs font-extrabold">Salchipapa</p>
                  <p class="text-[10px] text-[var(--carta-text-muted)]">Papa, salchicha y salsas</p>
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-extrabold text-[var(--carta-primary)]">$9.000</span>
                    <span
                      class="grid size-6 place-items-center rounded-full bg-[var(--carta-ink)] text-sm leading-none font-bold text-[var(--carta-on-ink)]"
                      >+</span
                    >
                  </div>
                </div>
              </div>
              <div
                class="rounded-[14px] bg-[var(--carta-surface)] p-2 text-[10px] text-[var(--carta-notice-text)]"
              >
                <strong>Pronto podrás pedir desde tu mesa.</strong> Por ahora, muéstrale esta
                pantalla al mesero.
              </div>
            </div>
            <div
              class="flex items-center gap-2 rounded-full bg-[var(--carta-ink)] py-1.5 pr-1.5 pl-2 text-[var(--carta-on-ink)]"
            >
              <span
                class="grid size-5 place-items-center rounded-full bg-[var(--carta-primary)] text-[10px] font-extrabold text-[var(--carta-on-primary)]"
                >2</span
              >
              <span class="text-xs font-bold">Ver pedido</span>
              <span
                class="ml-auto rounded-full bg-[var(--carta-on-ink)] px-2.5 py-1 text-xs font-extrabold text-[var(--carta-ink)]"
                >$23.000</span
              >
            </div>
          </div>
          <p class="text-sm text-muted">
            Tus clientes la verán así al abrir la carta. El tema del personal (pestaña «Personal»)
            no cambia.
          </p>
        </aside>
      </div>
    }
  `,
})
export class CartaAppearance {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastService);
  protected readonly readOnly = inject(AuthStore).readOnly;

  protected readonly resource = httpResource<CartaThemeView>(() => '/api/theme/carta');
  /** La carta del administrador, para mostrar un plato real en la vista previa. */
  private readonly menu = httpResource<MenuAdmin>(() => '/api/menu');

  protected readonly fondos = CARTA_FONDO_IDS;
  protected readonly colores = CARTA_COLOR_IDS;
  protected readonly saved = computed(() =>
    this.resource.hasValue() ? this.resource.value() : null,
  );

  protected readonly fondo = linkedSignal<CartaFondo>(
    () => this.saved()?.fondo ?? CARTA_DEFAULT.fondo,
  );
  /** Un color de la lista o "propio" (el código va en `custom`). */
  protected readonly choice = linkedSignal<CartaColor | 'propio'>(() => {
    const c = this.saved()?.color ?? CARTA_DEFAULT.color;
    return isCartaColorId(c) ? c : 'propio';
  });
  protected readonly customText = linkedSignal<string>(() => {
    const c = this.saved()?.color ?? '';
    return HEX_RE.test(c) ? c : CARTA_COLORES.tomate.light;
  });
  protected readonly custom = computed(() =>
    HEX_RE.test(this.customText()) ? this.customText().toLowerCase() : CARTA_COLORES.tomate.light,
  );
  protected readonly customValid = computed(() => HEX_RE.test(this.customText()));

  /** Lo que se guardaría: el id de la lista o el código del color propio. */
  protected readonly color = computed(() =>
    this.choice() === 'propio' ? this.custom() : (this.choice() as CartaColor),
  );
  protected readonly problem = computed(() =>
    this.choice() === 'propio' ? customColorProblem(this.custom(), this.fondo()) : null,
  );
  protected readonly valid = computed(
    () => this.choice() !== 'propio' || (this.customValid() && !this.problem()),
  );
  protected readonly dirty = computed(() => {
    const s = this.saved();
    return !!s && (s.fondo !== this.fondo() || s.color !== this.color());
  });
  protected readonly isDefault = computed(
    () => this.fondo() === CARTA_DEFAULT.fondo && this.color() === CARTA_DEFAULT.color,
  );

  protected readonly previewVars = computed(() =>
    cartaVars(cartaPalette(this.fondo(), this.color())),
  );
  protected readonly cartaUrl = computed(() => {
    const code = this.saved()?.publicCode;
    return code ? publicCartaUrl(code, location) : null;
  });

  /** El plato de la vista previa: el primer destacado, o uno con foto, o el primero. */
  protected readonly sample = computed<MenuProduct | null>(() => {
    const all = this.menu.hasValue()
      ? this.menu.value().categories.flatMap((c) => c.products.filter((p) => p.isActive))
      : [];
    const featured = all
      .filter((p) => p.featuredRank !== null)
      .sort((a, b) => (a.featuredRank ?? 0) - (b.featuredRank ?? 0));
    return featured[0] ?? all.find((p) => p.photo) ?? all[0] ?? null;
  });
  /** Con la misma mayúscula inicial y el mismo formato de precio que la carta. */
  protected readonly sampleName = computed(() =>
    sentenceCase(this.sample()?.name ?? 'Hamburguesa especial'),
  );
  protected readonly samplePrice = computed(() => {
    const prices = this.sample()?.variants.map((v) => v.priceCop) ?? [];
    const cop = prices.length ? Math.min(...prices) : 14000;
    return `$${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(cop)}`;
  });

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadError = () => toApiError(this.resource.error()).message;
  protected readonly darkOf = darkVersion;

  protected fondoLabel(f: CartaFondo) {
    return FONDO_LABELS[f];
  }

  protected colorLabel(c: CartaColor) {
    return COLOR_LABELS[c];
  }

  /** Variables de la muestra de un fondo, con el color elegido. */
  protected swatchVars(f: CartaFondo) {
    return cartaVars(cartaPalette(f, this.valid() ? this.color() : CARTA_DEFAULT.color));
  }

  /** Variables de la muestra de un color, en el fondo elegido (oscuro: su versión clara). */
  protected colorVars(c: string) {
    return cartaVars(cartaPalette(this.fondo(), c));
  }

  protected setCustom(hex: string) {
    this.customText.set(hex.toLowerCase());
    this.choice.set('propio');
  }

  protected setCustomText(text: string) {
    const t = text.trim();
    this.customText.set(t.startsWith('#') ? t.toLowerCase() : `#${t.toLowerCase()}`);
  }

  protected fix() {
    const fixed = fixCustomColor(this.custom(), this.fondo());
    this.customText.set(fixed);
    this.toasts.show(`Color corregido a ${fixed}: se lee bien y conserva su tono.`);
  }

  protected discard() {
    this.resource.reload();
    const s = this.saved();
    if (!s) return;
    this.fondo.set(s.fondo);
    this.choice.set(isCartaColorId(s.color) ? s.color : 'propio');
    if (HEX_RE.test(s.color)) this.customText.set(s.color);
    this.error.set(null);
  }

  protected restoreDefault() {
    this.fondo.set(CARTA_DEFAULT.fondo);
    this.choice.set(CARTA_DEFAULT.color);
    this.error.set(null);
  }

  protected async save() {
    if (!this.valid()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(
        this.http.put<CartaThemeView>('/api/theme/carta', {
          fondo: this.fondo(),
          color: this.color(),
        }),
      );
      this.resource.set(saved);
      this.toasts.show(
        saved.fondo === CARTA_DEFAULT.fondo && saved.color === CARTA_DEFAULT.color
          ? 'La carta volvió a su apariencia por defecto.'
          : 'Apariencia de la carta guardada. Tus clientes la verán al abrir la carta.',
      );
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
