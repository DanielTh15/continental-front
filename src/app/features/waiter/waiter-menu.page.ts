import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { WaiterBootstrap, WaiterProduct } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { matchesProduct } from '../../core/format/search';
import { EmptyState } from '../../ui/empty-state';
import { INPUT_CLASS } from '../../ui/field';
import { SyncStatus } from './sync-status';
import { WaiterData } from './waiter-data';

const FREQUENT = 'frecuentes';

/** Lo que se ve de un producto en la tarjeta: precio único, o "desde" con sus variantes. */
export function priceLabel(p: WaiterProduct): string {
  if (p.variants.length === 1) return formatCop(p.variants[0]!.priceCop);
  return `desde ${formatCop(Math.min(...p.variants.map((v) => v.priceCop)))}`;
}

/**
 * Carta del mesero: búsqueda tolerante (sin tildes, prefijos) sobre la carta en memoria, sin red.
 * Tomar pedidos llega en la Fase 3; aquí se consulta qué hay, a qué precio y qué está agotado.
 */
@Component({
  selector: 'app-waiter-menu-page',
  imports: [EmptyState, SyncStatus, RouterLink],
  template: `
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <a routerLink="/mesas" class="flex min-h-11 items-center gap-2 font-semibold">
          <span aria-hidden="true">←</span> Mesas
        </a>
        <app-sync-status />
      </div>
      <h1 class="text-2xl font-bold">{{ tableLabel() ? 'Carta · ' + tableLabel() : 'Carta' }}</h1>

      @if (!waiter.data()) {
        @if (waiter.state() === 'loading') {
          <p class="text-muted" role="status">Cargando carta…</p>
        } @else {
          <app-empty-state
            icon="!"
            title="No se pudo cargar la carta"
            text="Revisa la conexión y vuelve a intentar."
          />
        }
      } @else {
        <p class="rounded-xl border border-line bg-surface-muted px-4 py-3 text-sm" role="note">
          <span aria-hidden="true">ℹ </span>Por ahora la carta es de consulta: tomar pedidos llega
          en la siguiente fase.
        </p>

        <div>
          <label for="carta-mesero-buscar" class="sr-only">Buscar en la carta</label>
          <input
            id="carta-mesero-buscar"
            type="search"
            [class]="inputClass"
            placeholder="Buscar: perr, coca, hamb esp…"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </div>

        @if (!query().trim()) {
          <div
            class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
            role="group"
            aria-label="Categoría"
          >
            @for (c of tabs(); track c.id) {
              <button
                type="button"
                class="flex min-h-12 shrink-0 items-center gap-2 rounded-full border-2 px-4 font-semibold"
                [class]="
                  c.id === category() ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
                "
                [attr.aria-pressed]="c.id === category()"
                (click)="category.set(c.id)"
              >
                @if (c.color) {
                  <span
                    aria-hidden="true"
                    class="size-3 rounded-full"
                    [style.background-color]="c.color"
                  ></span>
                }
                {{ c.name }}
              </button>
            }
          </div>
        } @else {
          <p class="font-semibold" aria-live="polite">
            {{ shown().length }}
            {{ shown().length === 1 ? 'producto encontrado' : 'productos encontrados' }}
          </p>
        }

        <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          @for (p of shown(); track p.id) {
            <li
              class="flex min-h-28 flex-col justify-between gap-2 rounded-2xl border-2 bg-surface p-3"
              [class.border-line]="!p.isSoldOut"
              [class.border-danger]="p.isSoldOut"
            >
              <div>
                <p class="leading-tight font-bold">{{ p.name }}</p>
                @if (p.description) {
                  <p class="mt-1 line-clamp-2 text-sm text-muted">{{ p.description }}</p>
                }
              </div>
              <div>
                @if (p.variants.length > 1) {
                  <p class="text-sm text-muted tabular-nums">
                    @for (v of p.variants; track v.id; let last = $last) {
                      {{ v.name }} {{ money(v.priceCop) }}{{ last ? '' : ' · ' }}
                    }
                  </p>
                } @else {
                  <p class="text-lg font-bold tabular-nums">{{ price(p) }}</p>
                }
                @if (p.isSoldOut) {
                  <p class="mt-1 text-sm font-semibold">
                    <span aria-hidden="true" class="text-danger">! </span>Agotado
                  </p>
                }
              </div>
            </li>
          } @empty {
            <li class="col-span-full">
              <app-empty-state
                icon="🔍"
                title="Nada coincide"
                text="Prueba con otra palabra o con el comienzo del nombre."
              />
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class WaiterMenuPage {
  protected readonly waiter = inject(WaiterData);
  /** ?mesa=<id> (desde la pantalla de mesas). */
  readonly mesa = input<string | undefined>();
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly price = priceLabel;
  protected readonly query = signal('');

  private readonly menu = computed(() => this.waiter.data()?.menu ?? null);
  protected readonly tableLabel = computed(() => {
    const id = this.mesa();
    const zones: WaiterBootstrap['zones'] = this.waiter.data()?.zones ?? [];
    return id ? (zones.flatMap((z) => z.tables).find((t) => t.id === id)?.label ?? null) : null;
  });

  private readonly frequent = computed(() => {
    const ids = this.waiter.data()?.frequentProductIds ?? [];
    const all = this.menu()?.categories.flatMap((c) => c.products) ?? [];
    return ids.flatMap((id) => all.find((p) => p.id === id) ?? []);
  });

  /** "Frecuentes" primero (cuando hay ventas para calcularlos) y luego las categorías con productos. */
  protected readonly tabs = computed(() => [
    ...(this.frequent().length ? [{ id: FREQUENT, name: 'Frecuentes', color: null }] : []),
    ...(this.menu()?.categories ?? [])
      .filter((c) => c.products.length > 0)
      .map((c) => ({ id: c.id, name: c.name, color: c.color as string | null })),
  ]);

  protected readonly category = linkedSignal<{ id: string }[], string | null>({
    source: this.tabs,
    computation: (tabs, prev) =>
      prev && tabs.some((t) => t.id === prev.value) ? prev.value : (tabs[0]?.id ?? null),
  });

  protected readonly shown = computed<WaiterProduct[]>(() => {
    const menu = this.menu();
    if (!menu) return [];
    const q = this.query().trim();
    if (q)
      return menu.categories.flatMap((c) => c.products.filter((p) => matchesProduct(p, c.name, q)));
    if (this.category() === FREQUENT) return this.frequent();
    return menu.categories.find((c) => c.id === this.category())?.products ?? [];
  });

  constructor() {
    if (!this.waiter.data() || this.waiter.state() !== 'fresh') void this.waiter.refresh();
  }
}
