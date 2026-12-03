import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { OpenOrder, QrRequest, Reservation } from '../../core/api/types';
import { bogotaDate, hour12 } from '../reservations/reservations.page';
import { formatCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';
import { SyncStatus } from './sync-status';
import { WaiterData } from './waiter-data';
import { ORDER_POLL_MS, OrdersApi } from './orders.service';
import { QrRequests } from './qr-requests';

/**
 * Mesas del mesero (celular, una mano). Una mesa libre abre la carta para tomar el pedido; una
 * ocupada abre su pedido (total, platos listos para llevar, cuenta pedida).
 */
const PLAN_KEY = 'pos:mesas:plano';
function readPlanPref(): boolean {
  try {
    return localStorage.getItem(PLAN_KEY) === '1';
  } catch {
    return false;
  }
}

@Component({
  selector: 'app-tables-home-page',
  imports: [EmptyState, SyncStatus, RouterLink, Button, QrRequests],
  template: `
    <div class="flex flex-col gap-4 pb-24 sm:pb-0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h1 class="text-2xl font-bold">Mesas</h1>
        <app-sync-status />
      </div>

      @if (qr().length) {
        <app-qr-requests [requests]="qr()" (changed)="loadOrders()" />
      }

      @if (reservations().length) {
        <a
          routerLink="/reservas"
          class="flex min-h-14 items-center justify-between gap-3 rounded-2xl border-2 border-hue-blue bg-hue-blue-soft px-4 py-3 font-semibold"
        >
          <span
            ><span aria-hidden="true">◴ </span>{{ reservations().length }}
            {{ reservations().length === 1 ? 'reserva hoy' : 'reservas hoy' }} · la próxima a las
            {{ h12(reservations()[0]!.time) }}</span
          >
          <span aria-hidden="true">›</span>
        </a>
      }

      @if (!waiter.data()) {
        @if (waiter.state() === 'loading') {
          <p class="text-muted" role="status">Cargando mesas…</p>
        } @else {
          <app-empty-state
            icon="!"
            title="No se pudieron cargar las mesas"
            text="Revisa la conexión y vuelve a intentar."
          >
            <button appButton variant="secondary" type="button" (click)="waiter.refresh()">
              Reintentar
            </button>
          </app-empty-state>
        }
      } @else if (zones().length === 0) {
        <app-empty-state
          icon="🪑"
          title="El salón aún no tiene mesas"
          text="El administrador las crea en Administración → Salón."
        />
      } @else {
        @if (zones().length > 1) {
          <div class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Zona">
            <button
              type="button"
              class="min-h-14 shrink-0 rounded-full border-2 px-4 font-semibold"
              [class]="chip(zone() === null)"
              [attr.aria-pressed]="zone() === null"
              (click)="zone.set(null)"
            >
              Todas
            </button>
            @for (z of zones(); track z.id) {
              <button
                type="button"
                class="min-h-14 shrink-0 rounded-full border-2 px-4 font-semibold"
                [class]="chip(zone() === z.id)"
                [attr.aria-pressed]="zone() === z.id"
                (click)="zone.set(z.id)"
              >
                {{ z.name }}
              </button>
            }
          </div>
        }

        @for (z of visibleZones(); track z.id) {
          <section [attr.aria-labelledby]="'zona-' + z.id">
            <div class="mb-2 flex items-center justify-between gap-2">
              <h2 [id]="'zona-' + z.id" class="text-lg font-bold">{{ z.name }}</h2>
              @if (placed(z)) {
                <button
                  type="button"
                  class="min-h-13 rounded-xl border border-line px-3 text-sm font-semibold"
                  [attr.aria-pressed]="planView()"
                  (click)="togglePlan()"
                >
                  {{ planView() ? 'Ver cuadrícula' : 'Ver plano' }}
                </button>
              }
            </div>
            <ul
              [class]="
                isPlan(z)
                  ? 'relative w-full overflow-hidden rounded-2xl border border-line bg-background'
                  : 'grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6'
              "
              [style.aspect-ratio]="isPlan(z) ? '16 / 10' : null"
            >
              @for (t of z.tables; track t.id) {
                <li
                  [class.absolute]="isPlan(z)"
                  [class.w-24]="isPlan(z)"
                  [style.left.%]="isPlan(z) ? t.posX : null"
                  [style.top.%]="isPlan(z) ? t.posY : null"
                >
                  @if (byTable().get(t.id); as o) {
                    <a
                      class="relative flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-hue-orange bg-hue-orange-soft p-2 text-center shadow-sm"
                      [routerLink]="['/mesas/pedido', o.id]"
                      [attr.aria-label]="tableAria(t.label, o)"
                    >
                      <span class="text-2xl leading-tight font-bold">{{ short(t.label) }}</span>
                      <span class="text-sm font-semibold tabular-nums">{{
                        money(o.totalCop)
                      }}</span>
                      @if (o.readyCount > 0) {
                        <span class="text-sm font-bold"
                          ><span aria-hidden="true">● </span>{{ o.readyCount }} listo{{
                            o.readyCount === 1 ? '' : 's'
                          }}</span
                        >
                      } @else if (o.billRequestedAt) {
                        <span class="text-sm"><span aria-hidden="true">🧾 </span>Cuenta</span>
                      }
                    </a>
                  } @else if (reservedBy().get(t.id); as r) {
                    <a
                      class="flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-hue-blue bg-hue-blue-soft p-2 text-center shadow-sm"
                      [routerLink]="['/mesas/carta']"
                      [queryParams]="{ mesa: t.id }"
                      [attr.aria-label]="
                        t.label + ', reservada a las ' + h12(r.time) + ' para ' + r.customerName
                      "
                    >
                      <span class="text-2xl leading-tight font-bold">{{ short(t.label) }}</span>
                      <span class="text-sm font-semibold"
                        ><span aria-hidden="true">◴ </span>Reservada {{ h12(r.time) }}</span
                      >
                    </a>
                  } @else {
                    <a
                      class="flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-line bg-surface p-2 text-center shadow-sm transition-colors hover:border-hue-mint"
                      [routerLink]="['/mesas/carta']"
                      [queryParams]="{ mesa: t.id }"
                      [attr.aria-label]="t.label + ', libre, ' + t.seats + ' puestos'"
                    >
                      <span class="text-2xl leading-tight font-bold">{{ short(t.label) }}</span>
                      <span class="text-sm text-muted"
                        ><span aria-hidden="true">○ </span>Libre · {{ t.seats }}</span
                      >
                    </a>
                  }
                </li>
              }
            </ul>
          </section>
        }
      }

      @if (takeaway().length) {
        <section aria-labelledby="para-llevar">
          <h2 id="para-llevar" class="mb-2 text-lg font-bold">Para llevar</h2>
          <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            @for (o of takeaway(); track o.id) {
              <li>
                <a
                  class="flex min-h-20 flex-col justify-center gap-1 rounded-2xl border-2 border-hue-lavender bg-hue-lavender-soft p-3 shadow-sm"
                  [routerLink]="['/mesas/pedido', o.id]"
                >
                  <span class="font-bold">#{{ o.number }} {{ o.customerName ?? '' }}</span>
                  <span class="text-sm tabular-nums"
                    >{{ money(o.totalCop)
                    }}{{ o.readyCount ? ' · ' + o.readyCount + ' listo' : '' }}</span
                  >
                </a>
              </li>
            }
          </ul>
        </section>
      }

      <div
        class="fixed inset-x-0 bottom-[var(--pos-bottom-nav,0px)] border-t border-line bg-surface p-3 sm:static sm:border-0 sm:bg-transparent sm:p-0"
      >
        <div class="flex gap-3">
          <a appButton size="lg" variant="secondary" class="grow" routerLink="/mesas/carta"
            >Ver la carta</a
          >
          <a
            appButton
            size="lg"
            class="grow"
            routerLink="/mesas/carta"
            [queryParams]="{ llevar: 1 }"
            >Para llevar</a
          >
        </div>
      </div>
    </div>
  `,
})
export class TablesHomePage {
  protected readonly waiter = inject(WaiterData);
  private readonly orders = inject(OrdersApi);
  protected readonly money = formatCop;
  protected readonly open = signal<OpenOrder[]>([]);
  /** Pedidos de los clientes desde la carta, por aprobar. */
  protected readonly qr = signal<QrRequest[]>([]);
  /** Mesa → su pedido abierto (una mesa unida aparece en todas sus mesas). */
  protected readonly byTable = computed(() => {
    const m = new Map<string, OpenOrder>();
    for (const o of this.open()) for (const t of o.tables) m.set(t.id, o);
    return m;
  });
  /** Reservas de hoy que siguen en pie (por confirmar o confirmadas), en orden de hora. */
  protected readonly reservations = signal<Reservation[]>([]);
  /** Mesa → su próxima reserva de hoy. */
  protected readonly reservedBy = computed(() => {
    const m = new Map<string, Reservation>();
    for (const r of this.reservations()) if (!m.has(r.tableId)) m.set(r.tableId, r);
    return m;
  });
  protected readonly h12 = hour12;
  private readonly http = inject(HttpClient);
  protected readonly takeaway = computed(() => this.open().filter((o) => o.type === 'LLEVAR'));
  protected readonly zone = signal<string | null>(null);
  /** Ver las mesas como en el salón (si el administrador armó el plano). Se recuerda en el equipo. */
  protected readonly planView = signal(readPlanPref());
  protected placed(z: { tables: { posX?: number | null }[] }) {
    return z.tables.length > 0 && z.tables.every((t) => t.posX != null);
  }
  protected isPlan(z: { tables: { posX?: number | null }[] }) {
    return this.planView() && this.placed(z);
  }
  protected togglePlan() {
    const v = !this.planView();
    this.planView.set(v);
    try {
      localStorage.setItem(PLAN_KEY, v ? '1' : '0');
    } catch {
      // Sin almacenamiento: vale solo mientras la pantalla esté abierta.
    }
  }
  protected readonly zones = computed(() =>
    (this.waiter.data()?.zones ?? []).filter((z) => z.tables.length > 0),
  );
  protected readonly visibleZones = computed(() => {
    const id = this.zone();
    return id ? this.zones().filter((z) => z.id === id) : this.zones();
  });

  constructor() {
    void this.waiter.refresh();
    void this.loadOrders();
    const timer = setInterval(() => void this.loadOrders(), ORDER_POLL_MS);
    const live = inject(RealtimeService)
      .on('pedidos', 'qr', 'reservas')
      .subscribe(() => void this.loadOrders());
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      live.unsubscribe();
    });
  }

  /** Sin red se queda con lo último que vio (el estado de conexión ya se muestra arriba). */
  async loadOrders() {
    const [open, qr, res] = await Promise.allSettled([
      this.orders.open(),
      this.orders.qrRequests(),
      firstValueFrom(
        this.http.get<{ reservations: Reservation[] }>('/api/reservations', {
          params: { fecha: bogotaDate(Date.now()) },
        }),
      ),
    ]);
    // Sin red se queda con lo último que vio; se reintenta en el siguiente ciclo.
    if (open.status === 'fulfilled') this.open.set(open.value.orders);
    if (qr.status === 'fulfilled') this.qr.set(qr.value.requests);
    if (res.status === 'fulfilled')
      this.reservations.set(
        res.value.reservations
          .filter((r) => r.status === 'PENDIENTE' || r.status === 'CONFIRMADA')
          .sort((a, b) => a.time.localeCompare(b.time)),
      );
  }

  protected tableAria(label: string, o: OpenOrder) {
    const ready = o.readyCount ? `, ${o.readyCount} para llevar a la mesa` : '';
    return `${label}, ocupada, ${formatCop(o.totalCop)}${ready}`;
  }

  /** "Mesa 12" → "12" (el número grande se lee de lejos); otros nombres quedan igual. */
  protected short(label: string) {
    return label.replace(/^mesa\s+/i, '');
  }

  protected chip(on: boolean) {
    return on ? 'border-primary bg-primary-soft' : 'border-line bg-surface';
  }
}
