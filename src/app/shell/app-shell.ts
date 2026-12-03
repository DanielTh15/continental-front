import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, firstValueFrom } from 'rxjs';
import { toApiError } from '../core/api/api-error';
import { type DisplayRole, ROLE_LABEL } from '../core/api/types';
import { AuthStore } from '../core/auth/auth.store';
import { defaultsFor, type PermissionKey, type PermissionMap } from '../core/auth/permissions';
import { OutboxService } from '../core/offline/outbox.service';
import { RealtimeService } from '../core/realtime/realtime.service';
import { type ThemeMode, ThemeService } from '../core/theme/theme.service';
import { Button } from '../ui/button';
import { ToastService } from '../ui/toast';

interface NavItem {
  label: string;
  path: string;
  exact?: boolean;
  /** Símbolo corto para la barra inferior del celular (decorativo). */
  icon?: string;
  /** Se abre en otra pestaña (la pantalla de cocina queda abierta aparte). */
  newTab?: boolean;
}

const SHORT_LABEL: Record<string, string> = {
  'Pedidos por QR': 'QR',
  'Puntos Continental': 'Puntos',
  'Medios de pago': 'Pagos',
  'Turnos de caja': 'Turnos',
  'Gastos y nómina': 'Gastos',
};

const MODE_LABEL: Record<'auto' | ThemeMode, string> = {
  auto: 'Tema del restaurante',
  system: 'Según el dispositivo',
  light: 'Claro',
  dark: 'Oscuro',
};

