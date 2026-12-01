import { Component, inject, signal } from '@angular/core';
import { toApiError } from '../../../core/api/api-error';
import type { ShiftReport, ShiftSummary } from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { formatCop } from '../../../core/format/money';
import { printLines } from '../../../core/print/print';
import { Button } from '../../../ui/button';
import { EmptyState } from '../../../ui/empty-state';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { StatusBadge, type StatusTone } from '../../../ui/status-badge';
import { ToastService } from '../../../ui/toast';
import { CashApi } from '../../cash/cash.api';
import { reportLines } from '../../cash/receipts';

const STATUS: Record<ShiftSummary['status'], { label: string; tone: StatusTone }> = {
  OPEN: { label: 'Abierto', tone: 'ok' },
  PENDIENTE_APROBACION: { label: 'Por aprobar', tone: 'pending' },
  CLOSED: { label: 'Cerrado', tone: 'off' },
};

/** Administración → Caja: turnos, aprobar cierres con diferencia, informes X/Z y el PIN. */
@Component({
  selector: 'app-cash-admin-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Caja: turnos e informes"
        description="Revisa cada cierre, aprueba los que no cuadran e imprime el informe X o Z."
      />

      <form
        class="flex flex-wrap items-end gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
        (submit)="savePin($event)"
        novalidate
      >
        <div>
          <label for="pin" class="mb-1 block font-semibold">Mi PIN de autorización</label>
          <input
            id="pin"
            type="password"
            inputmode="numeric"
            autocomplete="new-password"
            maxlength="6"
            aria-describedby="pin-ayuda"
            [class]="inputClass"
            [value]="pin()"
            (input)="pin.set($any($event.target).value)"
          />
          <p id="pin-ayuda" class="mt-1 text-sm text-muted">
            4 a 6 números. El cajero lo pide para anular un pago.
          </p>
        </div>
        <button appButton type="submit" [loading]="busy() === 'pin'">Guardar PIN</button>
      </form>

      @if (shifts().length === 0) {
        <app-empty-state
          icon="💵"
          title="Sin turnos"
          text="Cuando la caja abra un turno sale aquí."
        />
      } @else {
        <ul class="flex flex-col gap-3">
          @for (s of shifts(); track s.id) {
            <li class="flex flex-col gap-2 rounded-2xl border-2 border-line bg-surface p-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-lg font-bold">
                  Turno #{{ s.number }}
                  <span class="text-sm font-normal text-muted"
                    >· {{ s.openedBy }} · {{ when(s.openedAt) }}</span
                  >
                </p>
                <app-status-badge [tone]="status(s).tone" [label]="status(s).label" />
              </div>
              @if (s.countedCashCop !== null) {
                <p class="tabular-nums">
                  Esperado {{ money(s.expectedCashCop ?? 0) }} · Contado
                  {{ money(s.countedCashCop) }} ·
                  <b>Diferencia {{ diff(s.differenceCop ?? 0) }}</b>
                </p>
              }
              <div class="flex flex-wrap gap-2">
                <button
                  appButton
                  variant="secondary"
                  type="button"
                  [loading]="busy() === 'r' + s.id"
                  (click)="print(s)"
                >
                  Imprimir informe {{ s.status === 'OPEN' ? 'X' : 'Z' }}
                </button>
                @if (s.status === 'PENDIENTE_APROBACION') {
                  <input
                    [attr.aria-label]="'Nota de aprobación del turno ' + s.number"
                    placeholder="Nota (obligatoria si cerraste tú)"
                    [class]="inputClass + ' max-w-xs'"
                    (input)="setNote(s.id, $any($event.target).value)"
                  />
                  <button
                    appButton
                    type="button"
                    [loading]="busy() === 'a' + s.id"
                    (click)="approve(s)"
                  >
                    Aprobar cierre
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class CashAdminPage {
  private readonly api = inject(CashApi);
  private readonly auth = inject(AuthStore);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;
  protected readonly shifts = signal<ShiftSummary[]>([]);
  protected readonly busy = signal<string | null>(null);
  protected readonly pin = signal('');
  private readonly notes: Record<string, string> = {};
  protected readonly status = (s: ShiftSummary) => STATUS[s.status];

  constructor() {
    void this.load();
  }

  async load() {
    try {
      this.shifts.set((await this.api.shifts()).shifts);
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    }
  }

  protected when(iso: string) {
    return new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
  }

  protected diff(v: number) {
    return `${v > 0 ? '+' : ''}${formatCop(v)}`;
  }

  protected setNote(id: string, v: string) {
    this.notes[id] = v;
  }

  protected async approve(s: ShiftSummary) {
    await this.act('a' + s.id, async () => {
      await this.api.approve(s.id, this.notes[s.id]?.trim() || null);
      this.toast.show(`Turno #${s.number} aprobado`);
      await this.load();
    });
  }

  protected async print(s: ShiftSummary) {
    await this.act('r' + s.id, async () => {
      const r: ShiftReport = await this.api.report(s.id);
      printLines(reportLines(r, this.auth.session()?.tenant?.name ?? 'Restaurante'));
    });
  }

  protected async savePin(event: Event) {
    event.preventDefault();
    await this.act('pin', async () => {
      await this.api.setPin(this.pin().trim());
      this.pin.set('');
      this.toast.show('PIN guardado');
    });
  }

  private async act(key: string, fn: () => Promise<void>) {
    this.busy.set(key);
    try {
      await fn();
    } catch (e) {
      const err = toApiError(e);
      this.toast.show(Object.values(err.fieldErrors)[0] ?? err.message, 'error');
    } finally {
      this.busy.set(null);
    }
  }
}
