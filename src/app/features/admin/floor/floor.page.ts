import { httpResource } from '@angular/common/http';
import { Component, computed, inject, Injectable, signal } from '@angular/core';
import { toApiError } from '../../../core/api/api-error';
import type { FloorTable, FloorZone } from '../../../core/api/types';
import { PageEditor } from '../../../core/editing/page-editor';
import { Button } from '../../../ui/button';
import { EmptyState } from '../../../ui/empty-state';
import { MoveButtons } from '../../../ui/move-buttons';
import { FloorPlan } from './floor-plan';
import { PageHeader } from '../../../ui/page-header';
import { StatusBadge } from '../../../ui/status-badge';
import {
  type TableDialogData,
  TableDialog,
  type TablesDialogData,
  TablesDialog,
  type ZoneDialogData,
  ZoneDialog,
} from './floor.dialogs';

@Injectable()
export class FloorEditor extends PageEditor {
  readonly resource = httpResource<{ zones: FloorZone[] }>(() => '/api/floor');
  readonly zones = computed(() => (this.resource.hasValue() ? this.resource.value().zones : []));

  protected reload() {
    this.resource.reload();
  }
}

/** Número más alto en los nombres de las mesas ("Mesa 12" → 12), para seguir la numeración. */
export function nextTableNumber(zones: FloorZone[]): number {
  const numbers = zones
    .flatMap((z) => z.tables)
    .map((t) => Number(/(\d+)\s*$/.exec(t.label)?.[1] ?? 0));
  return Math.max(0, ...numbers) + 1;
}

