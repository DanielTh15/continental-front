import { DialogRef } from '@angular/cdk/dialog';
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

export interface CreateTenantResult {
  tenantName: string;
  adminName: string;
  admin: CreatedAdmin;
}

@Component({
  selector: 'app-create-tenant-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        title="Nuevo restaurante"
        subtitle="Se crea con su sede, su configuración y su primer administrador."
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="nombre" label="Nombre del restaurante" [error]="err('name')">
            <input
              id="nombre"
              [formField]="f.name"
              [class]="inputClass"
              aria-describedby="nombre-ayuda"
              [attr.aria-invalid]="!!err('name')"
            />
          </app-field>
          <div class="grid gap-4 sm:grid-cols-2">
            <app-field inputId="razon" label="Razón social (opcional)" [error]="err('legalName')">
              <input
                id="razon"
                [formField]="f.legalName"
                [class]="inputClass"
                aria-describedby="razon-ayuda"
              />
            </app-field>
            <app-field
              inputId="nit"
              label="NIT (opcional)"
              hint="Solo números, ej. 901234567-1"
              [error]="err('nit')"
            >
              <input
                id="nit"
                [formField]="f.nit"
                inputmode="numeric"
                [class]="inputClass"
                aria-describedby="nit-ayuda"
                [attr.aria-invalid]="!!err('nit')"
              />
            </app-field>
          </div>
          <fieldset class="flex flex-col gap-4 rounded-xl border border-line p-4">
            <legend class="px-1 font-semibold">Administrador del restaurante</legend>
            <app-field
              inputId="admin-nombre"
              label="Nombre completo"
              [error]="err('adminName', 'admin.fullName')"
            >
              <input
                id="admin-nombre"
                [formField]="f.adminName"
                [class]="inputClass"
                (blur)="suggest()"
                aria-describedby="admin-nombre-ayuda"
                [attr.aria-invalid]="!!err('adminName', 'admin.fullName')"
              />
            </app-field>
            <app-field
              inputId="admin-usuario"
              label="Usuario"
              [hint]="usernameRule"
              [error]="err('adminUser', 'admin.username')"
            >
              <input
                id="admin-usuario"
                [formField]="f.adminUser"
                autocapitalize="none"
                spellcheck="false"
                [class]="inputClass"
                aria-describedby="admin-usuario-ayuda"
                [attr.aria-invalid]="!!err('adminUser', 'admin.username')"
              />
            </app-field>
            <p class="text-sm text-muted">
              El sistema genera una clave temporal y te la muestra una sola vez.
            </p>
          </fieldset>
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">Crear restaurante</button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class CreateTenantDialog {
  protected readonly ref = inject(DialogRef<CreateTenantResult>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly usernameRule = USERNAME_RULE;

  protected readonly model = signal({
    name: '',
    legalName: '',
    nit: '',
    adminName: '',
    adminUser: '',
  });
  protected readonly f = form(this.model, (p) => {
    required(p.name, { message: 'Escribe el nombre del restaurante' });
    minLength(p.name, 2, { message: 'El nombre debe tener al menos 2 letras' });
    pattern(p.nit, /^$|^[0-9]{5,12}(-[0-9])?$/, {
      message: 'El NIT debe tener solo números (y el dígito de verificación con guion)',
    });
    required(p.adminName, { message: 'Escribe el nombre del administrador' });
    minLength(p.adminName, 2, { message: 'El nombre debe tener al menos 2 letras' });
    required(p.adminUser, { message: 'Escribe el usuario' });
    pattern(p.adminUser, USERNAME_PATTERN, { message: USERNAME_RULE });
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);

  /** Error del campo: el de la validación local o el que devolvió la API para ese campo. */
  protected err(name: keyof ReturnType<typeof this.model>, apiField?: string): string | null {
    const s = this.f[name]();
    if (s.touched() && s.errors()[0]) return s.errors()[0]!.message ?? null;
    return this.apiError()?.fieldErrors[apiField ?? name] ?? null;
  }

  protected suggest() {
    const m = this.model();
    if (!m.adminUser && m.adminName)
      this.model.update((v) => ({ ...v, adminUser: suggestUsername(v.adminName) }));
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      this.sending.set(true);
      this.apiError.set(null);
      const m = this.model();
      try {
        const res = await firstValueFrom(
          this.http.post<{ tenantId: string; admin: CreatedAdmin }>('/api/platform/tenants', {
            name: m.name.trim(),
            ...(m.legalName.trim() ? { legalName: m.legalName.trim() } : {}),
            ...(m.nit.trim() ? { nit: m.nit.trim() } : {}),
            admin: { username: m.adminUser.trim().toLowerCase(), fullName: m.adminName.trim() },
          }),
        );
        this.ref.close({
          tenantName: m.name.trim(),
          adminName: m.adminName.trim(),
          admin: res.admin,
        });
      } catch (e) {
        this.apiError.set(toApiError(e));
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }
}
