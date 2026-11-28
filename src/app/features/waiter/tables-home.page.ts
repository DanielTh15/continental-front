import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';
import { SyncStatus } from './sync-status';
import { WaiterData } from './waiter-data';

/**
 * Mesas del mesero (celular, una mano). En la Fase 2 solo se ven (todas libres): el estado sale de
 * los pedidos abiertos desde la Fase 3.
 */
@Component({
  selector: 'app-tables-home-page',
  imports: [EmptyState, SyncStatus, RouterLink, Button],
  template: `
    <div class="flex flex-col gap-4 pb-24 sm:pb-0">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h1 class="text-2xl font-bold">Mesas</h1>
        <app-sync-status />
      </div>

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
              class="min-h-12 shrink-0 rounded-full border-2 px-4 font-semibold"
              [class]="chip(zone() === null)"
              [attr.aria-pressed]="zone() === null"
              (click)="zone.set(null)"
            >
              Todas
            </button>
            @for (z of zones(); track z.id) {
              <button
                type="button"
                class="min-h-12 shrink-0 rounded-full border-2 px-4 font-semibold"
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
            <h2 [id]="'zona-' + z.id" class="mb-2 text-lg font-bold">{{ z.name }}</h2>
            <ul class="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              @for (t of z.tables; track t.id) {
                <li>
                  <a
                    class="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-line bg-surface p-2 text-center hover:border-primary"
                    [routerLink]="['/mesas/carta']"
                    [queryParams]="{ mesa: t.id }"
                    [attr.aria-label]="t.label + ', libre, ' + t.seats + ' puestos'"
                  >
                    <span class="text-xl leading-tight font-bold">{{ short(t.label) }}</span>
                    <span class="text-sm text-muted"
                      ><span aria-hidden="true">○ </span>Libre · {{ t.seats }}</span
                    >
                  </a>
                </li>
              }
            </ul>
          </section>
        }
      }

      <div
        class="fixed inset-x-0 bottom-0 border-t border-line bg-surface p-3 sm:static sm:border-0 sm:bg-transparent sm:p-0"
      >
        <a appButton size="lg" [block]="true" routerLink="/mesas/carta">Ver la carta</a>
      </div>
    </div>
  `,
})
export class TablesHomePage {
  protected readonly waiter = inject(WaiterData);
  protected readonly zone = signal<string | null>(null);
  protected readonly zones = computed(() =>
    (this.waiter.data()?.zones ?? []).filter((z) => z.tables.length > 0),
  );
  protected readonly visibleZones = computed(() => {
    const id = this.zone();
    return id ? this.zones().filter((z) => z.id === id) : this.zones();
  });

  constructor() {
    void this.waiter.refresh();
  }

  /** "Mesa 12" → "12" (el número grande se lee de lejos); otros nombres quedan igual. */
  protected short(label: string) {
    return label.replace(/^mesa\s+/i, '');
  }

  protected chip(on: boolean) {
    return on ? 'border-primary bg-primary-soft' : 'border-line bg-surface';
  }
}
