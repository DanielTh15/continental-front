import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, minLength, pattern, required, submit } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../core/api/api-error';
import type { CreatedAdmin } from '../../core/api/types';
import { suggestUsername, USERNAME_PATTERN, USERNAME_RULE } from '../../core/format/username';
import { Button } from '../../ui/button';
import { DialogFrame } from '../../ui/dialog-frame';
import { Field, INPUT_CLASS } from '../../ui/field';

export interface AddAdminData {
  tenantId: string;
  tenantName: string;
}

@Component({
  selector: 'app-add-admin-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame title="Nuevo administrador" [subtitle]="data.tenantName">
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="adm-nombre" label="Nombre completo" [error]="err('fullName')">
            <input
              id="adm-nombre"
              [formField]="f.fullName"
              [class]="inputClass"
              (blur)="suggest()"
              aria-describedby="adm-nombre-ayuda"
              [attr.aria-invalid]="!!err('fullName')"
            />
          </app-field>
          <app-field
            inputId="adm-usuario"
            label="Usuario"
            [hint]="usernameRule"
            [error]="err('username')"
          >
            <input
              id="adm-usuario"
              [formField]="f.username"
              autocapitalize="none"
              spellcheck="false"
              [class]="inputClass"
              aria-describedby="adm-usuario-ayuda"
              [attr.aria-invalid]="!!err('username')"
            />
          </app-field>
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">Crear administrador</button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class AddAdminDialog {
  protected readonly data = inject<AddAdminData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<{ fullName: string; admin: CreatedAdmin }>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly usernameRule = USERNAME_RULE;
  protected readonly model = signal({ fullName: '', username: '' });
  protected readonly f = form(this.model, (p) => {
    required(p.fullName, { message: 'Escribe el nombre' });
    minLength(p.fullName, 2, { message: 'El nombre debe tener al menos 2 letras' });
    required(p.username, { message: 'Escribe el usuario' });
    pattern(p.username, USERNAME_PATTERN, { message: USERNAME_RULE });
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);

  protected err(name: 'fullName' | 'username'): string | null {
    const s = this.f[name]();
    if (s.touched() && s.errors()[0]) return s.errors()[0]!.message ?? null;
    return this.apiError()?.fieldErrors[name] ?? null;
  }

  protected suggest() {
    if (!this.model().username)
      this.model.update((v) => ({ ...v, username: suggestUsername(v.fullName) }));
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      this.sending.set(true);
      this.apiError.set(null);
      const m = this.model();
      try {
        const admin = await firstValueFrom(
          this.http.post<CreatedAdmin>(`/api/platform/tenants/${this.data.tenantId}/admins`, {
            username: m.username.trim().toLowerCase(),
            fullName: m.fullName.trim(),
          }),
        );
        this.ref.close({ fullName: m.fullName.trim(), admin });
      } catch (e) {
        this.apiError.set(toApiError(e));
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }
}
