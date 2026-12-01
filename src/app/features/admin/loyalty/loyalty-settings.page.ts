import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { LoyaltySettings } from '../../../core/api/types';
import { formatCop } from '../../../core/format/money';
import { Button } from '../../../ui/button';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';

/** Un ejemplo con las reglas, para que el administrador vea lo que significan. */
export function loyaltyExample(s: LoyaltySettings): string {
  const buy = 50_000;
  const pts = Math.floor(buy / Math.max(1, s.copPerPoint));
  const back = pts * s.pointValueCop;
  const pct = buy
    ? ((back / buy) * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 })
    : '0';
  return `Una compra de ${formatCop(buy)} da ${pts} puntos, que valen ${formatCop(back)} en la próxima visita (el ${pct} % vuelve al cliente).`;
}

/**
 * Administración → Puntos Continental: encender el programa y sus reglas (como Puntos Colombia:
 * se gana por cada compra y se canjea como descuento).
 */
@Component({
  selector: 'app-loyalty-settings-page',
  imports: [PageHeader, Button, RouterLink],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Puntos Continental"
        description="El cliente se registra en la carta con su celular. La caja lee su código para sumar puntos por cada compra o canjearlos como descuento."
      />

      @if (form(); as f) {
        <form
          class="flex flex-col gap-5 rounded-3xl border border-line bg-surface shadow-md p-5"
          (submit)="save($event)"
          novalidate
        >
          <label class="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              class="mt-1 size-6 accent-primary"
              [checked]="f.enabled"
              (change)="patch({ enabled: $any($event.target).checked })"
            />
            <span>
              <span class="block text-lg font-bold">Programa de puntos encendido</span>
              <span class="text-muted"
                >Encendido, la carta muestra «Puntos Continental» para registrarse y ver los
                puntos.</span
              >
            </span>
          </label>
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label for="pt-cop" class="mb-1 block font-semibold">Pesos por cada punto</label>
              <input
                id="pt-cop"
                type="number"
                min="1"
                inputmode="numeric"
                aria-describedby="pt-cop-ayuda"
                [class]="inputClass"
                [value]="f.copPerPoint"
                (input)="patch({ copPerPoint: +$any($event.target).value })"
              />
              <p id="pt-cop-ayuda" class="mt-1 text-sm text-muted">
                Cuánto debe comprar el cliente para ganar 1 punto.
              </p>
            </div>
            <div>
              <label for="pt-valor" class="mb-1 block font-semibold"
                >Valor de 1 punto (pesos)</label
              >
              <input
                id="pt-valor"
                type="number"
                min="1"
                inputmode="numeric"
                aria-describedby="pt-valor-ayuda"
                [class]="inputClass"
                [value]="f.pointValueCop"
                (input)="patch({ pointValueCop: +$any($event.target).value })"
              />
              <p id="pt-valor-ayuda" class="mt-1 text-sm text-muted">
                Lo que se descuenta por cada punto al canjear.
              </p>
            </div>
            <div>
              <label for="pt-meses" class="mb-1 block font-semibold">Meses que duran</label>
              <input
                id="pt-meses"
                type="number"
                min="0"
                max="120"
                inputmode="numeric"
                aria-describedby="pt-meses-ayuda"
                [class]="inputClass"
                [value]="f.expiryMonths"
                (input)="patch({ expiryMonths: +$any($event.target).value })"
              />
              <p id="pt-meses-ayuda" class="mt-1 text-sm text-muted">
                Cada compra vence a los meses indicados. 0: los puntos no vencen.
              </p>
            </div>
            <div>
              <label for="pt-min" class="mb-1 block font-semibold">Mínimo para canjear</label>
              <input
                id="pt-min"
                type="number"
                min="1"
                inputmode="numeric"
                aria-describedby="pt-min-ayuda"
                [class]="inputClass"
                [value]="f.minRedeemPoints"
                (input)="patch({ minRedeemPoints: +$any($event.target).value })"
              />
              <p id="pt-min-ayuda" class="mt-1 text-sm text-muted">
                Puntos que debe tener el cliente para usar su descuento.
              </p>
            </div>
          </div>
          <p class="rounded-xl border border-line bg-surface-muted px-4 py-3">{{ example() }}</p>
          @if (error()) {
            <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
              <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
            </p>
          }
          <div class="flex flex-wrap gap-3">
            <button appButton type="submit" [loading]="saving()">Guardar</button>
            <a appButton variant="secondary" routerLink="/caja/puntos">Ir a sumar y canjear</a>
          </div>
        </form>
      } @else if (settings.error()) {
        <p role="alert">No se pudo cargar la configuración. Revisa la conexión.</p>
      } @else {
        <p class="text-muted" role="status">Cargando…</p>
      }
    </div>
  `,
})
export class LoyaltySettingsPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly settings = httpResource<LoyaltySettings>(() => '/api/loyalty/settings');
  protected readonly form = linkedSignal<LoyaltySettings | null>(() =>
    this.settings.hasValue() ? this.settings.value() : null,
  );
  protected readonly example = computed(() => {
    const f = this.form();
    return f ? loyaltyExample(f) : '';
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected patch(p: Partial<LoyaltySettings>) {
    this.form.update((f) => (f ? { ...f, ...p } : f));
  }

  protected async save(event: Event) {
    event.preventDefault();
    const f = this.form();
    if (!f) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(
        this.http.put<LoyaltySettings>('/api/loyalty/settings', f),
      );
      this.settings.set(saved);
      this.toast.show(
        saved.enabled ? 'Puntos Continental encendidos' : 'Puntos Continental apagados',
      );
    } catch (e) {
      const err = toApiError(e);
      this.error.set(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      this.saving.set(false);
    }
  }
}
