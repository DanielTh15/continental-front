import { Component, computed, inject } from '@angular/core';
import type { MenuStation } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { EmptyState } from '../../../ui/empty-state';
import { StatusBadge } from '../../../ui/status-badge';
import { MenuEditor } from './menu-editor';
import { MoveButtons } from '../../../ui/move-buttons';
import { StationDialog, type StationDialogData } from './station.dialog';

/** Estaciones de cocina y qué categorías recibe cada una. */
@Component({
  selector: 'app-menu-stations',
  imports: [Button, EmptyState, StatusBadge, MoveButtons],
  template: `
    <div class="flex flex-col gap-4">
      @if (!editor.readOnly()) {
        <div>
          <button appButton type="button" (click)="edit()">+ Estación</button>
        </div>
      }
      @if (noActive()) {
        <p class="rounded-xl border border-warning bg-warning-soft px-4 py-3" role="note">
          <span aria-hidden="true">⚠ </span>No hay estaciones activas: las comandas no tendrían a
          qué pantalla llegar. Crea o activa una.
        </p>
      }
      @if (editor.stations().length === 0) {
        <app-empty-state
          icon="🔥"
          title="Sin estaciones de cocina"
          text="Ej.: Plancha, Fritos, Bebidas. Cada categoría de la carta va a una."
        />
      }
      <ul class="flex flex-col gap-3">
        @for (s of editor.stations(); track s.id; let i = $index) {
          <li
            class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4 sm:flex-row sm:items-center sm:justify-between"
            [class.opacity-70]="!s.isActive"
          >
            <div class="min-w-0">
              <p class="text-lg font-semibold">{{ s.name }}</p>
              <p class="text-sm text-muted">
                {{ categoriesOf(s) || 'Ninguna categoría le envía comandas.' }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              @if (!s.isActive) {
                <app-status-badge tone="off" label="Desactivada" />
              }
              @if (!editor.readOnly()) {
                <app-move-buttons
                  [index]="i"
                  [count]="ids().length"
                  [name]="s.name"
                  [busy]="editor.busy()"
                  (moved)="editor.move('stations', ids(), i, $event)"
                />
                <button
                  appButton
                  variant="secondary"
                  type="button"
                  (click)="edit(s)"
                  [attr.aria-label]="'Renombrar ' + s.name"
                >
                  Renombrar
                </button>
                <button
                  appButton
                  variant="ghost"
                  type="button"
                  [disabled]="editor.busy()"
                  (click)="toggle(s)"
                  [attr.aria-label]="(s.isActive ? 'Desactivar ' : 'Activar ') + s.name"
                >
                  {{ s.isActive ? 'Desactivar' : 'Activar' }}
                </button>
              }
            </div>
          </li>
        }
      </ul>
    </div>
  `,
})
export class MenuStations {
  protected readonly editor = inject(MenuEditor);
  protected readonly ids = computed(() => this.editor.stations().map((s) => s.id));
  protected readonly noActive = computed(
    () => this.editor.stations().length > 0 && !this.editor.stations().some((s) => s.isActive),
  );

  protected categoriesOf(s: MenuStation): string {
    const names = this.editor
      .categories()
      .filter((c) => c.stationId === s.id && c.isActive)
      .map((c) => c.name);
    return names.length ? `Recibe: ${names.join(', ')}` : '';
  }

  protected edit(station?: MenuStation) {
    this.editor.open<StationDialogData>(StationDialog, { station });
  }

  protected toggle(s: MenuStation) {
    void this.editor.patch(
      `/api/menu/stations/${s.id}`,
      { isActive: !s.isActive },
      s.isActive ? `Estación ${s.name} desactivada.` : `Estación ${s.name} activada.`,
    );
  }
}
