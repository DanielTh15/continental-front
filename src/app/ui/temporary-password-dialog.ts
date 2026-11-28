import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { Button } from './button';
import { DialogFrame } from './dialog-frame';

export interface TemporaryPasswordData {
  title: string;
  fullName: string;
  username: string;
  password: string;
}

/** Muestra la clave temporal UNA vez (no se puede volver a ver: solo generar otra). */
@Component({
  selector: 'app-temporary-password-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame
      [title]="data.title"
      subtitle="Entrégale estos datos. Al entrar, el sistema le pedirá crear su propia clave."
    >
      <dl class="grid gap-4">
        <div class="rounded-xl bg-surface-muted p-4">
          <dt class="text-sm text-muted">Persona</dt>
          <dd class="text-lg font-semibold">{{ data.fullName }}</dd>
        </div>
        <div class="rounded-xl bg-surface-muted p-4">
          <dt class="text-sm text-muted">Usuario</dt>
          <dd class="font-mono text-2xl font-bold">{{ data.username }}</dd>
        </div>
        <div class="rounded-xl border-2 border-primary bg-primary-soft p-4">
          <dt class="text-sm text-muted">Clave temporal</dt>
          <dd class="font-mono text-2xl font-bold break-all">{{ data.password }}</dd>
        </div>
      </dl>
      <p class="mt-4 text-sm text-muted">
        <span aria-hidden="true" class="font-bold">! </span>Por seguridad esta clave no se vuelve a
        mostrar. Si se pierde, genera una nueva.
      </p>
      <div actions class="contents">
        <button appButton variant="secondary" type="button" (click)="copy()">
          {{ copied() ? 'Copiado ✓' : 'Copiar usuario y clave' }}
        </button>
        <button appButton type="button" (click)="ref.close()">Listo</button>
      </div>
    </app-dialog-frame>
  `,
})
export class TemporaryPasswordDialog {
  protected readonly data = inject<TemporaryPasswordData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
  protected readonly copied = signal(false);

  protected async copy() {
    try {
      await navigator.clipboard.writeText(
        `Usuario: ${this.data.username}\nClave temporal: ${this.data.password}`,
      );
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }
}
