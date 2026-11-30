import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { CartaThemeView, FloorZone, QrSettings } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';
import { publicCartaUrl } from '../appearance/carta-appearance';
import { QrCode } from './qr-code';

/** Dirección completa que va en el QR de una mesa (el celular del cliente la abre tal cual). */
export function tableQrUrl(
  code: string,
  token: string,
  loc: Pick<Location, 'protocol' | 'hostname' | 'port' | 'origin'>,
) {
  return `${new URL(publicCartaUrl(code, loc), loc.origin).href}?mesa=${token}`;
}

/**
 * Administración → Pedidos por QR: encender que los clientes pidan desde la carta, cuánto esperan
 * antes de vencer y cuántos puede haber por atender; y la hoja con el QR de cada mesa para imprimir.
 */
@Component({
  selector: 'app-qr-orders-page',
  imports: [PageHeader, Button, QrCode, RouterLink],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Pedidos por QR"
        description="El cliente escanea el código de su mesa, arma su pedido y el mesero lo aprueba antes de que pase a cocina."
      />

      @if (form(); as f) {
        <form
          class="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 print:hidden"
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
              <span class="block text-lg font-bold">Recibir pedidos desde la carta</span>
              <span class="text-muted"
                >Apagado, la carta solo muestra los platos y el cliente le enseña su pedido al
                mesero.</span
              >
            </span>
          </label>
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label for="qr-ttl" class="mb-1 block font-semibold">Minutos para aprobar</label>
              <input
                id="qr-ttl"
                type="number"
                min="5"
                max="120"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="qr-ttl-ayuda"
                [value]="f.ttlMin"
                (input)="patch({ ttlMin: +$any($event.target).value })"
              />
              <p id="qr-ttl-ayuda" class="mt-1 text-sm text-muted">
                Si ningún mesero lo aprueba en ese tiempo, el pedido vence y el cliente lo ve. De 5
                a 120.
              </p>
            </div>
            <div>
              <label for="qr-max" class="mb-1 block font-semibold">Máximo por atender</label>
              <input
                id="qr-max"
                type="number"
                min="1"
                max="40"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="qr-max-ayuda"
                [value]="f.maxPending"
                (input)="patch({ maxPending: +$any($event.target).value })"
              />
              <p id="qr-max-ayuda" class="mt-1 text-sm text-muted">
                Pedidos sin aprobar a la vez; el siguiente cliente espera. Evita abusos. De 1 a 40.
              </p>
            </div>
          </div>
          @if (error()) {
            <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
              <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
            </p>
          }
          <div>
            <button appButton type="submit" [loading]="saving()">Guardar</button>
          </div>
        </form>
      } @else if (settings.error()) {
        <p role="alert">No se pudo cargar la configuración. Revisa la conexión.</p>
      } @else {
        <p class="text-muted" role="status">Cargando…</p>
      }

      <section aria-labelledby="qr-mesas" class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <h2 id="qr-mesas" class="text-xl font-bold">Códigos de las mesas</h2>
          @if (cards().length) {
            <button appButton variant="secondary" type="button" (click)="print()">Imprimir</button>
          }
        </div>
        @if (!code() && theme.hasValue()) {
          <p class="rounded-xl border border-line bg-surface-muted px-4 py-3">
            El restaurante aún no tiene dirección de carta. Pídele al soporte de la plataforma que
            la asigne.
          </p>
        } @else if (cards().length === 0 && floor.hasValue()) {
          <p class="rounded-xl border border-line bg-surface-muted px-4 py-3">
            Aún no hay mesas. Créalas en <a routerLink="/admin/salon" class="underline">Salón</a>.
          </p>
        } @else {
          <p class="text-muted print:hidden">
            Imprime y pega cada código en su mesa: abre la carta de esa mesa y el pedido llega con
            su número.
          </p>
          <ul class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3">
            @for (c of cards(); track c.id) {
              <li
                class="flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-4 text-center break-inside-avoid"
              >
                <p class="text-xl font-bold">{{ c.label }}</p>
                <app-qr-code
                  class="w-full max-w-48"
                  [text]="c.url"
                  [label]="'Código QR de ' + c.label"
                />
                <p class="text-sm">Escanea para ver la carta y pedir</p>
                <p class="text-xs break-all text-muted print:hidden">{{ c.url }}</p>
              </li>
            }
          </ul>
        }
      </section>
    </div>
  `,
})
export class QrOrdersPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly settings = httpResource<QrSettings>(() => '/api/qr/settings');
  protected readonly theme = httpResource<CartaThemeView>(() => '/api/theme/carta');
  protected readonly floor = httpResource<{ zones: FloorZone[] }>(() => '/api/floor');
  protected readonly form = linkedSignal<QrSettings | null>(() =>
    this.settings.hasValue() ? this.settings.value() : null,
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly code = computed(() =>
    this.theme.hasValue() ? this.theme.value().publicCode : null,
  );

  /** Una tarjeta por mesa activa, en el orden del salón. */
  protected readonly cards = computed(() => {
    const code = this.code();
    if (!code || !this.floor.hasValue()) return [];
    return this.floor
      .value()
      .zones.filter((z) => z.isActive)
      .flatMap((z) => z.tables.filter((t) => t.isActive))
      .map((t) => ({ id: t.id, label: t.label, url: tableQrUrl(code, t.qrToken, location) }));
  });

  protected patch(p: Partial<QrSettings>) {
    this.form.update((f) => (f ? { ...f, ...p } : f));
  }

  protected async save(event: Event) {
    event.preventDefault();
    const f = this.form();
    if (!f) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(this.http.put<QrSettings>('/api/qr/settings', f));
      this.settings.set(saved);
      this.toast.show(saved.enabled ? 'Pedidos por QR encendidos' : 'Pedidos por QR apagados');
    } catch (e) {
      const err = toApiError(e);
      this.error.set(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      this.saving.set(false);
    }
  }

  protected print() {
    globalThis.print?.();
  }
}
