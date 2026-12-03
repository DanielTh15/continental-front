import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { CartaThemeView, ReservationSettings } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';
import { cartaQrUrl } from '../qr/qr-orders.page';

const DAYS = [
  { n: '1', label: 'Lunes' },
  { n: '2', label: 'Martes' },
  { n: '3', label: 'Miércoles' },
  { n: '4', label: 'Jueves' },
  { n: '5', label: 'Viernes' },
  { n: '6', label: 'Sábado' },
  { n: '0', label: 'Domingo' },
];

/**
 * Administración → Ajustes de reservas (experimental): encender, horario y días, cada cuántos
 * minutos hay una hora, anticipación, cuánto dura la reserva, máximo de personas y cuántos minutos
 * antes debe llegar el cliente (si no, se libera).
 */
@Component({
  selector: 'app-reservation-settings-page',
  imports: [PageHeader, Button],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Ajustes de reservas"
        description="Experimental. El cliente reserva desde la carta: elige día, hora, personas y mesa. Las reservas del día se atienden en «Reservas»."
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
              <span class="block text-lg font-bold">Recibir reservas desde la carta</span>
              <span class="text-muted">Apagado, la carta no muestra «Reservar una mesa».</span>
            </span>
          </label>

          <fieldset class="flex flex-col gap-2">
            <legend class="mb-1 text-lg font-bold">Días con reservas</legend>
            <div class="flex flex-wrap gap-2">
              @for (d of days; track d.n) {
                <label
                  class="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 px-4 font-semibold has-[:checked]:border-primary"
                  [class.border-line]="!f.days.includes(d.n)"
                >
                  <input
                    type="checkbox"
                    class="size-5 accent-primary"
                    [checked]="f.days.includes(d.n)"
                    (change)="toggleDay(d.n, $any($event.target).checked)"
                  />
                  {{ d.label }}
                </label>
              }
            </div>
          </fieldset>

          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <label for="res-abre" class="mb-1 block font-semibold">Primera hora</label>
              <input
                id="res-abre"
                type="time"
                [class]="inputClass"
                [value]="f.openTime"
                (input)="patch({ openTime: $any($event.target).value })"
              />
            </div>
            <div>
              <label for="res-cierra" class="mb-1 block font-semibold">Última hora</label>
              <input
                id="res-cierra"
                type="time"
                [class]="inputClass"
                aria-describedby="res-cierra-ayuda"
                [value]="f.closeTime"
                (input)="patch({ closeTime: $any($event.target).value })"
              />
              <p id="res-cierra-ayuda" class="mt-1 text-sm text-muted">
                La última hora a la que se puede reservar.
              </p>
            </div>
            <div>
              <label for="res-cada" class="mb-1 block font-semibold">Horas cada (minutos)</label>
              <input
                id="res-cada"
                type="number"
                min="10"
                max="120"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="res-cada-ayuda"
                [value]="f.slotMin"
                (input)="patch({ slotMin: +$any($event.target).value })"
              />
              <p id="res-cada-ayuda" class="mt-1 text-sm text-muted">30 = 12:00, 12:30, 1:00…</p>
            </div>
            <div>
              <label for="res-llegar" class="mb-1 block font-semibold"
                >Llegar antes (minutos)</label
              >
              <input
                id="res-llegar"
                type="number"
                min="0"
                max="120"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="res-llegar-ayuda"
                [value]="f.arriveBeforeMin"
                (input)="patch({ arriveBeforeMin: +$any($event.target).value })"
              />
              <p id="res-llegar-ayuda" class="mt-1 text-sm text-muted">
                Si no ha llegado a esa hora, la reserva se libera.
              </p>
            </div>
            <div>
              <label for="res-dura" class="mb-1 block font-semibold">Duración (minutos)</label>
              <input
                id="res-dura"
                type="number"
                min="30"
                max="480"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="res-dura-ayuda"
                [value]="f.durationMin"
                (input)="patch({ durationMin: +$any($event.target).value })"
              />
              <p id="res-dura-ayuda" class="mt-1 text-sm text-muted">
                Cuánto tiempo queda apartada la mesa.
              </p>
            </div>
            <div>
              <label for="res-anticipa" class="mb-1 block font-semibold"
                >Anticipación mínima (minutos)</label
              >
              <input
                id="res-anticipa"
                type="number"
                min="0"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="res-anticipa-ayuda"
                [value]="f.minAdvanceMin"
                (input)="patch({ minAdvanceMin: +$any($event.target).value })"
              />
              <p id="res-anticipa-ayuda" class="mt-1 text-sm text-muted">
                120 = se reserva por lo menos 2 horas antes.
              </p>
            </div>
            <div>
              <label for="res-dias" class="mb-1 block font-semibold">Reservar hasta (días)</label>
              <input
                id="res-dias"
                type="number"
                min="1"
                max="180"
                inputmode="numeric"
                [class]="inputClass"
                [value]="f.maxDays"
                (input)="patch({ maxDays: +$any($event.target).value })"
              />
            </div>
            <div>
              <label for="res-personas" class="mb-1 block font-semibold">Máximo de personas</label>
              <input
                id="res-personas"
                type="number"
                min="1"
                max="50"
                inputmode="numeric"
                [class]="inputClass"
                [value]="f.maxParty"
                (input)="patch({ maxParty: +$any($event.target).value })"
              />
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

      @if (link(); as url) {
        <section
          aria-labelledby="res-link"
          class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5"
        >
          <h2 id="res-link" class="text-xl font-bold">Link para reservar</h2>
          <p class="text-muted">Abre la carta directo en «Reservar una mesa».</p>
          <p class="rounded-xl border border-line bg-background px-4 py-3 break-all">{{ url }}</p>
          <div>
            <button appButton type="button" (click)="copy(url)">Copiar link</button>
          </div>
        </section>
      }
    </div>
  `,
})
export class ReservationSettingsPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly days = DAYS;
  protected readonly settings = httpResource<ReservationSettings>(
    () => '/api/reservations/settings',
  );
  protected readonly theme = httpResource<CartaThemeView>(() => '/api/theme/carta');
  protected readonly form = linkedSignal<ReservationSettings | null>(() =>
    this.settings.hasValue() ? { ...this.settings.value() } : null,
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly link = computed(() => {
    const code = this.theme.hasValue() ? this.theme.value().publicCode : null;
    if (!code) return null;
    const url = new URL(cartaQrUrl(code, location));
    url.searchParams.set('reserva', '1');
    return url.href;
  });

  protected patch(p: Partial<ReservationSettings>) {
    this.form.update((f) => (f ? { ...f, ...p } : f));
  }

  protected toggleDay(n: string, on: boolean) {
    this.form.update((f) => {
      if (!f) return f;
      const set = new Set(f.days.split(''));
      if (on) set.add(n);
      else set.delete(n);
      return { ...f, days: [...set].sort().join('') };
    });
  }

  protected async save(event: Event) {
    event.preventDefault();
    const f = this.form();
    if (!f) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(
        this.http.put<ReservationSettings>('/api/reservations/settings', f),
      );
      this.settings.set(saved);
      this.toast.show(saved.enabled ? 'Reservas encendidas' : 'Reservas apagadas');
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
