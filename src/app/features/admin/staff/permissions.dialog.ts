import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import { type PermissionCatalog, ROLE_LABEL, type StaffMember } from '../../../core/api/types';
import type { PermissionKey, PermissionMap } from '../../../core/auth/permissions';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';

export interface PermissionsDialogData {
  member: StaffMember;
  catalog: PermissionCatalog;
  /** PUT que guarda: /api/staff/:id/permissions o la del super administrador. */
  url: string;
}

const GROUPS: { key: 'dia' | 'admin'; title: string }[] = [
  { key: 'dia', title: 'Trabajo del día' },
  { key: 'admin', title: 'Administración' },
];

/**
 * Encender o apagar permisos a una persona: un interruptor grande por permiso, agrupados.
 * Muestra cuáles se apartan de lo que trae su rol y permite volver a los del rol.
 */
@Component({
  selector: 'app-permissions-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame
      [title]="'Permisos de ' + data.member.fullName"
      [subtitle]="roleLabel() + ' · enciende o apaga lo que puede hacer'"
    >
      @if (error(); as e) {
        <p class="mb-4 rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
          <span aria-hidden="true" class="font-bold">! </span>{{ e }}
        </p>
      }
      <div class="flex flex-col gap-6">
        @for (g of groups; track g.key) {
          <section [attr.aria-labelledby]="'permisos-' + g.key">
            <h3
              [id]="'permisos-' + g.key"
              class="mb-2 text-sm font-bold tracking-wide text-muted uppercase"
            >
              {{ g.title }}
            </h3>
            <ul class="flex flex-col gap-2">
              @for (p of byGroup()[g.key]; track p.key) {
                <li>
                  <button
                    type="button"
                    role="switch"
                    class="flex min-h-16 w-full items-center gap-4 rounded-xl border-2 px-4 py-3 text-left"
                    [class.border-primary]="value()[p.key]"
                    [class.bg-primary-soft]="value()[p.key]"
                    [class.border-line]="!value()[p.key]"
                    [attr.aria-checked]="value()[p.key]"
                    [attr.aria-describedby]="'permiso-ayuda-' + p.key"
                    [disabled]="saving()"
                    (click)="toggle(p.key)"
                  >
                    <span class="min-w-0 flex-1">
                      <span class="block text-base font-semibold">
                        {{ p.label }}
                        @if (value()[p.key] !== roleDefault(p.key)) {
                          <span
                            class="ms-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-text"
                            >cambiado</span
                          >
                        }
                      </span>
                      <span [id]="'permiso-ayuda-' + p.key" class="block text-sm text-muted">{{
                        p.hint
                      }}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      class="relative inline-flex h-9 w-16 shrink-0 items-center rounded-full border-2 transition-colors"
                      [class.bg-primary]="value()[p.key]"
                      [class.border-primary]="value()[p.key]"
                      [class.bg-surface-muted]="!value()[p.key]"
                      [class.border-line]="!value()[p.key]"
                    >
                      <span
                        class="absolute size-7 rounded-full bg-surface shadow transition-all"
                        [class.left-0.5]="!value()[p.key]"
                        [class.left-7.5]="value()[p.key]"
                      ></span>
                    </span>
                    <span class="w-10 shrink-0 text-sm font-semibold">{{
                      value()[p.key] ? 'Sí' : 'No'
                    }}</span>
                  </button>
                </li>
              }
            </ul>
          </section>
        }
        <p class="rounded-xl bg-surface-muted px-4 py-3 text-sm text-muted">
          «Usuarios» siempre es del administrador. Los cambios valen desde su próxima acción; el
          menú de la persona se actualiza al volver a abrir la app.
        </p>
      </div>
      <div actions class="contents">
        <button
          appButton
          variant="ghost"
          type="button"
          [disabled]="saving() || !differsFromRole()"
          (click)="resetToRole()"
        >
          Volver a los del rol
        </button>
        <button appButton variant="secondary" type="button" (click)="ref.close()">Cancelar</button>
        <button appButton type="button" [loading]="saving()" (click)="save()">
          Guardar permisos
        </button>
      </div>
    </app-dialog-frame>
  `,
})
export class PermissionsDialog {
  protected readonly data = inject<PermissionsDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<StaffMember>);
  private readonly http = inject(HttpClient);

  protected readonly groups = GROUPS;
  protected readonly value = signal<PermissionMap>({ ...this.data.member.permissions });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly roleLabel = computed(() => ROLE_LABEL[this.data.member.role]);
  private readonly defaults = computed(() => {
    const role = this.data.member.role;
    const list = role === 'SUPER_ADMIN' ? [] : (this.data.catalog.roleDefaults[role] ?? []);
    return new Set<PermissionKey>(list);
  });
  protected readonly byGroup = computed(() => ({
    dia: this.data.catalog.permissions.filter((p) => p.group === 'dia'),
    admin: this.data.catalog.permissions.filter((p) => p.group === 'admin'),
  }));
  protected readonly differsFromRole = computed(() =>
    this.data.catalog.permissions.some((p) => this.value()[p.key] !== this.roleDefault(p.key)),
  );

  protected roleDefault(key: PermissionKey): boolean {
    return this.defaults().has(key);
  }

  protected toggle(key: PermissionKey) {
    this.value.update((v) => ({ ...v, [key]: !v[key] }));
  }

  protected resetToRole() {
    const next = { ...this.value() };
    for (const p of this.data.catalog.permissions) next[p.key] = this.roleDefault(p.key);
    this.value.set(next);
  }

  protected async save() {
    this.saving.set(true);
    this.error.set(null);
    try {
      const body = this.differsFromRole() ? { permissions: this.value() } : { reset: true };
      const member = await firstValueFrom(this.http.put<StaffMember>(this.data.url, body));
      this.ref.close(member);
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
