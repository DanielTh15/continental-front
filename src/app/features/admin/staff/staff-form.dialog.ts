import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, minLength, pattern, required, submit } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../../core/api/api-error';
import type { StaffMember, StaffRole } from '../../../core/api/types';
import { suggestUsername, USERNAME_PATTERN, USERNAME_RULE } from '../../../core/format/username';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { Field, INPUT_CLASS } from '../../../ui/field';

export const ROLE_OPTIONS: { value: StaffRole; label: string; text: string }[] = [
  { value: 'MESERO', label: 'Mesero', text: 'Toma pedidos en sus mesas desde el celular.' },
  { value: 'CAJERO', label: 'Cajero', text: 'Abre y cierra la caja, cobra y registra gastos.' },
  { value: 'COCINA', label: 'Cocina', text: 'Ve las comandas en la pantalla de cocina.' },
];

export type StaffFormData = { mode: 'create' } | { mode: 'edit'; member: StaffMember };
export type StaffFormResult =
  | { mode: 'create'; member: StaffMember; temporaryPassword: string }
  | { mode: 'edit'; member: StaffMember };

@Component({
  selector: 'app-staff-form-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        [title]="editing() ? 'Editar persona' : 'Nueva persona'"
        [subtitle]="
          editing()
            ? '@' + username()
            : 'Se crea con una clave temporal que debe cambiar al entrar.'
        "
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="persona-nombre" label="Nombre completo" [error]="err('fullName')">
            <input
              id="persona-nombre"
              [formField]="f.fullName"
              [class]="inputClass"
              (blur)="suggest()"
              aria-describedby="persona-nombre-ayuda"
              [attr.aria-invalid]="!!err('fullName')"
            />
          </app-field>
          @if (!editing()) {
            <app-field
              inputId="persona-usuario"
              label="Usuario"
              [hint]="usernameRule"
              [error]="err('username')"
            >
              <input
                id="persona-usuario"
                [formField]="f.username"
                autocapitalize="none"
                spellcheck="false"
                [class]="inputClass"
                aria-describedby="persona-usuario-ayuda"
                [attr.aria-invalid]="!!err('username')"
              />
            </app-field>
          }
          <fieldset class="flex flex-col gap-2">
            <legend class="mb-1 text-sm font-semibold">Rol</legend>
            @for (r of roles; track r.value) {
              <label
                class="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border-2 px-4 py-3"
                [class.border-primary]="model().role === r.value"
                [class.bg-primary-soft]="model().role === r.value"
                [class.border-line]="model().role !== r.value"
              >
                <input
                  type="radio"
                  name="rol"
                  class="mt-1 size-5 accent-primary"
                  [value]="r.value"
                  [checked]="model().role === r.value"
                  (change)="setRole(r.value)"
                />
                <span
                  ><span class="block font-semibold">{{ r.label }}</span
                  ><span class="text-sm text-muted">{{ r.text }}</span></span
                >
              </label>
            }
          </fieldset>
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">
            {{ editing() ? 'Guardar cambios' : 'Crear persona' }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class StaffFormDialog {
  protected readonly data = inject<StaffFormData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<StaffFormResult>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly usernameRule = USERNAME_RULE;
  protected readonly roles = ROLE_OPTIONS;

  protected readonly editing = computed(() => this.data.mode === 'edit');
  protected readonly username = computed(() =>
    this.data.mode === 'edit' ? this.data.member.username : '',
  );
  protected readonly model = signal<{ fullName: string; username: string; role: StaffRole }>(
    this.data.mode === 'edit'
      ? {
          fullName: this.data.member.fullName,
          username: this.data.member.username,
          role: this.data.member.role as StaffRole,
        }
      : { fullName: '', username: '', role: 'MESERO' },
  );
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

  protected setRole(role: StaffRole) {
    this.model.update((m) => ({ ...m, role }));
  }

  protected suggest() {
    if (!this.editing() && !this.model().username)
      this.model.update((v) => ({ ...v, username: suggestUsername(v.fullName) }));
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      this.sending.set(true);
      this.apiError.set(null);
      const m = this.model();
      try {
        if (this.data.mode === 'edit') {
          const before = this.data.member;
          const changes = {
            ...(m.fullName.trim() !== before.fullName ? { fullName: m.fullName.trim() } : {}),
            ...(m.role !== before.role ? { role: m.role } : {}),
          };
          if (Object.keys(changes).length === 0) {
            this.ref.close();
            return undefined;
          }
          const member = await firstValueFrom(
            this.http.patch<StaffMember>(`/api/staff/${before.id}`, changes),
          );
          this.ref.close({ mode: 'edit', member });
        } else {
          const res = await firstValueFrom(
            this.http.post<{ member: StaffMember; temporaryPassword: string }>('/api/staff', {
              fullName: m.fullName.trim(),
              username: m.username.trim().toLowerCase(),
              role: m.role,
            }),
          );
          this.ref.close({ mode: 'create', ...res });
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
