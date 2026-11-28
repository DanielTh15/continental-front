import { Dialog } from '@angular/cdk/dialog';
import type { ComponentType } from '@angular/cdk/portal';
import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { MenuAdmin, MenuGroup, MenuProduct, ReorderKind } from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { DIALOG_CONFIG } from '../../../ui/dialog-frame';
import { ToastService } from '../../../ui/toast';

/**
 * Estado y acciones de la pantalla Carta, compartidos por sus pestañas. Se provee en la página:
 * una carta cargada por visita. Tras cada cambio se recarga (la API es la fuente de verdad).
 */
@Injectable()
export class MenuEditor {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(Dialog);
  private readonly toasts = inject(ToastService);

  readonly resource = httpResource<MenuAdmin>(() => '/api/menu');
  readonly readOnly = inject(AuthStore).readOnly;
  /** Mientras corre una acción, los botones de cambio se deshabilitan (evita dobles toques). */
  readonly busy = signal(false);

  readonly menu = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  readonly stations = computed(() => this.menu()?.stations ?? []);
  readonly categories = computed(() => this.menu()?.categories ?? []);
  readonly groups = computed(() => this.menu()?.modifierGroups ?? []);
  readonly products = computed(() => this.categories().flatMap((c) => c.products));
  readonly soldOut = computed(() => this.products().filter((p) => p.isActive && p.isSoldOut));

  private readonly stationById = computed(() => new Map(this.stations().map((s) => [s.id, s])));
  private readonly groupById = computed(() => new Map(this.groups().map((g) => [g.id, g])));

  stationName(id: string | null): string | null {
    return id ? (this.stationById().get(id)?.name ?? null) : null;
  }

  groupsOf(p: MenuProduct): MenuGroup[] {
    return p.modifierGroupIds.flatMap((id) => this.groupById().get(id) ?? []);
  }

  /** Productos que ofrecen este grupo de adicionales. */
  usesOf(groupId: string): number {
    return this.products().filter((p) => p.modifierGroupIds.includes(groupId)).length;
  }

  /** Hace un cambio, avisa el resultado y recarga la carta. */
  async run(action: () => Promise<unknown>, done?: string): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    try {
      await action();
      if (done) this.toasts.show(done);
      return true;
    } catch (e) {
      this.toasts.show(toApiError(e).message, 'error', 8000);
      return false;
    } finally {
      this.busy.set(false);
      this.resource.reload();
    }
  }

  patch(url: string, body: object, done?: string) {
    return this.run(() => firstValueFrom(this.http.patch(url, body)), done);
  }

  setSoldOut(p: MenuProduct, soldOut: boolean) {
    return this.run(
      () => firstValueFrom(this.http.put(`/api/menu/products/${p.id}/sold-out`, { soldOut })),
      soldOut ? `${p.name}: agotado.` : `${p.name}: hay de nuevo.`,
    );
  }

  /** Mueve un elemento un puesto arriba (-1) o abajo (+1) dentro de su lista. */
  move(kind: ReorderKind, ids: readonly string[], index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= ids.length) return Promise.resolve(false);
    const next = [...ids];
    [next[index], next[to]] = [next[to]!, next[index]!];
    return this.run(() => firstValueFrom(this.http.post('/api/menu/reorder', { kind, ids: next })));
  }

  /** Abre un formulario; si se guardó algo, recarga y avisa. */
  open<D>(component: ComponentType<unknown>, data: D): void {
    const closed = this.dialog.open<string, D>(component, { ...DIALOG_CONFIG, data }).closed;
    closed.subscribe((message) => {
      if (message === undefined) return;
      this.resource.reload();
      if (message) this.toasts.show(message);
    });
  }
}
