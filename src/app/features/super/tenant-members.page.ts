import { Dialog } from '@angular/cdk/dialog';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import {
  type PermissionCatalog,
  ROLE_LABEL,
  type StaffMember,
  type TenantSummary,
} from '../../core/api/types';
import { Button } from '../../ui/button';
import { DIALOG_CONFIG } from '../../ui/dialog-frame';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';
import { StatusBadge } from '../../ui/status-badge';
import { ToastService } from '../../ui/toast';
import { PermissionsDialog, type PermissionsDialogData } from '../admin/staff/permissions.dialog';

/** El super administrador ve a todas las personas de un restaurante y les cambia los permisos. */
@Component({
  selector: 'app-tenant-members-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge, RouterLink],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        [title]="'Usuarios y permisos' + (tenantName() ? ' · ' + tenantName() : '')"
        description="Enciende o apaga lo que puede hacer cada persona, también los administradores."
      >
        <a appButton variant="secondary" routerLink="/super">← Restaurantes</a>
      </app-page-header>

      @if (members.isLoading() && !members.hasValue()) {
        <p class="text-muted" role="status">Cargando personas…</p>
      } @else if (members.error()) {
        <app-empty-state icon="!" title="No se pudo cargar el personal" [text]="errorText()">
          <button appButton variant="secondary" type="button" (click)="members.reload()">
            Reintentar
          </button>
        </app-empty-state>
      } @else if (members.hasValue()) {
        <ul class="flex flex-col gap-3">
          @for (m of members.value(); track m.id) {
            <li
              class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              [class.opacity-70]="!m.isActive"
            >
              <div class="min-w-0">
                <p class="text-lg font-semibold">{{ m.fullName }}</p>
                <p class="text-sm text-muted">{{ m.username }} · {{ roleLabel(m) }}</p>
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
                }
                <button
                  appButton
                  type="button"
                  [disabled]="!catalog.hasValue()"
                  (click)="edit(m)"
                  [attr.aria-label]="'Permisos de ' + m.fullName"
                >
                  Permisos
                </button>
              </div>
            </li>
          } @empty {
            <app-empty-state icon="👥" title="Este restaurante aún no tiene personal" text="" />
          }
        </ul>
      }
    </div>
  `,
})
export class TenantMembersPage {
  /** :id de la ruta. */
  readonly id = input.required<string>();
  private readonly dialog = inject(Dialog);
  private readonly toasts = inject(ToastService);

  protected readonly members = httpResource<StaffMember[]>(
    () => `/api/platform/tenants/${this.id()}/members`,
  );
  protected readonly catalog = httpResource<PermissionCatalog>(() => '/api/platform/permissions');
  private readonly tenants = httpResource<TenantSummary[]>(() => '/api/platform/tenants');
  protected readonly tenantName = computed(
    () =>
      (this.tenants.hasValue() && this.tenants.value().find((t) => t.id === this.id())?.name) || '',
  );
  protected errorText = () => toApiError(this.members.error()).message;
  protected roleLabel = (m: StaffMember) => ROLE_LABEL[m.role];

  protected summary(m: StaffMember): string {
    const labels = this.catalog.hasValue()
      ? this.catalog
          .value()
          .permissions.filter((p) => m.permissions[p.key])
          .map((p) => p.label)
      : [];
    if (m.role === 'ADMIN') labels.push('Usuarios');
    return labels.length ? labels.join(', ') : 'nada todavía';
  }

  protected edit(member: StaffMember) {
    if (!this.catalog.hasValue()) return;
    this.dialog
      .open<StaffMember, PermissionsDialogData>(PermissionsDialog, {
        ...DIALOG_CONFIG,
        data: {
          member,
          catalog: this.catalog.value(),
          url: `/api/platform/tenants/${this.id()}/members/${member.id}/permissions`,
        },
      })
      .closed.subscribe((m) => {
        if (!m) return;
        this.members.reload();
        this.toasts.show(`Permisos guardados para ${m.fullName}.`);
      });
  }
}
