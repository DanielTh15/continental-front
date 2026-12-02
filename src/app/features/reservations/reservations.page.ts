import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import type { Reservation, ReservationStatus } from '../../core/api/types';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';
import { INPUT_CLASS } from '../../ui/field';
import { PageHeader } from '../../ui/page-header';
import { StatusBadge, type StatusTone } from '../../ui/status-badge';
import { ToastService } from '../../ui/toast';

/** Fecha de hoy en Colombia (UTC-5). */
export function bogotaDate(now: number, plusDays = 0): string {
  return new Date(now - 5 * 3_600_000 + plusDays * 86_400_000).toISOString().slice(0, 10);
}

/** «19:30» → «7:30 p. m.». */
export function hour12(time: string): string {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** Hora de Colombia de un instante: «18:45». */
export const bogotaTime = (iso: string) =>
  new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(11, 16);

export const RESERVATION_STATE: Record<ReservationStatus, { label: string; tone: StatusTone }> = {
  PENDIENTE: { label: 'Por confirmar', tone: 'pending' },
  CONFIRMADA: { label: 'Confirmada', tone: 'ok' },
  LLEGO: { label: 'Llegó', tone: 'off' },
  CANCELADA: { label: 'Cancelada', tone: 'off' },
  NO_VINO: { label: 'No vino', tone: 'error' },
  LIBERADA: { label: 'Liberada (no llegó a tiempo)', tone: 'error' },
};

type Action = 'confirm' | 'arrived' | 'cancel' | 'no-show';

/**
 * Reservas (experimental): las del día, en orden de hora. El personal confirma, marca que llegó,
 * cancela o marca que no vino. Si el cliente no llega a tiempo, la reserva sale «Liberada».
 */
@Component({
  selector: 'app-reservations-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge],
  template: `
    <div class="flex flex-col gap-5">
      <app-page-header
        title="Reservas"
        description="Las reservas que hacen los clientes desde la carta. El cliente debe llegar antes de la hora; si no, la mesa se libera."
      />

      <div class="flex flex-wrap items-end gap-2" role="group" aria-label="Día">
        <button
          appButton
          type="button"
          [variant]="date() === today() ? 'primary' : 'secondary'"
          [attr.aria-pressed]="date() === today()"
          (click)="pick(today())"
        >
          Hoy
        </button>
        <button
          appButton
          type="button"
          [variant]="date() === tomorrow() ? 'primary' : 'secondary'"
          [attr.aria-pressed]="date() === tomorrow()"
          (click)="pick(tomorrow())"
        >
          Mañana
        </button>
        <label class="flex flex-col gap-1 font-semibold" for="res-fecha">
          Otro día
          <input
            id="res-fecha"
            type="date"
            [class]="inputClass"
            [value]="date()"
            (change)="pick($any($event.target).value)"
          />
        </label>
      </div>

      @if (list().length === 0) {
        <app-empty-state
          icon="📅"
          title="Sin reservas"
          [text]="loaded() ? 'No hay reservas para este día.' : 'Cargando…'"
        />
      } @else {
        <p class="text-muted">
          {{ live() }} {{ live() === 1 ? 'reserva activa' : 'reservas activas' }} ·
          {{ people() }} personas
        </p>
        <ul class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          @for (r of list(); track r.id) {
            <li class="flex flex-col gap-2 rounded-2xl border-2 border-line bg-surface p-4">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <p class="text-2xl font-bold tabular-nums">{{ h12(r.time) }}</p>
                  <p class="text-lg font-bold">{{ r.customerName }}</p>
                </div>
                <app-status-badge [tone]="state(r).tone" [label]="state(r).label" />
              </div>
              <p>
                {{ r.people }} {{ r.people === 1 ? 'persona' : 'personas' }} ·
                <strong>{{ r.table }}</strong> · N.º {{ r.number }}
              </p>
              <p>
                <a class="font-semibold underline" [href]="'tel:' + r.phone">{{ r.phone }}</a>
              </p>
              @if (r.notes) {
                <p class="text-sm">Nota: {{ r.notes }}</p>
              }
              @if (r.status === 'PENDIENTE' || r.status === 'CONFIRMADA') {
                <p class="text-sm text-muted">
                  Debe llegar antes de las {{ h12(bogota(r.arriveBy)) }}
                </p>
                <div class="mt-1 grid grid-cols-2 gap-2">
                  @if (r.status === 'PENDIENTE') {
                    <button
                      appButton
                      type="button"
                      [loading]="busy() === r.id + 'confirm'"
                      (click)="act(r, 'confirm')"
                    >
                      Confirmar<span class="sr-only"> reserva de {{ r.customerName }}</span>
                    </button>
                  }
                  <button
                    appButton
                    type="button"
                    [variant]="r.status === 'PENDIENTE' ? 'secondary' : 'primary'"
                    [loading]="busy() === r.id + 'arrived'"
                    (click)="act(r, 'arrived')"
                  >
                    Llegó<span class="sr-only"> {{ r.customerName }}</span>
                  </button>
                  <button
                    appButton
                    type="button"
                    variant="secondary"
                    [loading]="busy() === r.id + 'cancel'"
                    (click)="act(r, 'cancel')"
                  >
                    Cancelar<span class="sr-only"> reserva de {{ r.customerName }}</span>
                  </button>
                </div>
              } @else if (r.status === 'LIBERADA') {
                <button
                  appButton
                  type="button"
                  variant="secondary"
                  [loading]="busy() === r.id + 'no-show'"
                  (click)="act(r, 'no-show')"
                >
                  Marcar que no vino<span class="sr-only"> ({{ r.customerName }})</span>
                </button>
              }
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class ReservationsPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly h12 = hour12;
  protected readonly bogota = bogotaTime;
  protected readonly today = signal(bogotaDate(Date.now()));
  protected readonly tomorrow = signal(bogotaDate(Date.now(), 1));
  protected readonly date = signal(this.today());
  protected readonly list = signal<Reservation[]>([]);
  protected readonly loaded = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly live = computed(
    () => this.list().filter((r) => r.status === 'PENDIENTE' || r.status === 'CONFIRMADA').length,
  );
  protected readonly people = computed(() =>
    this.list()
      .filter((r) => r.status === 'PENDIENTE' || r.status === 'CONFIRMADA')
      .reduce((s, r) => s + r.people, 0),
  );
  protected readonly state = (r: Reservation) => RESERVATION_STATE[r.status];

  constructor() {
    void this.load();
    const live = inject(RealtimeService)
      .on('reservas')
      .subscribe(() => void this.load());
    // Cada minuto: las que no llegaron a tiempo pasan a «Liberada».
    const timer = setInterval(() => void this.load(), 60_000);
    inject(DestroyRef).onDestroy(() => {
      live.unsubscribe();
      clearInterval(timer);
    });
  }

  protected pick(date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    this.date.set(date);
    this.loaded.set(false);
    void this.load();
  }

  async load() {
    try {
      const r = await firstValueFrom(
        this.http.get<{ reservations: Reservation[] }>('/api/reservations', {
          params: { fecha: this.date() },
        }),
      );
      this.list.set(r.reservations);
    } catch {
      /* sin red: se queda con lo último */
    } finally {
      this.loaded.set(true);
    }
  }

  protected async act(r: Reservation, action: Action) {
    if (action === 'cancel' && !confirm(`¿Cancelar la reserva de ${r.customerName}?`)) return;
    this.busy.set(r.id + action);
    try {
      await firstValueFrom(this.http.post(`/api/reservations/${r.id}/${action}`, {}));
      this.toast.show(
        {
          confirm: 'Reserva confirmada',
          arrived: `${r.customerName} llegó: lleva al grupo a ${r.table}`,
          cancel: 'Reserva cancelada: la mesa queda libre',
          'no-show': 'Marcada como «no vino»',
        }[action],
      );
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.busy.set(null);
      await this.load();
    }
  }
}
