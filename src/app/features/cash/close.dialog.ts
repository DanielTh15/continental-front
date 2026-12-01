import { DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { toApiError } from '../../core/api/api-error';
import type { CloseResult } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { DialogFrame } from '../../ui/dialog-frame';
import { INPUT_CLASS } from '../../ui/field';
import { CashApi, DENOMINATIONS } from './cash.api';

/**
 * Cierre a ciegas en 3 pasos: 1) contar billetes y monedas, 2) nota y confirmar, 3) resultado.
 * El cajero nunca ve cuánto «debería» haber: solo si cuadra o si pasa a aprobación.
 */
@Component({
  selector: 'app-close-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame title="Cerrar caja" [subtitle]="subtitle()">
      @if (error()) {
        <p class="mb-3 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
          <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
        </p>
      }
      @switch (step()) {
        @case (1) {
          <p class="mb-3 text-muted">
            Cuenta el efectivo del cajón (con la base) y escribe cuántos hay de cada uno.
          </p>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            @for (d of denominations; track d) {
              <div>
                <label [for]="'den-' + d" class="mb-1 block text-sm font-semibold">{{
                  money(d)
                }}</label>
                <input
                  [id]="'den-' + d"
                  type="number"
                  min="0"
                  inputmode="numeric"
                  [class]="inputClass"
                  [value]="qty()[d] || ''"
                  (input)="setQty(d, +$any($event.target).value)"
                />
              </div>
            }
          </div>
          <p class="mt-3 text-xl font-bold tabular-nums" aria-live="polite">
            Contado: {{ money(counted()) }}
          </p>
        }
        @case (2) {
          <p class="mb-2">
            Vas a cerrar con <b class="tabular-nums">{{ money(counted()) }}</b> en efectivo. Después
            de cerrar no se puede reabrir el turno.
          </p>
          <label for="cierre-nota" class="mb-1 block font-semibold">Nota (opcional)</label>
          <textarea
            id="cierre-nota"
            rows="3"
            [class]="inputClass + ' py-3'"
            (input)="notes.set($any($event.target).value)"
          ></textarea>
        }
        @case (3) {
          <p
            class="rounded-xl border-2 px-4 py-3 text-lg font-semibold"
            [class]="
              result()?.status === 'CLOSED' ? 'border-success' : 'border-warning bg-warning-soft'
            "
            role="status"
          >
            {{ result()?.message }}
          </p>
        }
      }
      <div actions class="contents">
        @switch (step()) {
          @case (1) {
            <button appButton variant="secondary" type="button" (click)="ref.close()">
              Cancelar
            </button>
            <button appButton type="button" (click)="step.set(2)">Siguiente</button>
          }
          @case (2) {
            <button appButton variant="secondary" type="button" (click)="step.set(1)">
              Volver a contar
            </button>
            <button appButton type="button" [loading]="sending()" (click)="close()">
              Cerrar caja
            </button>
          }
          @default {
            <button appButton type="button" (click)="ref.close(result() ?? undefined)">
              Listo
            </button>
          }
        }
      </div>
    </app-dialog-frame>
  `,
})
export class CloseDialog {
  protected readonly ref = inject(DialogRef<CloseResult>);
  private readonly api = inject(CashApi);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly denominations = DENOMINATIONS;
  protected readonly step = signal<1 | 2 | 3>(1);
  protected readonly qty = signal<Record<number, number>>({});
  protected readonly notes = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<CloseResult | null>(null);
  protected readonly counted = computed(() =>
    Object.entries(this.qty()).reduce((t, [d, q]) => t + Number(d) * q, 0),
  );
  protected readonly subtitle = computed(
    () => `Paso ${this.step()} de 3 · ${['Contar', 'Confirmar', 'Resultado'][this.step() - 1]}`,
  );

  protected setQty(d: number, q: number) {
    this.qty.update((x) => ({ ...x, [d]: Math.max(0, Math.floor(q || 0)) }));
  }

  protected async close() {
    this.sending.set(true);
    this.error.set(null);
    try {
      const counts = Object.entries(this.qty())
        .filter(([, q]) => q > 0)
        .map(([d, q]) => ({ denominationCop: Number(d), qty: q }));
      this.result.set(await this.api.close(counts, this.notes().trim() || null));
      this.step.set(3);
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.sending.set(false);
    }
  }
}
