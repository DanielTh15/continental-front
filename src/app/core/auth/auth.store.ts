import { HttpBackend, HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { DisplayRole, SessionResponse, SessionView } from '../api/types';
import { ThemeService } from '../theme/theme.service';
import { type PermissionKey, permissionsOf } from './permissions';

const ADMIN_HOMES: [PermissionKey, string][] = [
  ['informes', '/admin'],
  ['carta', '/admin/carta'],
  ['salon', '/admin/salon'],
  ['inventario', '/admin/inventario'],
  ['nomina', '/admin/gastos-y-nomina'],
  ['contingencia', '/admin/contingencia'],
  ['ajustes', '/admin/ajustes'],
];
const DAY_HOMES: [PermissionKey, string][] = [
  ['caja', '/caja'],
  ['mesas', '/mesas'],
  ['cocina', '/cocina'],
  ['reservas', '/reservas'],
  ['puntos', '/caja/puntos'],
  ['gastos', '/caja/gastos'],
];

/** Pantalla de inicio: la primera zona que la persona tiene encendida (según su rol). */
export function homeFor(session: SessionView | null): string {
  if (!session) return '/login';
  if (session.user.mustChangePassword) return '/cambiar-clave';
  if (session.tenant && !session.tenant.active) return '/restaurante-desactivado';
  const role: DisplayRole = session.user.role;
  if (role === 'SUPER_ADMIN') return session.support ? '/admin' : '/super';
  const can = permissionsOf(session);
  const order = role === 'ADMIN' ? [...ADMIN_HOMES, ...DAY_HOMES] : [...DAY_HOMES, ...ADMIN_HOMES];
  const first = order.find(([key]) => can[key]);
  if (first) return first[1];
  return role === 'ADMIN' ? '/admin/usuarios' : '/sin-permiso';
}

/**
 * Sesión de la persona. El token de acceso vive SOLO en memoria; el refresh viaja en una cookie
 * httpOnly que el JavaScript no ve. Al abrir la app se renueva con esa cookie.
 *
 * Usa HttpBackend (sin interceptores) para las llamadas de sesión: así el interceptor puede
 * depender de este servicio sin un ciclo, y renovar no dispara otra renovación.
 */
@Service()
export class AuthStore {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);

  readonly session = signal<SessionView | null>(null);
  readonly user = computed(() => this.session()?.user ?? null);
  readonly role = computed(() => this.session()?.user.role ?? null);
  readonly support = computed(() => this.session()?.support ?? null);
  readonly readOnly = computed(() => this.support() !== null);
  /** Permisos efectivos de la persona (menú y pantallas). */
  readonly permissions = computed(() => permissionsOf(this.session()));
  readonly home = computed(() => homeFor(this.session()));

  private accessToken: string | null = null;
  private refreshing: Promise<boolean> | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;

  token(): string | null {
    return this.accessToken;
  }

  /** Al abrir la app: si hay cookie de refresh vigente, la sesión vuelve sola. */
  async restore(): Promise<void> {
    await this.refresh();
  }

  async login(username: string, password: string): Promise<void> {
    const r = await firstValueFrom(
      this.http.post<SessionResponse>(
        '/api/auth/login',
        { username, password },
        { withCredentials: true },
      ),
    );
    this.accept(r);
  }

  /** Renueva la sesión una sola vez aunque la pidan varias peticiones al mismo tiempo. */
  refresh(): Promise<boolean> {
    this.refreshing ??= firstValueFrom(
      this.http.post<SessionResponse | null>('/api/auth/refresh', {}, { withCredentials: true }),
    )
      .then((r) => {
        // 204 sin cuerpo: no había sesión que renovar (visita nueva).
        if (!r) {
          this.clear();
          return false;
        }
        this.accept(r);
        return true;
      })
      .catch(() => {
        this.clear();
        return false;
      })
      .finally(() => {
        this.refreshing = null;
      });
    return this.refreshing;
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const r = await firstValueFrom(
      this.http.post<SessionResponse>(
        '/api/auth/change-password',
        { currentPassword, newPassword },
        { withCredentials: true, headers: this.authHeaders() },
      ),
    );
    this.accept(r);
  }

  /** Vuelve a leer el perfil (por ejemplo al entrar o salir del modo soporte). */
  async reload(): Promise<void> {
    const s = await firstValueFrom(
      this.http.get<SessionView>('/api/auth/me', { headers: this.authHeaders() }),
    );
    this.session.set(s);
    this.theme.setTenantTheme(s.theme);
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', {}, { withCredentials: true }));
    } catch {
      // Sin red también se sale: la cookie vencerá sola.
    }
    this.clear();
    await this.router.navigateByUrl('/login');
  }

  /** La sesión ya no vale (otra persona cambió la clave, se desactivó...): de vuelta al login. */
  async expire(): Promise<void> {
    this.clear();
    await this.router.navigateByUrl('/login');
  }

  private authHeaders(): Record<string, string> {
    return this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {};
  }

  private accept(r: SessionResponse) {
    this.accessToken = r.accessToken;
    this.session.set(r.session);
    this.theme.setTenantTheme(r.session.theme);
    this.scheduleRefresh(r.expiresIn);
  }

  /** Renueva un minuto antes de que venza el token de acceso. */
  private scheduleRefresh(expiresInSeconds: number) {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    const ms = Math.max(30, expiresInSeconds - 60) * 1000;
    this.refreshTimer = setTimeout(() => void this.refresh(), ms);
  }

  private clear() {
    this.accessToken = null;
    this.session.set(null);
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
  }
}
