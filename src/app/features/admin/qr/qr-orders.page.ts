import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { CartaThemeView, FloorTable, FloorZone, QrSettings } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';
import { publicCartaUrl } from '../appearance/carta-appearance';
import { QrCode } from './qr-code';

/**
 * Dirección completa que va en el QR único del restaurante (el celular del cliente la abre tal
 * cual). El cliente escribe el número de su mesa al pedir.
 */
export function cartaQrUrl(
  code: string,
  loc: Pick<Location, 'protocol' | 'hostname' | 'port' | 'origin'>,
) {
  return new URL(publicCartaUrl(code, loc), loc.origin).href;
}

/**
 * Administración → Pedidos por QR: encender que los clientes pidan desde la carta, cuánto esperan
 * antes de vencer y cuántos puede haber por atender; y el QR único del restaurante para imprimir.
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

      <section aria-labelledby="qr-carta" class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <h2 id="qr-carta" class="text-xl font-bold">Código QR del restaurante</h2>
          @if (qrUrl()) {
            <button appButton variant="secondary" type="button" (click)="print()">Imprimir</button>
          }
        </div>
        @if (!code() && theme.hasValue()) {
          <p class="rounded-xl border border-line bg-surface-muted px-4 py-3">
            El restaurante aún no tiene dirección de carta. Pídele al soporte de la plataforma que
            la asigne.
          </p>
        } @else if (qrUrl(); as url) {
          <p class="text-muted print:hidden">
            Es un solo código para todas las mesas: imprímelo las veces que quieras y pégalo donde
            el cliente lo vea. Al pedir, el cliente escribe el número de su mesa, así que cada mesa
            debe tener su número a la vista (los nombres están en
            <a routerLink="/admin/salon" class="underline">Salón</a>).
          </p>
          <div
            class="mx-auto flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-line bg-surface p-6 text-center break-inside-avoid"
          >
            <p class="text-2xl font-bold">Nuestra carta</p>
            <app-qr-code class="w-full max-w-64" [text]="url" label="Código QR de la carta" />
            <p>Escanea para ver la carta y pedir desde tu mesa</p>
            <p class="text-xs break-all text-muted print:hidden">{{ url }}</p>
          </div>
        }
      </section>

      <section
        aria-labelledby="qr-mesa"
        class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 print:hidden"
      >
        <h2 id="qr-mesa" class="text-lg font-bold">QR de una mesa (opcional)</h2>
        <p class="text-muted">
          Si usas QR por mesa y uno se dañó o alguien lo copió, cámbiale el código: el impreso deja
          de funcionar y aparece el nuevo para imprimir.
        </p>
        <div class="flex flex-wrap items-end gap-2">
          <label class="flex flex-col gap-1 font-semibold" for="qr-mesa-sel">
            Mesa
            <select
              id="qr-mesa-sel"
              [class]="inputClass"
              [value]="tableId()"
              (change)="pickTable($any($event.target).value)"
            >
              <option value="">Elige…</option>
              @for (t of tables(); track t.id) {
                <option [value]="t.id">{{ t.label }}</option>
              }
            </select>
          </label>
          <button
            appButton
            variant="danger"
            type="button"
            [disabled]="!tableId()"
            [loading]="rotating()"
            (click)="rotate()"
          >
            Cambiar su código
          </button>
        </div>
        @if (tableUrl(); as url) {
          <div class="mx-auto flex w-full max-w-xs flex-col items-center gap-2 text-center">
            <app-qr-code
              class="w-full max-w-48"
              [text]="url"
              [label]="'Código QR de ' + selectedLabel()"
            />
            <p class="font-bold">{{ selectedLabel() }}</p>
            <p class="text-xs break-all text-muted">{{ url }}</p>
          </div>
        }
      </section>
    </div>
  `,
})
export class QrOrdersPage {
  protected readonly floor = httpResource<{ zones: FloorZone[] }>(() => '/api/floor');
  protected readonly tables = computed(() =>
    (this.floor.value()?.zones ?? []).flatMap((z) => z.tables).filter((t) => t.isActive),
  );
  protected readonly tableId = signal('');
  protected readonly rotating = signal(false);
  private readonly tokenOverride = signal<Record<string, string>>({});
  protected readonly selectedLabel = computed(
    () => this.tables().find((t) => t.id === this.tableId())?.label ?? '',
  );
  /** El QR de la mesa elegida: la carta con ?mesa=<código>. */
  protected readonly tableUrl = computed(() => {
    const t = this.tables().find((x) => x.id === this.tableId());
    const base = this.qrUrl();
    if (!t || !base) return null;
    const url = new URL(base);
    url.searchParams.delete('modo');
    url.searchParams.set('mesa', this.tokenOverride()[t.id] ?? t.qrToken);
    return url.href;
  });

  protected pickTable(id: string) {
    this.tableId.set(id);
  }

  protected async rotate() {
    const t = this.tables().find((x) => x.id === this.tableId());
    if (!t || !confirm(`¿Cambiar el código de ${t.label}? El QR impreso dejará de funcionar.`))
      return;
    this.rotating.set(true);
    try {
      const r = await firstValueFrom(
        this.http.post<FloorTable>(`/api/floor/tables/${t.id}/rotate-qr`, {}),
      );
      this.tokenOverride.update((o) => ({ ...o, [t.id]: r.qrToken }));
      this.toast.show(`${t.label} tiene un QR nuevo. Imprímelo y cambia el de la mesa.`);
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.rotating.set(false);
    }
  }

  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly settings = httpResource<QrSettings>(() => '/api/qr/settings');
  protected readonly theme = httpResource<CartaThemeView>(() => '/api/theme/carta');
  protected readonly form = linkedSignal<QrSettings | null>(() =>
    this.settings.hasValue() ? this.settings.value() : null,
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly code = computed(() =>
    this.theme.hasValue() ? this.theme.value().publicCode : null,
  );

  /** La dirección que lleva el QR único (null mientras no hay dirección de carta). */
  protected readonly qrUrl = computed(() => {
    const code = this.code();
    if (!code) return null;
    // «modo=mesa»: quien lo escanea está en el restaurante (no se le pregunta por domicilio).
    const url = new URL(cartaQrUrl(code, location));
    url.searchParams.set('modo', 'mesa');
    return url.href;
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
