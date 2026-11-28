import { httpResource } from '@angular/common/http';
import { computed, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { MenuAdmin, MenuGroup, MenuProduct, ReorderKind } from '../../../core/api/types';
import { PageEditor } from '../../../core/editing/page-editor';

/**
 * Estado y acciones de la pantalla Carta, compartidos por sus pestañas. Se provee en la página:
 * una carta cargada por visita. Tras cada cambio se recarga (la API es la fuente de verdad).
 */
@Injectable()
export class MenuEditor extends PageEditor {
  readonly resource = httpResource<MenuAdmin>(() => '/api/menu');

  readonly menu = computed(() => (this.resource.hasValue() ? this.resource.value() : null));
  readonly stations = computed(() => this.menu()?.stations ?? []);
  readonly categories = computed(() => this.menu()?.categories ?? []);
  readonly groups = computed(() => this.menu()?.modifierGroups ?? []);
  readonly products = computed(() => this.categories().flatMap((c) => c.products));
  readonly soldOut = computed(() => this.products().filter((p) => p.isActive && p.isSoldOut));

  private readonly stationById = computed(() => new Map(this.stations().map((s) => [s.id, s])));
  private readonly groupById = computed(() => new Map(this.groups().map((g) => [g.id, g])));

  protected reload() {
    this.resource.reload();
  }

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

  setSoldOut(p: MenuProduct, soldOut: boolean) {
    return this.run(
      () => firstValueFrom(this.http.put(`/api/menu/products/${p.id}/sold-out`, { soldOut })),
      soldOut ? `${p.name}: agotado.` : `${p.name}: hay de nuevo.`,
    );
  }

  move(kind: ReorderKind, ids: readonly string[], index: number, delta: -1 | 1) {
    return this.reorder('/api/menu/reorder', { kind }, ids, index, delta);
  }
}
