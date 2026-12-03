import { Dialog } from '@angular/cdk/dialog';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import type { CreatedAdmin, TenantSummary } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { Button } from '../../ui/button';
import { DIALOG_CONFIG } from '../../ui/dialog-frame';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';
import { ReasonDialog, type ReasonDialogData } from '../../ui/reason-dialog';
import { StatusBadge } from '../../ui/status-badge';
import {
  TemporaryPasswordDialog,
  type TemporaryPasswordData,
} from '../../ui/temporary-password-dialog';
import { ToastService } from '../../ui/toast';
import { AddAdminDialog, type AddAdminData } from './add-admin.dialog';
import { CreateTenantDialog, type CreateTenantResult } from './create-tenant.dialog';

@Component({
  selector: 'app-tenants-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge, RouterLink],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Restaurantes"
        description="Crea restaurantes y sus administradores. Para revisar uno por dentro, entra en modo soporte (solo lectura)."
      >
        <button appButton type="button" (click)="create()">+ Restaurante</button>
      </app-page-header>

      @if (tenants.isLoading() && !tenants.hasValue()) {
        <p class="text-muted" role="status">Cargando restaurantes…</p>
      } @else if (tenants.error()) {
        <app-empty-state icon="!" title="No se pudo cargar la lista" [text]="errorText()">
          <button appButton variant="secondary" type="button" (click)="tenants.reload()">
            Reintentar
          </button>
        </app-empty-state>
      } @else if (tenants.hasValue() && tenants.value().length === 0) {
        <app-empty-state
          icon="🏪"
          title="Aún no hay restaurantes"
          text="Crea el primero con su administrador; él creará al resto del personal."
        >
          <button appButton type="button" (click)="create()">+ Restaurante</button>
        </app-empty-state>
      } @else if (tenants.hasValue()) {
        <ul class="grid gap-4 md:grid-cols-2">
          @for (t of tenants.value(); track t.id) {
            <li class="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <h2 class="truncate text-xl font-bold">{{ t.name }}</h2>
                  <p class="text-sm text-muted">
                    {{ t.legalName || 'Sin razón social' }}{{ t.nit ? ' · NIT ' + t.nit : '' }}
                  </p>
                </div>
                <app-status-badge
                  [tone]="t.isActive ? 'ok' : 'error'"
                  [label]="t.isActive ? 'Activo' : 'Desactivado'"
                />
              </div>
              <dl class="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <dt class="text-muted">Personal activo</dt>
                  <dd class="text-lg font-semibold">{{ t.activeUsers }}</dd>
                </div>
                <div>
                  <dt class="text-muted">Administradores</dt>
                  <dd>
                    @for (a of t.admins; track a.id) {
                      <span class="block"
                        >{{ a.fullName }} <span class="text-muted">({{ a.username }})</span>
                        @if (a.mustChangePassword) {
                          <span class="ml-1 text-warning">· clave temporal</span>
                        }
                      </span>
                    } @empty {
                      <span class="text-warning">Ninguno</span>
                    }
                  </dd>
                </div>
              </dl>
              <div class="flex flex-wrap gap-2">
                <button appButton type="button" [disabled]="!t.isActive" (click)="enterSupport(t)">
                  Entrar (solo lectura)
                </button>
                <a appButton variant="secondary" [routerLink]="['/super', t.id, 'usuarios']">
                  Usuarios y permisos
                </a>
                <button appButton variant="secondary" type="button" (click)="addAdmin(t)">
                  + Administrador
                </button>
                <button
                  appButton
                  [variant]="t.isActive ? 'ghost' : 'secondary'"
                  type="button"
                  (click)="toggle(t)"
                >
                  {{ t.isActive ? 'Desactivar' : 'Activar' }}
                </button>
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class TenantsPage {
  private readonly dialog = inject(Dialog);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  protected readonly tenants = httpResource<TenantSummary[]>(() => '/api/platform/tenants');
  protected errorText = () => toApiError(this.tenants.error()).message;

  protected create() {
    const ref = this.dialog.open<CreateTenantResult>(CreateTenantDialog, DIALOG_CONFIG);
    ref.closed.subscribe((r) => {
      if (!r) return;
      this.tenants.reload();
      this.showPassword(`Restaurante "${r.tenantName}" creado`, r.adminName, r.admin);
    });
  }

  protected addAdmin(t: TenantSummary) {
    const ref = this.dialog.open<{ fullName: string; admin: CreatedAdmin }, AddAdminData>(
      AddAdminDialog,
      {
        ...DIALOG_CONFIG,
        data: { tenantId: t.id, tenantName: t.name },
      },
    );
    ref.closed.subscribe((r) => {
      if (!r) return;
      this.tenants.reload();
      this.showPassword('Administrador creado', r.fullName, r.admin);
    });
  }

  private showPassword(title: string, fullName: string, admin: CreatedAdmin) {
    this.dialog.open<void, TemporaryPasswordData>(TemporaryPasswordDialog, {
      ...DIALOG_CONFIG,
      data: { title, fullName, username: admin.username, password: admin.temporaryPassword },
    });
  }

  protected toggle(t: TenantSummary) {
    const activate = !t.isActive;
    this.dialog
      .open<boolean, ReasonDialogData>(ReasonDialog, {
        ...DIALOG_CONFIG,
        data: {
          title: activate ? `Activar ${t.name}` : `Desactivar ${t.name}`,
          description: activate
            ? 'Su personal podrá volver a entrar.'
            : 'Nadie del restaurante podrá entrar ni operar (los que estén adentro quedan fuera al instante). No se borra ningún dato.',
          confirmLabel: activate ? 'Activar' : 'Desactivar',
          danger: !activate,
          action: (reason) =>
            firstValueFrom(
              this.http.patch<void>(`/api/platform/tenants/${t.id}`, {
                isActive: activate,
                reason,
              }),
            ),
        },
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.tenants.reload();
        this.toasts.show(activate ? `${t.name} quedó activo.` : `${t.name} quedó desactivado.`);
      });
  }

  protected enterSupport(t: TenantSummary) {
    this.dialog
      .open<boolean, ReasonDialogData>(ReasonDialog, {
        ...DIALOG_CONFIG,
        data: {
          title: `Revisar ${t.name}`,
          description:
            'Modo soporte: 60 minutos, solo lectura. La entrada y el motivo quedan en la auditoría del restaurante.',
          confirmLabel: 'Entrar (solo lectura)',
          action: async (reason) => {
            await firstValueFrom(
              this.http.post('/api/platform/support', { tenantId: t.id, reason }),
            );
            await this.auth.reload();
          },
        },
      })
      .closed.subscribe((ok) => {
        if (ok) void this.router.navigateByUrl('/admin');
      });
  }
}
