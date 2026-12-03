import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { DiscountCode } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { EmptyState } from '../../../ui/empty-state';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { StatusBadge, type StatusTone } from '../../../ui/status-badge';
import { ToastService } from '../../../ui/toast';

const STATE: Record<DiscountCode['state'], { label: string; tone: StatusTone }> = {
  ACTIVO: { label: 'Activo', tone: 'ok' },
  AGOTADO: { label: 'Agotado', tone: 'error' },
  APAGADO: { label: 'Apagado', tone: 'off' },
};

/**
 * Administración → Códigos de descuento (experimental). El administrador (o el superadministrador
 * en modo soporte) crea un código con su porcentaje y sus cupos. El cliente lo escribe al pedir
 * desde la carta; cada pedido gasta un cupo y sin cupos el código se desactiva solo. No aplica a
 * productos en promoción (2x1, descuento o combo).
 */
@Component({
  selector: 'app-discount-codes-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Códigos de descuento"
        description="Experimental. El cliente escribe el código al pedir desde la carta (en la mesa o a domicilio). Cada pedido gasta un cupo; sin cupos el código se apaga solo. No aplica a productos en promoción o combo."
      />

      <form
        class="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5"
        (submit)="create($event)"
        novalidate
      >
        <h2 class="text-xl font-bold">Crear un código</h2>
        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <label for="codigo-nombre" class="mb-1 block font-semibold">Código</label>
            <input
              id="codigo-nombre"
              type="text"
              autocomplete="off"
              autocapitalize="characters"
              maxlength="24"
              placeholder="Ej. CHRISTIAN"
              [class]="inputClass + ' uppercase'"
              aria-describedby="codigo-nombre-ayuda"
              [value]="code()"
              (input)="code.set($any($event.target).value)"
            />
            <p id="codigo-nombre-ayuda" class="mt-1 text-sm text-muted">
              Letras y números, sin espacios.
            </p>
          </div>
          <div>
            <label for="codigo-pct" class="mb-1 block font-semibold">Descuento (%)</label>
            <input
              id="codigo-pct"
              type="number"
              min="1"
              max="100"
              inputmode="numeric"
              [class]="inputClass"
              [value]="percent()"
              (input)="percent.set($any($event.target).value)"
            />
          </div>
          <div>
            <label for="codigo-cupos" class="mb-1 block font-semibold">Cupos (personas)</label>
            <input
              id="codigo-cupos"
              type="number"
              min="1"
              inputmode="numeric"
              [class]="inputClass"
              aria-describedby="codigo-cupos-ayuda"
              [value]="uses()"
              (input)="uses.set($any($event.target).value)"
            />
            <p id="codigo-cupos-ayuda" class="mt-1 text-sm text-muted">
              Al usarse todos, el código se desactiva.
            </p>
          </div>
        </div>
        @if (error()) {
          <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
          </p>
        }
        <div>
          <button appButton type="submit" [loading]="saving()">Crear código</button>
        </div>
      </form>

      @if (list.hasValue()) {
        @if (list.value().codes.length === 0) {
          <app-empty-state
            icon="%"
            title="Aún no hay códigos"
            text="Crea el primero arriba: por ejemplo CHRISTIAN, 10 % para 10 personas."
          />
        } @else {
          <ul class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            @for (c of list.value().codes; track c.id) {
              <li class="flex flex-col gap-3 rounded-2xl border-2 border-line bg-surface p-4">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <p class="text-2xl font-bold tracking-wide">{{ c.code }}</p>
                    <p class="text-lg font-semibold">{{ c.percent }} % de descuento</p>
                  </div>
                  <app-status-badge [tone]="state(c).tone" [label]="state(c).label" />
                </div>
                <div>
                  <p class="font-semibold tabular-nums">
                    {{ c.usedCount }} de {{ c.maxUses }} cupos usados
                  </p>
                  <div
                    class="mt-1 h-3 overflow-hidden rounded-full bg-background"
                    role="progressbar"
                    [attr.aria-label]="'Cupos usados de ' + c.code"
                    [attr.aria-valuenow]="c.usedCount"
                    aria-valuemin="0"
                    [attr.aria-valuemax]="c.maxUses"
                  >
                    <div
                      class="h-full rounded-full bg-primary"
                      [style.width.%]="(c.usedCount / c.maxUses) * 100"
                    ></div>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <button
                    appButton
                    type="button"
                    variant="secondary"
                    [loading]="busy() === c.id + 'toggle'"
                    (click)="toggle(c)"
                  >
                    {{ c.isActive ? 'Apagar' : 'Encender'
                    }}<span class="sr-only"> el código {{ c.code }}</span>
                  </button>
                  <button
                    appButton
                    type="button"
                    variant="secondary"
                    [loading]="busy() === c.id + 'more'"
                    (click)="more(c)"
                  >
                    Más cupos<span class="sr-only"> para {{ c.code }}</span>
                  </button>
                </div>
              </li>
            }
          </ul>
        }
      } @else if (list.error()) {
        <p role="alert">No se pudieron cargar los códigos. Revisa la conexión.</p>
      } @else {
        <p class="text-muted" role="status">Cargando…</p>
      }
    </div>
  `,
})
export class DiscountCodesPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly list = httpResource<{ codes: DiscountCode[] }>(() => '/api/discount-codes');
  protected readonly code = signal('');
  protected readonly percent = signal('10');
  protected readonly uses = signal('10');
  protected readonly saving = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly state = (c: DiscountCode) => STATE[c.state];

  protected async create(event: Event) {
    event.preventDefault();
    this.saving.set(true);
    this.error.set(null);
    try {
      const c = await firstValueFrom(
        this.http.post<DiscountCode>('/api/discount-codes', {
          code: this.code().trim(),
          percent: Number(this.percent()),
          maxUses: Number(this.uses()),
        }),
      );
      this.toast.show(`Código ${c.code} creado: ${c.percent} % para ${c.maxUses} personas`);
      this.code.set('');
      this.list.reload();
    } catch (e) {
      const err = toApiError(e);
      this.error.set(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      this.saving.set(false);
    }
  }

  protected toggle(c: DiscountCode) {
    return this.update(
      c,
      { isActive: !c.isActive },
      'toggle',
      c.isActive ? 'apagado' : 'encendido',
    );
  }

  protected more(c: DiscountCode) {
    const n = Number(prompt(`¿Cuántos cupos más para ${c.code}?`, '10'));
    if (!Number.isInteger(n) || n <= 0) return;
    return this.update(c, { isActive: true, maxUses: c.maxUses + n }, 'more', 'con más cupos');
  }

  private async update(
    c: DiscountCode,
    body: { isActive: boolean; maxUses?: number },
    kind: string,
    done: string,
  ) {
    this.busy.set(c.id + kind);
    try {
      await firstValueFrom(this.http.put<DiscountCode>(`/api/discount-codes/${c.id}`, body));
      this.toast.show(`Código ${c.code} ${done}`);
      this.list.reload();
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.busy.set(null);
    }
  }
}
