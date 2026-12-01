import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, firstValueFrom } from 'rxjs';
import { toApiError } from '../core/api/api-error';
import { type DisplayRole, ROLE_LABEL } from '../core/api/types';
import { AuthStore } from '../core/auth/auth.store';
import { OutboxService } from '../core/offline/outbox.service';
import { RealtimeService } from '../core/realtime/realtime.service';
import { type ThemeMode, ThemeService } from '../core/theme/theme.service';
import { BrandStripe } from '../ui/brand-stripe';
import { Button } from '../ui/button';
import { ToastService } from '../ui/toast';

interface NavItem {
  label: string;
  path: string;
  exact?: boolean;
}

const MODE_LABEL: Record<'auto' | ThemeMode, string> = {
  auto: 'Tema del restaurante',
  system: 'Según el dispositivo',
  light: 'Claro',
  dark: 'Oscuro',
};

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Button, BrandStripe],
  template: `
    <a
      href="#contenido"
      class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
      >Saltar al contenido</a
    >

    @if (support(); as s) {
      <div
        class="flex flex-col gap-2 border-b-2 border-warning bg-warning-soft px-4 py-2 sm:flex-row sm:items-center sm:justify-between"
        role="status"
      >
        <p>
          <span aria-hidden="true" class="font-bold">👁 </span>
          <strong>Modo soporte · {{ s.tenantName }}</strong> · solo lectura · quedan
          {{ minutesLeft() }} min
        </p>
        <button
          appButton
          variant="secondary"
          type="button"
          [loading]="leaving()"
          (click)="leaveSupport()"
        >
          Salir del modo soporte
        </button>
      </div>
    }

    <header class="border-b border-line bg-surface">
      <app-brand-stripe />
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div class="min-w-0">
          <p class="truncate text-lg font-bold">{{ place() }}</p>
          <p class="truncate text-sm text-muted">{{ auth.user()?.fullName }} · {{ roleLabel() }}</p>
        </div>
        <div class="flex items-center gap-2">
          <button
            appButton
            variant="ghost"
            type="button"
            (click)="cycleMode()"
            [attr.aria-label]="'Modo de pantalla: ' + modeLabel() + '. Cambiar'"
          >
            <span aria-hidden="true">{{ theme.resolved() === 'dark' ? '☾' : '☀' }}</span>
            <span class="hidden sm:inline">{{ modeLabel() }}</span>
          </button>
          <a appButton variant="ghost" routerLink="/cambiar-clave">Mi clave</a>
          <button appButton variant="secondary" type="button" (click)="auth.logout()">Salir</button>
        </div>
      </div>
      @if (nav().length > 1) {
        <!-- En el celular las secciones van en un menú que se abre: así ninguna queda escondida. -->
        <div class="mx-auto max-w-6xl px-4 pb-3 md:hidden">
          <button
            appButton
            variant="secondary"
            type="button"
            class="w-full"
            aria-controls="secciones"
            [attr.aria-expanded]="menuOpen()"
            (click)="menuOpen.set(!menuOpen())"
          >
            {{ menuOpen() ? 'Cerrar menú' : 'Menú: ' + nav().length + ' secciones' }}
            <span aria-hidden="true">{{ menuOpen() ? '▴' : '▾' }}</span>
          </button>
        </div>
        <nav
          id="secciones"
          class="mx-auto max-w-6xl px-2 md:block"
          [class.hidden]="!menuOpen()"
          aria-label="Secciones"
        >
          <ul class="grid grid-cols-2 gap-1 pb-3 md:flex md:flex-wrap md:pb-0">
            @for (item of nav(); track item.path) {
              <li>
                <a
                  [routerLink]="item.path"
                  routerLinkActive="border-primary bg-primary-soft text-primary"
                  [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
                  ariaCurrentWhenActive="page"
                  (click)="menuOpen.set(false)"
                  class="flex min-h-12 items-center rounded-xl border-b-4 border-transparent px-4 font-semibold transition-colors hover:bg-surface-muted md:inline-flex md:rounded-b-none md:whitespace-nowrap"
                  >{{ item.label }}</a
                >
              </li>
            }
          </ul>
        </nav>
      }
    </header>

    @if (outbox.items().length) {
      <section
        class="mx-auto mt-3 flex max-w-6xl flex-col gap-2 rounded-2xl border-2 border-warning bg-warning-soft px-4 py-3"
        aria-labelledby="cola-titulo"
        role="status"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="cola-titulo" class="font-bold">
            <span aria-hidden="true">⟳ </span>
            {{ outbox.pending() }} envío{{ outbox.pending() === 1 ? '' : 's' }} esperando conexión
          </h2>
          <button
            appButton
            variant="secondary"
            type="button"
            [loading]="outbox.sending()"
            (click)="outbox.flush()"
          >
            Reintentar ahora
          </button>
        </div>
        <ul class="flex flex-col gap-1 text-sm">
          @for (i of outbox.items(); track i.id) {
            <li class="flex flex-wrap items-center gap-2">
              <span class="font-semibold">{{ i.label }}</span>
              @if (i.error) {
                <span class="text-danger">· No se pudo enviar: {{ i.error }}</span>
                <button
                  appButton
                  variant="ghost"
                  type="button"
                  (click)="outbox.discard(i.id)"
                  [attr.aria-label]="'Descartar ' + i.label"
                >
                  Descartar
                </button>
              } @else {
                <span class="text-muted">· se envía solo al volver la red</span>
              }
            </li>
          }
        </ul>
      </section>
    }

    <main id="contenido" class="mx-auto max-w-6xl px-4 py-6" tabindex="-1">
      <router-outlet />
    </main>
  `,
})
export class AppShell {
  protected readonly auth = inject(AuthStore);
  protected readonly theme = inject(ThemeService);
  protected readonly outbox = inject(OutboxService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  protected readonly support = this.auth.support;
  protected readonly leaving = signal(false);
  /** Menú de secciones en el celular. */
  protected readonly menuOpen = signal(false);
  private readonly now = signal(Date.now());

  protected readonly roleLabel = computed(() => {
    const role = this.auth.role();
    if (!role) return '';
    return this.support() ? 'Soporte (solo lectura)' : ROLE_LABEL[role];
  });
  protected readonly place = computed(
    () => this.support()?.tenantName ?? this.auth.session()?.tenant?.name ?? 'Plataforma',
  );
  protected readonly minutesLeft = computed(() => {
    const s = this.support();
    return s ? Math.max(0, Math.ceil((new Date(s.expiresAt).getTime() - this.now()) / 60_000)) : 0;
  });
  protected readonly modeLabel = computed(
    () => MODE_LABEL[this.theme.devicePreference() ?? 'auto'],
  );

  protected readonly nav = computed<NavItem[]>(() =>
    navFor(this.auth.role(), this.support() !== null),
  );

  constructor() {
    const timer = setInterval(() => {
      this.now.set(Date.now());
      const s = this.support();
      if (s && new Date(s.expiresAt).getTime() <= Date.now())
        void this.afterSupportEnds('El modo soporte terminó (60 minutos).');
    }, 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    // Si el administrador cambia la apariencia, todos los equipos la toman sin recargar.
    inject(RealtimeService)
      .on('ajustes')
      .pipe(debounceTime(500), takeUntilDestroyed())
      .subscribe(() => void this.auth.reload().catch(() => undefined));
    this.outbox.sent
      .pipe(takeUntilDestroyed())
      .subscribe(({ item }) => this.toasts.show(`Enviado al volver la red: ${item.label}.`));
  }

  /** Tema del restaurante → según el dispositivo → claro → oscuro → … (solo en este equipo). */
  protected cycleMode() {
    const order: (ThemeMode | null)[] = [null, 'system', 'light', 'dark'];
    const i = order.indexOf(this.theme.devicePreference());
    this.theme.setDevicePreference(order[(i + 1) % order.length] ?? null);
  }

  protected async leaveSupport() {
    this.leaving.set(true);
    try {
      await firstValueFrom(this.http.post('/api/platform/support/leave', {}));
      await this.afterSupportEnds('Saliste del modo soporte.');
    } catch (e) {
      this.toasts.show(toApiError(e).message, 'error');
    } finally {
      this.leaving.set(false);
    }
  }

  private async afterSupportEnds(message: string) {
    await this.auth.reload();
    this.toasts.show(message, 'info');
    await this.router.navigateByUrl(this.auth.home());
  }
}

export function navFor(role: DisplayRole | null, inSupport: boolean): NavItem[] {
  if (!role) return [];
  if (role === 'SUPER_ADMIN' && !inSupport) return [{ label: 'Restaurantes', path: '/super' }];
  const admin: NavItem[] = [
    { label: 'Resumen', path: '/admin', exact: true },
    { label: 'Carta', path: '/admin/carta' },
    { label: 'Salón', path: '/admin/salon' },
    { label: 'Pedidos por QR', path: '/admin/pedidos-qr' },
    { label: 'Puntos Continental', path: '/admin/puntos' },
    { label: 'Medios de pago', path: '/admin/medios-de-pago' },
    { label: 'Usuarios', path: '/admin/usuarios' },
    { label: 'Turnos de caja', path: '/admin/caja' },
    { label: 'Inventario', path: '/admin/inventario' },
    { label: 'Gastos y nómina', path: '/admin/gastos-y-nomina' },
    { label: 'Ajustes', path: '/admin/ajustes' },
    { label: 'Apariencia', path: '/admin/apariencia' },
  ];
  if (inSupport) return admin;
  switch (role) {
    case 'ADMIN':
      return [
        ...admin,
        { label: 'Caja', path: '/caja', exact: true },
        { label: 'Domicilios', path: '/domicilios' },
        { label: 'Puntos', path: '/caja/puntos' },
        { label: 'Mesas', path: '/mesas' },
        { label: 'Cocina', path: '/cocina' },
      ];
    case 'CAJERO':
      return [
        { label: 'Caja', path: '/caja', exact: true },
        { label: 'Gastos', path: '/caja/gastos' },
        { label: 'Domicilios', path: '/domicilios' },
        { label: 'Puntos', path: '/caja/puntos' },
        { label: 'Mesas', path: '/mesas' },
        { label: 'Cocina', path: '/cocina' },
      ];
    case 'MESERO':
      return [{ label: 'Mesas', path: '/mesas' }];
    default:
      return [];
  }
}
