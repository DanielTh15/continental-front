import { httpResource } from '@angular/common/http';
import { Component, computed } from '@angular/core';
import { API_BASE, type HealthResponse, type ReadyResponse } from '../../core/api/system.api';
import { StatusBadge, type StatusTone } from '../../ui/status-badge';

interface Check {
  name: string;
  tone: StatusTone;
  label: string;
  help: string | null;
}

/**
 * Fase 0: confirma que la web, la API y la base de datos se hablan.
 * (En la Fase 1 esta ruta pasa a ser el login.)
 */
@Component({
  selector: 'app-status-page',
  imports: [StatusBadge],
  template: `
    <main class="mx-auto flex max-w-xl flex-col gap-6 px-4 py-10">
      <header class="flex flex-col gap-1">
        <p class="text-sm font-semibold tracking-wide text-primary uppercase">
          POS Restaurante · Fase 0
        </p>
        <h1 class="text-3xl font-bold">Estado del sistema</h1>
        <p class="text-muted">
          Comprueba que la aplicación, la API y la base de datos se comunican.
        </p>
      </header>

      <section
        class="flex flex-col divide-y divide-line rounded-3xl border border-line bg-surface shadow-md"
        aria-live="polite"
        aria-label="Comprobaciones"
      >
        @for (check of checks(); track check.name) {
          <div class="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 class="text-lg font-semibold">{{ check.name }}</h2>
              @if (check.help) {
                <p class="text-sm text-muted">{{ check.help }}</p>
              }
            </div>
            <app-status-badge [tone]="check.tone" [label]="check.label" />
          </div>
        }
      </section>

      <button
        type="button"
        class="min-h-12 rounded-xl bg-primary px-5 text-lg font-semibold text-on-primary disabled:opacity-60"
        [disabled]="checking()"
        (click)="recheck()"
      >
        {{ checking() ? 'Comprobando…' : 'Comprobar de nuevo' }}
      </button>
    </main>
  `,
})
export class StatusPage {
  private readonly health = httpResource<HealthResponse>(() => `${API_BASE}/health`);
  private readonly ready = httpResource<ReadyResponse>(() => `${API_BASE}/ready`);

  protected readonly checking = computed(() => this.health.isLoading() || this.ready.isLoading());

  protected readonly checks = computed<Check[]>(() => {
    const apiTone = toneOf(
      this.health.isLoading(),
      this.health.hasValue() && this.health.value().status === 'ok',
    );
    const dbTone = toneOf(
      this.ready.isLoading(),
      this.ready.hasValue() && this.ready.value().status === 'ok',
    );
    return [
      { name: 'Aplicación', tone: 'ok', label: 'Cargada', help: null },
      {
        name: 'API',
        tone: apiTone,
        label: labelOf(apiTone, 'En línea', 'Sin conexión'),
        help: apiTone === 'error' ? 'Inicia la API con npm run start:dev en pos-api.' : null,
      },
      {
        name: 'Base de datos',
        tone: apiTone === 'error' ? 'error' : dbTone,
        label: labelOf(apiTone === 'error' ? 'error' : dbTone, 'Lista', 'No responde'),
        help:
          apiTone !== 'error' && dbTone === 'error'
            ? 'La API está en línea pero no llega a PostgreSQL. Revisa que el servicio esté corriendo y el .env.'
            : null,
      },
    ];
  });

  protected recheck() {
    this.health.reload();
    this.ready.reload();
  }
}

function toneOf(loading: boolean, ok: boolean): StatusTone {
  if (loading) return 'pending';
  return ok ? 'ok' : 'error';
}

function labelOf(tone: StatusTone, ok: string, error: string): string {
  return tone === 'pending' ? 'Comprobando…' : tone === 'ok' ? ok : error;
}
