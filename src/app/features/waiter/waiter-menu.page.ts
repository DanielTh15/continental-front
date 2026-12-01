import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { ApiErrorBody, WaiterBootstrap, WaiterProduct } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { matchesProduct } from '../../core/format/search';
import { Button } from '../../ui/button';
import { DIALOG_CONFIG } from '../../ui/dialog-frame';
import { EmptyState } from '../../ui/empty-state';
import { INPUT_CLASS } from '../../ui/field';
import { ToastService } from '../../ui/toast';
import { OutboxService } from '../../core/offline/outbox.service';
import { type DraftLine, newKey, OrderDraft, OrdersApi } from './orders.service';
import { ProductDialog, type ProductDialogData } from './product.dialog';
import { ReviewDialog, type ReviewDialogData } from './review.dialog';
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
 * Con ?mesa, ?pedido o ?llevar arma un pedido: tocar un plato lo agrega y la barra de abajo lo envía.
 */
@Component({
  selector: 'app-waiter-menu-page',
  imports: [EmptyState, SyncStatus, RouterLink, Button],
  template: `
    <div class="flex flex-col gap-4" [class.pb-28]="draft.count() > 0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <a [routerLink]="backLink()" class="flex min-h-13 items-center gap-2 font-semibold">
          <span aria-hidden="true">←</span> {{ backLabel() }}
        </a>
        <app-sync-status />
      </div>
      <h1 class="text-2xl font-bold">{{ heading() }}</h1>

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
        @if (!ordering()) {
          <p class="rounded-xl border border-line bg-surface-muted px-4 py-3 text-sm" role="note">
            <span aria-hidden="true">ℹ </span>Para tomar un pedido, entra desde una mesa o desde
            «Para llevar».
          </p>
        }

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
                class="flex min-h-14 shrink-0 items-center gap-2 rounded-full border-2 px-4 font-semibold"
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
              class="relative flex min-h-28 flex-col justify-between gap-2 rounded-2xl border-2 bg-surface p-3"
              [class.border-line]="!p.isSoldOut"
              [class.border-danger]="p.isSoldOut"
            >
              @if (ordering() && !p.isSoldOut) {
                <button
                  type="button"
                  class="absolute inset-0 rounded-2xl"
                  [attr.aria-label]="'Agregar ' + p.name"
                  (click)="pick(p)"
                ></button>
              }
              @if (inDraft()[p.id]; as n) {
                <span
                  class="absolute top-2 right-2 rounded-full bg-primary px-2 text-sm font-bold text-on-primary"
                  >{{ n }}<span class="sr-only"> en el pedido</span></span
                >
              }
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

      @if (draft.count() > 0) {
        <div
          class="fixed inset-x-0 bottom-[var(--pos-bottom-nav,0px)] z-10 border-t border-line bg-surface p-3"
          style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom))"
        >
          <div class="mx-auto flex max-w-5xl items-center gap-3">
            <p class="shrink-0 font-bold tabular-nums" aria-live="polite">
              {{ draft.count() }} {{ draft.count() === 1 ? 'plato' : 'platos' }} ·
              {{ money(draft.total()) }}
            </p>
            <button appButton size="lg" class="grow" type="button" (click)="review()">
              Revisar y enviar
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class WaiterMenuPage {
  protected readonly waiter = inject(WaiterData);
  private readonly api = inject(OrdersApi);
  protected readonly draft = inject(OrderDraft);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly outbox = inject(OutboxService);
  /** ?mesa=<id> (mesa libre), ?pedido=<id> (agregar platos) o ?llevar=1. */
  readonly mesa = input<string | undefined>();
  readonly pedido = input<string | undefined>();
  readonly llevar = input<string | undefined>();
  /** ?domicilio=1: los datos del cliente ya están en el borrador (los pone la pantalla de Domicilios). */
  readonly domicilio = input<string | undefined>();
  private readonly deliveryTarget = computed(() => {
    const t = this.draft.target();
    return this.domicilio() && t?.kind === 'domicilio' ? t : null;
  });
  /** Etiqueta del pedido al que se agregan platos (?etiqueta=). */
  readonly etiqueta = input<string | undefined>();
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

  protected readonly ordering = computed(
    () => !!(this.mesa() || this.pedido() || this.llevar() || this.deliveryTarget()),
  );
  protected readonly heading = computed(() => {
    if (this.pedido()) return `Agregar platos · ${this.etiqueta() ?? 'pedido'}`;
    const d = this.deliveryTarget();
    if (d) return `Domicilio · ${d.customerName || d.delivery.phone}`;
    if (this.llevar()) return 'Pedido para llevar';
    return this.tableLabel() ? `Pedido · ${this.tableLabel()}` : 'Carta';
  });
  protected readonly backLink = computed(() =>
    this.pedido()
      ? ['/mesas/pedido', this.pedido()]
      : this.domicilio()
        ? ['/domicilios']
        : ['/mesas'],
  );
  protected readonly backLabel = computed(() =>
    this.pedido() ? 'Pedido' : this.domicilio() ? 'Domicilios' : 'Mesas',
  );
  /** Cuántos de cada producto van en el borrador (la insignia de la tarjeta). */
  protected readonly inDraft = computed(() => {
    const out: Record<string, number> = {};
    for (const l of this.draft.lines()) out[l.product.id] = (out[l.product.id] ?? 0) + l.qty;
    return out;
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
    // El destino sale de la URL; al cambiar de mesa lo armado para la anterior se descarta.
    effect(() => {
      const pedido = this.pedido();
      const mesa = this.mesa();
      if (pedido)
        this.draft.start({ kind: 'pedido', orderId: pedido, label: this.etiqueta() ?? '' });
      else if (mesa) this.draft.start({ kind: 'mesa', tableId: mesa, label: '' });
      else if (this.llevar()) this.draft.start({ kind: 'llevar' });
    });
  }

  protected pick(product: WaiterProduct) {
    const all = this.menu()?.modifierGroups ?? [];
    const groups = product.modifierGroupIds.flatMap((id) => all.find((g) => g.id === id) ?? []);
    // Un plato sin tamaños ni adiciones se agrega de una vez.
    if (product.variants.length === 1 && groups.length === 0) {
      this.draft.add({ product, variant: product.variants[0]!, modifiers: [], qty: 1, notes: '' });
      return;
    }
    this.dialog
      .open<Omit<DraftLine, 'key'>, ProductDialogData>(ProductDialog, {
        ...DIALOG_CONFIG,
        data: { product, groups },
      })
      .closed.subscribe((line) => line && this.draft.add(line));
  }

  protected review() {
    this.dialog
      .open<boolean, ReviewDialogData>(ReviewDialog, {
        ...DIALOG_CONFIG,
        data: { title: this.heading(), send: () => this.send() },
      })
      .closed.subscribe((sent) => {
        if (!sent) return;
        if (this.queued) {
          this.toast.show('Sin conexión: el pedido quedó guardado y se enviará solo.', 'info');
          void this.router.navigate(['/mesas']);
          return;
        }
        const id = this.sentId;
        this.toast.show('Pedido enviado a cocina');
        if (this.domicilio()) void this.router.navigate(['/domicilios']);
        else if (id) void this.router.navigate(['/mesas/pedido', id]);
      });
  }

  private sentId: string | null = null;
  private queued = false;

  /** Envía con la misma clave en cada reintento: si la API ya lo guardó, no se duplica. */
  private async send() {
    const target = this.draft.target();
    if (!target) throw new Error('Sin destino');
    const key = this.draft.sendKey() ?? newKey();
    this.draft.sendKey.set(key);
    const lines = this.draft.toInput();
    const req =
      target.kind === 'pedido'
        ? { url: `/api/orders/${target.orderId}/lines`, body: { lines } }
        : {
            url: '/api/orders',
            body:
              target.kind === 'domicilio'
                ? {
                    type: 'DOMICILIO',
                    ...(target.customerName ? { customerName: target.customerName } : {}),
                    delivery: target.delivery,
                    lines,
                  }
                : {
                    type: target.kind === 'mesa' ? 'MESA' : 'LLEVAR',
                    ...(target.kind === 'mesa' ? { tableId: target.tableId } : {}),
                    ...(target.kind === 'llevar' && this.draft.customerName().trim()
                      ? { customerName: this.draft.customerName().trim() }
                      : {}),
                    lines,
                  },
          };
    this.queued = false;
    try {
      const order = await this.api.post(req.url, key, req.body);
      this.sentId = order.id;
      this.draft.clear();
    } catch (e) {
      // Sin red: queda en la cola del equipo con la misma clave y se envía solo al volver.
      if (e instanceof HttpErrorResponse && e.status === 0) {
        await this.outbox.enqueue({
          ...req,
          key,
          label: `${this.heading()} · ${this.draft.count()} plato${this.draft.count() === 1 ? '' : 's'}`,
        });
        this.queued = true;
        this.sentId = null;
        this.draft.clear();
        return;
      }
      const body = e instanceof HttpErrorResponse ? (e.error as ApiErrorBody | null) : null;
      // Otro mesero abrió la mesa mientras tanto: lo armado pasa a ese pedido y se reintenta.
      if (body?.code === 'MESA_OCUPADA') {
        const details = body.details as { orderId?: string; number?: number } | undefined;
        if (details?.orderId) {
          this.draft.target.set({
            kind: 'pedido',
            orderId: details.orderId,
            label: `#${details.number ?? ''}`,
          });
          this.draft.sendKey.set(null);
          throw new Error(
            `La mesa ya tiene el pedido #${details.number ?? ''}. Toca «Reintentar envío» para agregar estos platos a ese pedido.`,
          );
        }
      }
      throw e;
    }
  }
}
