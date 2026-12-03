import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import { type PermissionCatalog, ROLE_LABEL, type StaffMember } from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { Button } from '../../../ui/button';
import { ConfirmDialog, type ConfirmDialogData } from '../../../ui/confirm-dialog';
import { DIALOG_CONFIG } from '../../../ui/dialog-frame';
import { EmptyState } from '../../../ui/empty-state';
import { PageHeader } from '../../../ui/page-header';
import { StatusBadge } from '../../../ui/status-badge';
import {
  TemporaryPasswordDialog,
  type TemporaryPasswordData,
} from '../../../ui/temporary-password-dialog';
import { ToastService } from '../../../ui/toast';
import { type StaffFormData, StaffFormDialog, type StaffFormResult } from './staff-form.dialog';
import { PermissionsDialog, type PermissionsDialogData } from './permissions.dialog';

@Component({
  selector: 'app-staff-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge, DatePipe],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Usuarios"
        description="Las personas que trabajan en tu restaurante, su rol y lo que puede hacer cada una."
      >
        @if (!readOnly()) {
          <button appButton type="button" (click)="create()">+ Persona</button>
        }
      </app-page-header>

      @if (readOnly()) {
        <p class="rounded-xl border border-warning bg-warning-soft px-4 py-3" role="note">
          <span aria-hidden="true">👁 </span>Modo soporte: puedes ver, pero no cambiar nada.
        </p>
      }

      @if (staff.isLoading() && !staff.hasValue()) {
        <p class="text-muted" role="status">Cargando personal…</p>
      } @else if (staff.error()) {
        <app-empty-state icon="!" title="No se pudo cargar el personal" [text]="errorText()">
          <button appButton variant="secondary" type="button" (click)="staff.reload()">
            Reintentar
          </button>
        </app-empty-state>
      } @else if (staff.hasValue()) {
        @if (others().length === 0) {
          <app-empty-state
            icon="👥"
            title="Aún no hay personal"
            text="Crea a tus cajeros, meseros y cocina. Cada uno recibe una clave temporal."
          >
            @if (!readOnly()) {
              <button appButton type="button" (click)="create()">+ Persona</button>
            }
          </app-empty-state>
        }
        <ul class="flex flex-col gap-3">
          @for (m of staff.value(); track m.id) {
            <li
              class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              [class.opacity-70]="!m.isActive"
            >
              <div class="min-w-0">
                <p class="text-lg font-semibold">
                  {{ m.fullName }}
                  @if (m.id === myId()) {
                    <span class="text-sm text-muted">(tú)</span>
                  }
                </p>
                <p class="text-sm text-muted">
                  {{ m.username }} · {{ roleLabel(m) }} ·
                  {{
                    m.lastLoginAt
                      ? 'último ingreso ' + (m.lastLoginAt | date: 'd MMM, h:mm a')
                      : 'nunca ha entrado'
                  }}
                </p>
                <p class="mt-1 text-sm">
                  <span class="font-semibold">Puede:</span> {{ summary(m) }}
                  @if (m.customized.length) {
                    <span
                      class="ms-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold"
                      >{{ m.customized.length }} cambiado{{
                        m.customized.length === 1 ? '' : 's'
                      }}</span
                    >
                  }
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                @if (!m.isActive) {
                  <app-status-badge tone="error" label="Desactivado" />
                } @else if (m.mustChangePassword) {
                  <app-status-badge tone="pending" label="Clave temporal" />
                } @else {
                  <app-status-badge tone="ok" label="Activo" />
                }
                @if (canManage(m)) {
                  <button
                    appButton
                    type="button"
                    (click)="permissions(m)"
                    [disabled]="!catalog.hasValue()"
                    [attr.aria-label]="'Permisos de ' + m.fullName"
                  >
                    Permisos
                  </button>
                  <button
                    appButton
                    variant="secondary"
                    type="button"
                    (click)="edit(m)"
                    [attr.aria-label]="'Editar a ' + m.fullName"
                  >
                    Editar
                  </button>
                  <button
                    appButton
                    variant="ghost"
                    type="button"
                    (click)="resetPassword(m)"
                    [attr.aria-label]="'Nueva clave para ' + m.fullName"
                  >
                    Nueva clave
                  </button>
                  <button
                    appButton
                    [variant]="m.isActive ? 'ghost' : 'secondary'"
                    type="button"
                    (click)="toggle(m)"
                  >
                    {{ m.isActive ? 'Desactivar' : 'Reactivar' }}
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
export class StaffPage {
  private readonly dialog = inject(Dialog);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStore);
  private readonly toasts = inject(ToastService);

  protected readonly staff = httpResource<StaffMember[]>(() => '/api/staff');
  protected readonly catalog = httpResource<PermissionCatalog>(() =>
    this.readOnly() ? undefined : '/api/staff/permissions',
  );
  protected readonly readOnly = this.auth.readOnly;
  protected readonly myId = computed(() => this.auth.user()?.id);
  protected readonly others = computed(() =>
    this.staff.hasValue() ? this.staff.value().filter((m) => m.role !== 'ADMIN') : [],
  );
  protected errorText = () => toApiError(this.staff.error()).message;
  protected roleLabel = (m: StaffMember) => ROLE_LABEL[m.role];

  /** A sí mismo y a los administradores no se les gestiona aquí (eso lo hace la plataforma). */
  protected canManage(m: StaffMember) {
    return !this.readOnly() && m.role !== 'ADMIN' && m.id !== this.myId();
  }

  /** «Mesas y pedidos, Reservas…» con los nombres del catálogo. */
  protected summary(m: StaffMember): string {
    const labels = this.catalog.hasValue()
      ? this.catalog
          .value()
          .permissions.filter((p) => m.permissions[p.key])
          .map((p) => p.label)
      : Object.entries(m.permissions)
          .filter(([, on]) => on)
          .map(([k]) => k);
    if (m.role === 'ADMIN') labels.push('Usuarios');
    return labels.length ? labels.join(', ') : 'nada todavía';
  }

  protected permissions(member: StaffMember) {
    if (!this.catalog.hasValue()) return;
    this.dialog
      .open<StaffMember, PermissionsDialogData>(PermissionsDialog, {
        ...DIALOG_CONFIG,
        data: {
          member,
          catalog: this.catalog.value(),
          url: `/api/staff/${member.id}/permissions`,
        },
      })
      .closed.subscribe((m) => {
        if (!m) return;
        this.staff.reload();
        this.toasts.show(`Permisos guardados para ${m.fullName}.`);
      });
  }

  protected create() {
    this.openForm({ mode: 'create' });
  }

  protected edit(member: StaffMember) {
    this.openForm({ mode: 'edit', member });
  }

  private openForm(data: StaffFormData) {
    this.dialog
      .open<StaffFormResult, StaffFormData>(StaffFormDialog, { ...DIALOG_CONFIG, data })
      .closed.subscribe((r) => {
        if (!r) return;
        this.staff.reload();
        if (r.mode === 'create') {
          this.showPassword('Persona creada', r.member, r.temporaryPassword);
        } else {
          this.toasts.show(`Cambios guardados para ${r.member.fullName}.`);
        }
      });
  }

  protected toggle(m: StaffMember) {
    const activate = !m.isActive;
    this.confirm({
      title: activate ? `Reactivar a ${m.fullName}` : `Desactivar a ${m.fullName}`,
      description: activate
        ? 'Podrá volver a entrar con su clave.'
        : 'No podrá entrar hasta que la reactives. Si tiene una sesión abierta, se cierra al instante.',
      confirmLabel: activate ? 'Reactivar' : 'Desactivar',
      danger: !activate,
      action: () => firstValueFrom(this.http.patch(`/api/staff/${m.id}`, { isActive: activate })),
    }).subscribe((r) => {
      if (!r) return;
      this.staff.reload();
      this.toasts.show(
        activate ? `${m.fullName} puede volver a entrar.` : `${m.fullName} quedó desactivado.`,
      );
    });
  }

  protected resetPassword(m: StaffMember) {
    this.confirm({
      title: `Clave nueva para ${m.fullName}`,
      description:
        'Se genera una clave temporal. La actual deja de servir y sus sesiones abiertas se cierran.',
      confirmLabel: 'Generar clave nueva',
      action: () =>
        firstValueFrom(
          this.http.post<{ temporaryPassword: string }>(`/api/staff/${m.id}/reset-password`, {}),
        ),
    }).subscribe((r) => {
      if (!r) return;
      this.staff.reload();
      this.showPassword(
        'Clave nueva',
        m,
        (r.result as { temporaryPassword: string }).temporaryPassword,
      );
    });
  }

  private confirm(data: ConfirmDialogData) {
    return this.dialog.open<{ result: unknown }, ConfirmDialogData>(ConfirmDialog, {
      ...DIALOG_CONFIG,
      data,
    }).closed;
  }

  private showPassword(title: string, m: StaffMember, password: string) {
    this.dialog.open<void, TemporaryPasswordData>(TemporaryPasswordDialog, {
      ...DIALOG_CONFIG,
      data: { title, fullName: m.fullName, username: m.username, password },
    });
  }
}
