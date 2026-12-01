import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, Injectable, signal } from '@angular/core';
import { form, FormField, maxLength, required, submit, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../../core/api/api-error';
import type { PaymentMethod } from '../../../core/api/types';
import { PageEditor } from '../../../core/editing/page-editor';
import { formatBp, parseBp } from '../../../core/format/percent';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { EmptyState } from '../../../ui/empty-state';
import { Field, INPUT_CLASS } from '../../../ui/field';
import { MoveButtons } from '../../../ui/move-buttons';
import { PageHeader } from '../../../ui/page-header';
import { StatusBadge } from '../../../ui/status-badge';

// ---- Formulario ---------------------------------------------------------------------------------

export interface MethodDialogData {
  method?: PaymentMethod;
}

@Component({
  selector: 'app-method-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        [title]="data.method ? 'Editar ' + data.method.name : 'Nuevo medio de pago'"
        subtitle="La comisión se descuenta del neto en el cierre de caja."
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="medio-nombre" label="Nombre" [error]="err('name')">
            <input
              id="medio-nombre"
              [formField]="f.name"
              [class]="inputClass"
              aria-describedby="medio-nombre-ayuda"
              [attr.aria-invalid]="!!err('name')"
            />
          </app-field>
          <app-field
            inputId="medio-comision"
            label="Comisión (%)"
            hint="Lo que cobra el datáfono o la billetera. Ej.: 2,99"
            [error]="err('fee')"
          >
            <input
              id="medio-comision"
              inputmode="decimal"
              [formField]="f.fee"
              [class]="inputClass + ' tabular-nums'"
              aria-describedby="medio-comision-ayuda"
              [attr.aria-invalid]="!!err('fee')"
            />
          </app-field>
          @if (!data.method) {
            <label class="flex min-h-12 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                class="size-5 accent-primary"
                [checked]="model().isCash"
                (change)="setCash($any($event.target).checked)"
              />
              Es efectivo (se cuenta en el cierre de caja)
            </label>
          }
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">
            {{ data.method ? 'Guardar cambios' : 'Crear medio' }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class MethodDialog {
  protected readonly data = inject<MethodDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly model = signal({
    name: this.data.method?.name ?? '',
    fee: this.data.method ? formatBp(this.data.method.feeBp).replace(' %', '') : '0',
    isCash: false,
  });
  protected readonly f = form(this.model, (p) => {
    required(p.name, { message: 'Escribe el nombre del medio de pago' });
    maxLength(p.name, 40, { message: 'El nombre admite hasta 40 letras' });
    validate(p.fee, ({ value }) => {
      const bp = parseBp(value());
      if (bp === null) return { kind: 'comision', message: 'Escribe un porcentaje, ej.: 2,99' };
      if (bp > 5000) return { kind: 'comision', message: 'La comisión no puede pasar de 50 %' };
      return null;
    });
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);

  protected err(k: 'name' | 'fee'): string | null {
    const s = this.f[k]();
    if (s.touched() && s.errors()[0]) return s.errors()[0]!.message ?? null;
    return this.apiError()?.fieldErrors[k === 'fee' ? 'feeBp' : k] ?? null;
  }

  protected setCash(isCash: boolean) {
    this.model.update((m) => ({ ...m, isCash }));
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      const m = this.model();
      const name = m.name.trim();
      const feeBp = parseBp(m.fee)!;
      this.sending.set(true);
      this.apiError.set(null);
      try {
        const before = this.data.method;
        if (before) {
          const changes = {
            ...(name !== before.name ? { name } : {}),
            ...(feeBp !== before.feeBp ? { feeBp } : {}),
          };
          if (Object.keys(changes).length > 0)
            await firstValueFrom(this.http.patch(`/api/payment-methods/${before.id}`, changes));
          this.ref.close(Object.keys(changes).length > 0 ? `${name} guardado.` : '');
        } else {
          await firstValueFrom(
            this.http.post('/api/payment-methods', { name, feeBp, isCash: m.isCash }),
          );
          this.ref.close(`${name} creado.`);
        }
      } catch (e) {
        this.apiError.set(toApiError(e));
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }
}

// ---- Página ---------------------------------------------------------------------------------------

@Injectable()
export class PaymentMethodsEditor extends PageEditor {
  readonly resource = httpResource<PaymentMethod[]>(() => '/api/payment-methods');
  readonly methods = computed(() => (this.resource.hasValue() ? this.resource.value() : []));

  protected reload() {
    this.resource.reload();
  }
}

/** Administración → Medios de pago: los que ve la caja al cobrar, con su comisión. */
@Component({
  selector: 'app-payment-methods-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge, MoveButtons],
  providers: [PaymentMethodsEditor],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Medios de pago"
        description="Los que la caja ofrece al cobrar, en este orden (el 1 es la tecla 1)."
      >
        @if (!editor.readOnly()) {
          <button appButton type="button" (click)="edit()">+ Medio de pago</button>
        }
      </app-page-header>

      @if (editor.readOnly()) {
        <p class="rounded-xl border border-warning bg-warning-soft px-4 py-3" role="note">
          <span aria-hidden="true">👁 </span>Modo soporte: puedes ver, pero no cambiar nada.
        </p>
      }

      @if (editor.resource.isLoading() && !editor.resource.hasValue()) {
        <p class="text-muted" role="status">Cargando medios de pago…</p>
      } @else if (editor.resource.error() && !editor.resource.hasValue()) {
        <app-empty-state icon="!" title="No se pudieron cargar" [text]="errorText()">
          <button appButton variant="secondary" type="button" (click)="editor.resource.reload()">
            Reintentar
          </button>
        </app-empty-state>
      } @else {
        <ul class="flex flex-col gap-3">
          @for (m of editor.methods(); track m.id; let i = $index) {
            <li
              class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4 sm:flex-row sm:items-center sm:justify-between"
              [class.opacity-70]="!m.isActive"
            >
              <div>
                <p class="text-lg font-semibold">
                  <span class="text-muted tabular-nums">{{ i + 1 }}.</span> {{ m.name }}
                </p>
                <p class="text-sm text-muted">
                  {{ m.isCash ? 'Efectivo · se cuenta al cerrar' : 'Electrónico' }} · comisión
                  {{ fee(m.feeBp) }}
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                @if (!m.isActive) {
                  <app-status-badge tone="off" label="Desactivado" />
                }
                @if (!editor.readOnly()) {
                  <app-move-buttons
                    [index]="i"
                    [count]="ids().length"
                    [name]="m.name"
                    [busy]="editor.busy()"
                    (moved)="editor.reorder('/api/payment-methods/reorder', {}, ids(), i, $event)"
                  />
                  <button
                    appButton
                    variant="secondary"
                    type="button"
                    (click)="edit(m)"
                    [attr.aria-label]="'Editar ' + m.name"
                  >
                    Editar
                  </button>
                  <button
                    appButton
                    variant="ghost"
                    type="button"
                    [disabled]="editor.busy()"
                    (click)="toggle(m)"
                    [attr.aria-label]="(m.isActive ? 'Desactivar ' : 'Activar ') + m.name"
                  >
                    {{ m.isActive ? 'Desactivar' : 'Activar' }}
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
export class PaymentMethodsPage {
  protected readonly editor = inject(PaymentMethodsEditor);
  protected readonly ids = computed(() => this.editor.methods().map((m) => m.id));
  protected readonly fee = formatBp;
  protected errorText = () => toApiError(this.editor.resource.error()).message;

  protected edit(method?: PaymentMethod) {
    this.editor.open<MethodDialogData>(MethodDialog, { method });
  }

  protected toggle(m: PaymentMethod) {
    void this.editor.patch(
      `/api/payment-methods/${m.id}`,
      { isActive: !m.isActive },
      m.isActive ? `${m.name} desactivado.` : `${m.name} activado.`,
    );
  }
}
