import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { toApiError } from '../core/api/api-error';
import { Button } from './button';
import { DialogFrame } from './dialog-frame';

export interface ConfirmDialogData<T = unknown> {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  /** Hace la acción; si falla, el error se muestra en el diálogo. Su resultado se devuelve al cerrar. */
  action: () => Promise<T>;
}

/** Confirmar algo importante, diciendo qué va a pasar. */
@Component({
  selector: 'app-confirm-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame [title]="data.title">
      <p>{{ data.description }}</p>
      @if (error()) {
        <p class="mt-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
          <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
        </p>
      }
      <div actions class="contents">
        <button appButton variant="secondary" type="button" (click)="ref.close()">Cancelar</button>
        <button
          appButton
          [variant]="data.danger ? 'danger' : 'primary'"
          type="button"
          [loading]="sending()"
          (click)="confirm()"
        >
          {{ data.confirmLabel }}
        </button>
      </div>
    </app-dialog-frame>
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<{ result: unknown }>);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async confirm() {
    this.sending.set(true);
    this.error.set(null);
    try {
      const result = await this.data.action();
      this.ref.close({ result });
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.sending.set(false);
    }
  }
}
