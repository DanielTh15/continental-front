import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { CartaThemeView, DeliveryLinkSettings } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';
import { cartaQrUrl } from '../qr/qr-orders.page';
import { QrCode } from '../qr/qr-code';

/** El link de domicilios: la carta con ?domicilio (entra directo en modo domicilio). */
export function deliveryLinkUrl(cartaUrl: string): string {
  const url = new URL(cartaUrl);
  url.searchParams.set('domicilio', '1');
  return url.href;
}

/** «573001234567» → «+57 300 123 4567» para leerlo fácil. */
export function showWhatsapp(v: string | null): string {
  if (!v) return '';
  const m = /^57(\d{3})(\d{3})(\d{4})$/.exec(v);
  return m ? `+57 ${m[1]} ${m[2]} ${m[3]}` : `+${v}`;
}

/**
 * Administración → Domicilios por WhatsApp (experimental): encender, el WhatsApp que recibe los
 * pedidos, el costo del domicilio (general o por barrio), el pedido mínimo y el link para compartir.
 */
@Component({
  selector: 'app-delivery-link-page',
  imports: [PageHeader, Button, QrCode],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Domicilios por WhatsApp"
        description="Experimental. El cliente abre el link, arma su pedido, llena sus datos y nos lo manda por WhatsApp ya escrito. El pedido también llega a Caja → Domicilios para confirmarlo."
      />

      @if (form(); as f) {
        <form
          class="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5"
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
              <span class="block text-lg font-bold">Recibir domicilios por el link</span>
              <span class="text-muted"
                >Apagado, el link muestra la carta normal y nadie puede pedir domicilio.</span
              >
            </span>
          </label>

          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <label for="dom-wa" class="mb-1 block font-semibold">WhatsApp del restaurante</label>
              <input
                id="dom-wa"
                type="tel"
                inputmode="tel"
                placeholder="300 123 4567"
                [class]="inputClass"
                aria-describedby="dom-wa-ayuda"
                [value]="whatsappText()"
                (input)="whatsappText.set($any($event.target).value)"
              />
              <p id="dom-wa-ayuda" class="mt-1 text-sm text-muted">
                A este número llegan los mensajes de los clientes.
              </p>
            </div>
            <div>
              <label for="dom-costo" class="mb-1 block font-semibold">Costo del domicilio</label>
              <input
                id="dom-costo"
                type="number"
                min="0"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="dom-costo-ayuda"
                [value]="f.feeCop"
                (input)="patch({ feeCop: +$any($event.target).value })"
              />
              <p id="dom-costo-ayuda" class="mt-1 text-sm text-muted">
                El general. Si pones barrios abajo, cada uno tiene el suyo.
              </p>
            </div>
            <div>
              <label for="dom-min" class="mb-1 block font-semibold">Pedido mínimo</label>
              <input
                id="dom-min"
                type="number"
                min="0"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="dom-min-ayuda"
                [value]="f.minOrderCop"
                (input)="patch({ minOrderCop: +$any($event.target).value })"
              />
              <p id="dom-min-ayuda" class="mt-1 text-sm text-muted">0 = sin pedido mínimo.</p>
            </div>
          </div>

          <fieldset class="flex flex-col gap-3">
            <legend class="mb-1 text-lg font-bold">Barrios (opcional)</legend>
            <p class="text-sm text-muted">
              Si el costo cambia según el barrio, agrégalos aquí. El cliente elige el suyo; uno que
              no esté en la lista paga el costo general.
            </p>
            @for (z of f.zones; track $index; let i = $index) {
              <div class="flex flex-wrap items-end gap-2">
                <div class="min-w-40 grow">
                  <label [for]="'dom-barrio-' + i" class="mb-1 block text-sm font-semibold"
                    >Barrio</label
                  >
                  <input
                    [id]="'dom-barrio-' + i"
                    [class]="inputClass"
                    [value]="z.name"
                    (input)="setZone(i, { name: $any($event.target).value })"
                  />
                </div>
                <div class="w-36">
                  <label [for]="'dom-barrio-costo-' + i" class="mb-1 block text-sm font-semibold"
                    >Costo</label
                  >
                  <input
                    [id]="'dom-barrio-costo-' + i"
                    type="number"
                    min="0"
                    inputmode="numeric"
                    [class]="inputClass"
                    [value]="z.feeCop"
                    (input)="setZone(i, { feeCop: +$any($event.target).value })"
                  />
                </div>
                <button appButton variant="secondary" type="button" (click)="removeZone(i)">
                  Quitar<span class="sr-only"> {{ z.name || 'barrio ' + (i + 1) }}</span>
                </button>
              </div>
            }
            <div>
              <button appButton variant="secondary" type="button" (click)="addZone()">
                + Agregar barrio
              </button>
            </div>
          </fieldset>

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

      @if (link(); as url) {
        <section
          aria-labelledby="dom-link"
          class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5"
        >
          <h2 id="dom-link" class="text-xl font-bold">Link de domicilios</h2>
          <p class="text-muted">
            Mándalo por WhatsApp a quien pida domicilio, o ponlo en Instagram. Abre la carta directo
            en modo domicilio.
          </p>
          <p class="rounded-xl border border-line bg-background px-4 py-3 break-all">{{ url }}</p>
          <div class="flex flex-wrap gap-2">
            <button appButton type="button" (click)="copy(url)">Copiar link</button>
          </div>
          <app-qr-code
            class="mx-auto w-full max-w-56"
            [text]="url"
            label="Código QR del link de domicilios"
          />
        </section>
      }
    </div>
  `,
})
export class DeliveryLinkPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly settings = httpResource<DeliveryLinkSettings>(() => '/api/delivery/settings');
  protected readonly theme = httpResource<CartaThemeView>(() => '/api/theme/carta');
  protected readonly form = linkedSignal<DeliveryLinkSettings | null>(() =>
    this.settings.hasValue() ? structuredClone(this.settings.value()) : null,
  );
  /** Lo que se escribe en el campo de WhatsApp (el servidor le pone el indicativo). */
  protected readonly whatsappText = linkedSignal(() =>
    showWhatsapp(this.settings.hasValue() ? this.settings.value().whatsapp : null),
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly link = computed(() => {
    const code = this.theme.hasValue() ? this.theme.value().publicCode : null;
    return code ? deliveryLinkUrl(cartaQrUrl(code, location)) : null;
  });

  protected patch(p: Partial<DeliveryLinkSettings>) {
    this.form.update((f) => (f ? { ...f, ...p } : f));
  }

  protected setZone(i: number, p: Partial<DeliveryLinkSettings['zones'][number]>) {
    this.form.update((f) =>
      f ? { ...f, zones: f.zones.map((z, j) => (j === i ? { ...z, ...p } : z)) } : f,
    );
  }

  protected addZone() {
    const fee = this.form()?.feeCop ?? 0;
    this.form.update((f) => (f ? { ...f, zones: [...f.zones, { name: '', feeCop: fee }] } : f));
  }

  protected removeZone(i: number) {
    this.form.update((f) => (f ? { ...f, zones: f.zones.filter((_, j) => j !== i) } : f));
  }

  protected async save(event: Event) {
    event.preventDefault();
    const f = this.form();
    if (!f) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const body = {
        ...f,
        whatsapp: this.whatsappText(),
        zones: f.zones.filter((z) => z.name.trim()),
      };
      const saved = await firstValueFrom(
        this.http.put<DeliveryLinkSettings>('/api/delivery/settings', body),
      );
      this.settings.set(saved);
      this.toast.show(
        saved.enabled ? 'Domicilios por link encendidos' : 'Domicilios por link apagados',
      );
    } catch (e) {
      const err = toApiError(e);
      this.error.set(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      this.toast.show('Link copiado');
    } catch {
      this.toast.show('No se pudo copiar: mantén presionado el link para copiarlo', 'error');
    }
  }
}