@Component({
  selector: 'app-shell',
  host: { '[class.has-bottom-nav]': 'nav().length > 1' },
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Button],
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
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <!-- Siempre a mano: volver a la pantalla anterior y al inicio de la sección. -->
        <nav class="flex items-center gap-2" aria-label="Navegación rápida">
          <button appButton variant="secondary" type="button" (click)="back()">
            <span aria-hidden="true" class="text-xl leading-none">←</span> Atrás
          </button>
          <a appButton variant="secondary" [routerLink]="homePath()">
            <span aria-hidden="true" class="text-xl leading-none">⌂</span> Inicio
          </a>
        </nav>
        <div class="min-w-0 flex-1">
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
    </header>

    @if (outbox.items().length) {
      <section
        class="mx-auto mt-3 flex max-w-6xl flex-col gap-2 rounded-xl border-2 border-warning bg-warning-soft px-4 py-3"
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

    <div class="lg:flex">
      @if (nav().length > 1) {
        <!-- Pantalla grande: secciones en una columna a la izquierda, botones grandes. -->
        <nav
          id="secciones"
          class="sticky top-0 hidden max-h-dvh w-64 shrink-0 overflow-y-auto border-r border-line bg-surface p-3 lg:block"
          aria-label="Secciones"
        >
          <ul class="flex flex-col gap-1">
            @for (item of nav(); track item.path) {
              <li>
                <a
                  [routerLink]="item.path"
                  [attr.target]="item.newTab ? '_blank' : null"
                  [attr.rel]="item.newTab ? 'noopener' : null"
                  routerLinkActive="bg-primary-soft text-primary"
                  [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
                  ariaCurrentWhenActive="page"
                  class="flex min-h-14 items-center gap-3 rounded-xl px-4 text-lg font-semibold transition-colors hover:bg-surface-muted"
                >
                  <span aria-hidden="true" class="w-6 text-center text-xl">{{
                    item.icon ?? '•'
                  }}</span>
                  {{ item.label }}
                </a>
              </li>
            }
          </ul>
        </nav>
      }
      <main
        id="contenido"
        class="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 pb-[calc(1.5rem+var(--pos-bottom-nav))] lg:pb-6"
        tabindex="-1"
      >
        <router-outlet />
      </main>
    </div>

    @if (nav().length > 1) {
      <!-- Celular: barra inferior tipo app con botones grandes; "Más" abre todas las secciones. -->
      <nav
        class="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Secciones principales"
      >
        <ul class="mx-auto flex max-w-xl">
          @for (item of quickNav(); track item.path) {
            <li class="flex-1">
              <a
                [routerLink]="item.path"
                [attr.target]="item.newTab ? '_blank' : null"
                [attr.rel]="item.newTab ? 'noopener' : null"
                routerLinkActive="text-primary bg-primary-soft"
                [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
                ariaCurrentWhenActive="page"
                (click)="menuOpen.set(false)"
                class="flex min-h-18 flex-col items-center justify-center gap-0.5 px-1 text-center text-sm leading-tight font-semibold"
              >
                <span aria-hidden="true" class="text-2xl leading-none">{{ item.icon ?? '•' }}</span>
                <span class="line-clamp-1">{{ short(item.label) }}</span>
              </a>
            </li>
          }
          @if (moreNav().length) {
            <li class="flex-1">
              <button
                type="button"
                class="flex min-h-18 w-full flex-col items-center justify-center gap-0.5 px-1 text-sm leading-tight font-semibold"
                [class.text-primary]="menuOpen()"
                aria-controls="mas-secciones"
                [attr.aria-expanded]="menuOpen()"
                (click)="menuOpen.set(!menuOpen())"
              >
                <span aria-hidden="true" class="text-2xl leading-none">{{
                  menuOpen() ? '✕' : '⋯'
                }}</span>
                <span>{{ menuOpen() ? 'Cerrar' : 'Más' }}</span>
              </button>
            </li>
          }
        </ul>
      </nav>
      @if (menuOpen()) {
        <div
          class="fixed inset-0 z-10 bg-[var(--pos-scrim)] lg:hidden"
          aria-hidden="true"
          (click)="menuOpen.set(false)"
        ></div>
        <nav
          id="mas-secciones"
          class="fixed inset-x-0 z-20 max-h-[70dvh] overflow-y-auto rounded-t-3xl border-t border-line bg-surface p-4 shadow-lg lg:hidden"
          style="bottom: var(--pos-bottom-nav)"
          aria-label="Todas las secciones"
        >
          <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            @for (item of nav(); track item.path) {
              <li>
                <a
                  [routerLink]="item.path"
                  [attr.target]="item.newTab ? '_blank' : null"
                  [attr.rel]="item.newTab ? 'noopener' : null"
                  routerLinkActive="border-primary bg-primary-soft text-primary"
                  [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
                  ariaCurrentWhenActive="page"
                  (click)="menuOpen.set(false)"
                  class="flex min-h-20 flex-col items-start justify-center gap-1 rounded-2xl border-2 border-line bg-surface-muted px-4 py-3 text-lg font-semibold"
                >
                  <span aria-hidden="true" class="text-2xl leading-none">{{
                    item.icon ?? '•'
                  }}</span>
                  {{ item.label }}
                </a>
              </li>
            }
          </ul>
        </nav>
      }
    }
  `,
})
export class AppShell {
  protected readonly auth = inject(AuthStore);
  protected readonly theme = inject(ThemeService);
  protected readonly outbox = inject(OutboxService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  /** Inicio: la primera sección del rol (Resumen, Mesas, Caja, Cocina...). */
  protected readonly homePath = computed(() => this.nav()[0]?.path ?? '/');

  /** Vuelve a la pantalla anterior; si se entró directo (sin historial), va al inicio. */
  protected back(): void {
    const state = this.location.getState() as { navigationId?: number } | null;
    if ((state?.navigationId ?? 1) > 1) this.location.back();
    else void this.router.navigateByUrl(this.homePath());
  }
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
    navFor(this.auth.role(), this.support() !== null, this.auth.permissions()),
  );
  /** Barra inferior del celular: 4 secciones a la vista (5 si caben todas) y "Más". */
  protected readonly quickNav = computed(() => {
    const n = this.nav();
    return n.length <= 5 ? n : n.slice(0, 4);
  });
  protected readonly moreNav = computed(() => {
    const n = this.nav();
    return n.length <= 5 ? [] : n.slice(4);
  });
  /** Nombre corto para la barra inferior. */
  protected short(label: string): string {
    return SHORT_LABEL[label] ?? label;
  }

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

/**
 * Menú de cada persona: lo de su rol, con los permisos que el administrador le encendió o apagó.
 * Sin `permissions` usa los que trae el rol.
 */
export function navFor(
  role: DisplayRole | null,
  inSupport: boolean,
  permissions?: PermissionMap,
): NavItem[] {
  if (!role) return [];
  if (role === 'SUPER_ADMIN' && !inSupport) return [{ label: 'Restaurantes', path: '/super' }];
  const isAdmin = role === 'ADMIN' || inSupport;
  const can = permissions ?? defaultsFor(inSupport ? 'ADMIN' : role);
  const has = (key: PermissionKey | null) => (key === null ? isAdmin : can[key]);
  const admin: (NavItem & { perm: PermissionKey | null })[] = [
    { label: 'Resumen', path: '/admin', exact: true, icon: '▦', perm: 'informes' },
    { label: 'Carta', path: '/admin/carta', icon: '☰', perm: 'carta' },
    { label: 'Salón', path: '/admin/salon', icon: '⊞', perm: 'salon' },
    { label: 'Pedidos por QR', path: '/admin/pedidos-qr', icon: '⌗', perm: 'salon' },
    {
      label: 'Domicilios por WhatsApp',
      path: '/admin/domicilios-whatsapp',
      icon: '➜',
      perm: 'ajustes',
    },
    { label: 'Ajustes de reservas', path: '/admin/reservas', icon: '◴', perm: 'ajustes' },
    { label: 'Códigos de descuento', path: '/admin/codigos-descuento', icon: '%', perm: 'carta' },
    { label: 'Puntos Continental', path: '/admin/puntos', icon: '★', perm: 'ajustes' },
    { label: 'Medios de pago', path: '/admin/medios-de-pago', icon: '¤', perm: 'ajustes' },
    { label: 'Usuarios', path: '/admin/usuarios', icon: '☺', perm: null },
    { label: 'Turnos de caja', path: '/admin/caja', icon: '◷', perm: 'informes' },
    { label: 'Inventario', path: '/admin/inventario', icon: '▤', perm: 'inventario' },
    { label: 'Gastos y nómina', path: '/admin/gastos-y-nomina', icon: '✎', perm: 'nomina' },
    { label: 'Modo contingencia', path: '/admin/contingencia', icon: '⚠', perm: 'contingencia' },
    { label: 'Ajustes', path: '/admin/ajustes', icon: '⚙', perm: 'ajustes' },
    { label: 'Apariencia', path: '/admin/apariencia', icon: '◐', perm: 'ajustes' },
  ];
  const adminItems = admin.filter((i) => has(i.perm)).map(({ perm: _perm, ...item }) => item);
  if (inSupport) return adminItems;
  const day: (NavItem & { perm: PermissionKey; show?: boolean })[] = [
    { label: 'Caja', path: '/caja', exact: true, icon: '¤', perm: 'caja' },
    // El administrador anota gastos en «Gastos y nómina».
    { label: 'Gastos', path: '/caja/gastos', icon: '✎', perm: 'gastos', show: !isAdmin },
    { label: 'Domicilios', path: '/domicilios', icon: '➜', perm: 'caja' },
    { label: 'Puntos', path: '/caja/puntos', icon: '★', perm: 'puntos' },
    { label: 'Mesas', path: '/mesas', icon: '⊞', perm: 'mesas' },
    { label: 'Reservas', path: '/reservas', icon: '◴', perm: 'reservas' },
    { label: 'Cocina', path: '/cocina', icon: '♨', newTab: true, perm: 'cocina' },
  ];
  const dayItems = day
    .filter((i) => i.show !== false && can[i.perm])
    .map(({ perm: _perm, show: _show, ...item }) => item);
  // La cocina sola trabaja en su pantalla completa: sin menú.
  if (role === 'COCINA' && dayItems.length === 1 && adminItems.length === 0) return [];
  return isAdmin ? [...adminItems, ...dayItems] : [...dayItems, ...adminItems];
}
