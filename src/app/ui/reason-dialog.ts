import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, minLength, required, submit } from '@angular/forms/signals';
import { toApiError } from '../core/api/api-error';
import { Button } from './button';
import { DialogFrame } from './dialog-frame';
import { Field, INPUT_CLASS } from './field';

export interface ReasonDialogData {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  /** Hace la acción con el motivo escrito; si falla, el error se muestra en el diálogo. */
  action: (reason: string) => Promise<void>;
}

/** Confirmar una acción que exige motivo (desactivar, entrar en soporte...). */
@Component({
  selector: 'app-reason-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame [title]="data.title" [subtitle]="data.description">
        @if (error()) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
          </p>
        }
        <app-field
          inputId="motivo"
          label="Motivo"
          hint="Queda en la auditoría. Mínimo 5 letras."
          [error]="reasonError()"
        >
          <textarea
            id="motivo"
            rows="3"
            [formField]="f.reason"
            [class]="inputClass + ' py-3'"
            aria-describedby="motivo-ayuda"
            [attr.aria-invalid]="!!reasonError()"
          ></textarea>
        </app-field>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button
            appButton
            [variant]="data.danger ? 'danger' : 'primary'"
            type="submit"
            [loading]="sending()"
          >
            {{ data.confirmLabel }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class ReasonDialog {
  protected readonly data = inject<ReasonDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<boolean>);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly model = signal({ reason: '' });
  protected readonly f = form(this.model, (p) => {
    required(p.reason, { message: 'Escribe el motivo' });
    minLength(p.reason, 5, { message: 'Escribe el motivo (mínimo 5 letras)' });
  });
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected reasonError() {
    const s = this.f.reason();
    return s.touched() ? (s.errors()[0]?.message ?? null) : null;
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      this.sending.set(true);
      this.error.set(null);
      try {
        await this.data.action(this.model().reason.trim());
        this.ref.close(true);
      } catch (e) {
        this.error.set(toApiError(e).message);
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }
}