/** Administración → Salón: zonas y mesas. La ocupación sale de los pedidos (Fase 3). */
@Component({
  selector: 'app-floor-page',
  imports: [PageHeader, Button, EmptyState, StatusBadge, MoveButtons, FloorPlan],
  providers: [FloorEditor],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Salón"
        description="Las zonas y mesas que ve el mesero. Nada se borra: se desactiva."
      >
        @if (!editor.readOnly()) {
          <button appButton type="button" (click)="editZone()">+ Zona</button>
        }
      </app-page-header>

      @if (editor.readOnly()) {
        <p class="rounded-xl border border-warning bg-warning-soft px-4 py-3" role="note">
          <span aria-hidden="true">👁 </span>Modo soporte: puedes ver, pero no cambiar nada.
        </p>
      }

      @if (editor.resource.isLoading() && !editor.resource.hasValue()) {
        <p class="text-muted" role="status">Cargando salón…</p>
      } @else if (editor.resource.error() && !editor.resource.hasValue()) {
        <app-empty-state icon="!" title="No se pudo cargar el salón" [text]="errorText()">
          <button appButton variant="secondary" type="button" (click)="editor.resource.reload()">
            Reintentar
          </button>
        </app-empty-state>
      } @else if (editor.zones().length === 0) {
        <app-empty-state
          icon="🪑"
          title="Aún no hay salón"
          text="Crea una zona (Salón, Terraza…) y agrégale sus mesas."
        />
      } @else {
        @for (z of editor.zones(); track z.id; let zi = $index) {
          <section
            class="rounded-3xl border border-line bg-surface shadow-md"
            [class.opacity-70]="!z.isActive"
            [attr.aria-labelledby]="'zona-' + z.id"
          >
            <header
              class="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <h2 [id]="'zona-' + z.id" class="text-lg font-bold">{{ z.name }}</h2>
                <p class="text-sm text-muted">
                  {{ activeCount(z) }}
                  {{ activeCount(z) === 1 ? 'mesa activa' : 'mesas activas' }} ·
                  {{ seatsOf(z) }} puestos
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                @if (!z.isActive) {
                  <app-status-badge tone="off" label="Desactivada" />
                }
                @if (!editor.readOnly()) {
                  <app-move-buttons
                    [index]="zi"
                    [count]="zoneIds().length"
                    [name]="z.name"
                    [busy]="editor.busy()"
                    (moved)="
                      editor.reorder('/api/floor/reorder', { kind: 'zones' }, zoneIds(), zi, $event)
                    "
                  />
                  <button
                    appButton
                    variant="secondary"
                    type="button"
                    (click)="editZone(z)"
                    [attr.aria-label]="'Renombrar ' + z.name"
                  >
                    Renombrar
                  </button>
                  <button
                    appButton
                    variant="ghost"
                    type="button"
                    [disabled]="editor.busy()"
                    (click)="toggleZone(z)"
                    [attr.aria-label]="(z.isActive ? 'Desactivar ' : 'Activar ') + z.name"
                  >
                    {{ z.isActive ? 'Desactivar' : 'Activar' }}
                  </button>
                  @if (z.isActive) {
                    <button appButton type="button" (click)="addTables(z)">+ Mesas</button>
                  }
                }
                @if (z.tables.length) {
                  <button
                    appButton
                    variant="secondary"
                    type="button"
                    [attr.aria-pressed]="planOf() === z.id"
                    (click)="planOf.set(planOf() === z.id ? null : z.id)"
                  >
                    {{ planOf() === z.id ? 'Ver lista' : 'Ver plano' }}
                  </button>
                }
              </div>
            </header>
            @if (planOf() === z.id) {
              <app-floor-plan
                [zone]="z"
                [readOnly]="editor.readOnly()"
                (saved)="editor.resource.reload()"
              />
            } @else if (z.tables.length === 0) {
              <p class="p-4 text-muted">Esta zona no tiene mesas.</p>
            } @else {
              <ul class="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                @for (t of z.tables; track t.id; let ti = $index) {
                  <li
                    class="flex items-center justify-between gap-2 rounded-xl border border-line p-3"
                    [class.opacity-70]="!t.isActive"
                  >
                    <div class="min-w-0">
                      <p class="font-semibold" [class.line-through]="!t.isActive">{{ t.label }}</p>
                      <p class="text-sm text-muted">
                        {{ t.seats }} {{ t.seats === 1 ? 'puesto' : 'puestos'
                        }}{{ t.isActive ? '' : ' · desactivada' }}
                      </p>
                    </div>
                    @if (!editor.readOnly()) {
                      <div class="flex flex-wrap justify-end gap-1">
                        <app-move-buttons
                          [index]="ti"
                          [count]="z.tables.length"
                          [name]="t.label"
                          [busy]="editor.busy()"
                          (moved)="
                            editor.reorder(
                              '/api/floor/reorder',
                              { kind: 'tables' },
                              tableIds(z),
                              ti,
                              $event
                            )
                          "
                        />
                        <button
                          appButton
                          variant="secondary"
                          type="button"
                          (click)="editTable(t)"
                          [attr.aria-label]="'Editar ' + t.label"
                        >
                          Editar
                        </button>
                        <button
                          appButton
                          variant="ghost"
                          type="button"
                          [disabled]="editor.busy()"
                          (click)="toggleTable(t)"
                          [attr.aria-label]="(t.isActive ? 'Desactivar ' : 'Activar ') + t.label"
                        >
                          {{ t.isActive ? 'Desactivar' : 'Activar' }}
                        </button>
                      </div>
                    }
                  </li>
                }
              </ul>
            }
          </section>
        }
      }
    </div>
  `,
})
export class FloorPage {
  protected readonly editor = inject(FloorEditor);
  /** Zona que se ve como plano (arrastrar mesas) en lugar de lista. */
  protected readonly planOf = signal<string | null>(null);
  protected readonly zoneIds = computed(() => this.editor.zones().map((z) => z.id));
  protected errorText = () => toApiError(this.editor.resource.error()).message;

  protected tableIds(z: FloorZone) {
    return z.tables.map((t) => t.id);
  }

  protected activeCount(z: FloorZone) {
    return z.tables.filter((t) => t.isActive).length;
  }

  protected seatsOf(z: FloorZone) {
    return z.tables.filter((t) => t.isActive).reduce((sum, t) => sum + t.seats, 0);
  }

  protected editZone(zone?: FloorZone) {
    this.editor.open<ZoneDialogData>(ZoneDialog, { zone });
  }

  protected addTables(zone: FloorZone) {
    this.editor.open<TablesDialogData>(TablesDialog, {
      zone,
      nextNumber: nextTableNumber(this.editor.zones()),
    });
  }

  protected editTable(table: FloorTable) {
    this.editor.open<TableDialogData>(TableDialog, { table, zones: this.editor.zones() });
  }

  protected toggleZone(z: FloorZone) {
    void this.editor.patch(
      `/api/floor/zones/${z.id}`,
      { isActive: !z.isActive },
      z.isActive ? `Zona ${z.name} desactivada.` : `Zona ${z.name} activada.`,
    );
  }

  protected toggleTable(t: FloorTable) {
    void this.editor.patch(
      `/api/floor/tables/${t.id}`,
      { isActive: !t.isActive },
      t.isActive ? `${t.label} desactivada.` : `${t.label} activada.`,
    );
  }
}
