import { Component, computed, inject } from '@angular/core';
import type { MenuGroup, MenuModifier } from '../../../core/api/types';
import { formatCop } from '../../../core/format/money';
import { Button } from '../../../ui/button';
import { EmptyState } from '../../../ui/empty-state';
import { StatusBadge } from '../../../ui/status-badge';
import { GroupDialog, type GroupDialogData } from './group.dialog';
import { MenuEditor } from './menu-editor';
import { ModifierDialog, type ModifierDialogData } from './modifier.dialog';
import { MoveButtons } from '../../../ui/move-buttons';

/** Grupos de adicionales y sus opciones. Se asignan a cada producto desde su formulario. */
@Component({
  selector: 'app-menu-groups',
  imports: [Button, EmptyState, StatusBadge, MoveButtons],
  template: `
    <div class="flex flex-col gap-4">
      @if (!editor.readOnly()) {
        <div>
          <button appButton type="button" (click)="editGroup()">+ Grupo de adiciones</button>
        </div>
      }
      @if (editor.groups().length === 0) {
        <app-empty-state
          icon="+"
          title="Aún no hay adiciones"
          text="Crea un grupo (Adiciones, Salsas, Término) y agrégale sus opciones con precio."
        />
      }
      @for (g of editor.groups(); track g.id; let gi = $index) {
        <section
          class="rounded-3xl border border-line bg-surface shadow-md"
          [class.opacity-70]="!g.isActive"
          [attr.aria-labelledby]="'grupo-' + g.id"
        >
          <header
            class="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <h2 [id]="'grupo-' + g.id" class="text-lg font-bold">{{ g.name }}</h2>
              <p class="text-sm text-muted">
                {{ rule(g) }} · en {{ editor.usesOf(g.id) }}
                {{ editor.usesOf(g.id) === 1 ? 'producto' : 'productos' }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              @if (!g.isActive) {
                <app-status-badge tone="off" label="Desactivado" />
              }
              @if (!editor.readOnly()) {
                <app-move-buttons
                  [index]="gi"
                  [count]="groupIds().length"
                  [name]="g.name"
                  [busy]="editor.busy()"
                  (moved)="editor.move('modifierGroups', groupIds(), gi, $event)"
                />
                <button
                  appButton
                  variant="secondary"
                  type="button"
                  (click)="editGroup(g)"
                  [attr.aria-label]="'Editar grupo ' + g.name"
                >
                  Editar
                </button>
                <button
                  appButton
                  variant="ghost"
                  type="button"
                  [disabled]="editor.busy()"
                  (click)="toggleGroup(g)"
                  [attr.aria-label]="(g.isActive ? 'Desactivar grupo ' : 'Activar grupo ') + g.name"
                >
                  {{ g.isActive ? 'Desactivar' : 'Activar' }}
                </button>
                <button appButton type="button" (click)="editModifier(g)">+ Opción</button>
              }
            </div>
          </header>
          @if (shortOfOptions(g); as warning) {
            <p class="m-4 rounded-xl border border-warning bg-warning-soft px-4 py-3" role="note">
              <span aria-hidden="true">⚠ </span>{{ warning }}
            </p>
          }
          @if (g.modifiers.length === 0) {
            <p class="p-4 text-muted">Este grupo no tiene opciones todavía.</p>
          } @else {
            <ul class="divide-y divide-line">
              @for (m of g.modifiers; track m.id; let i = $index) {
                <li
                  class="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  [class.opacity-70]="!m.isActive"
                >
                  <p>
                    <span class="font-semibold" [class.line-through]="!m.isActive">{{
                      m.name
                    }}</span>
                    <span class="tabular-nums text-muted">
                      ·
                      {{ m.priceDeltaCop > 0 ? '+ ' + money(m.priceDeltaCop) : 'sin costo' }}</span
                    >
                    @if (!m.isActive) {
                      <span class="text-sm text-muted"> · desactivado</span>
                    }
                  </p>
                  @if (!editor.readOnly()) {
                    <div class="flex flex-wrap items-center gap-2">
                      <app-move-buttons
                        [index]="i"
                        [count]="modifierIds(g).length"
                        [name]="m.name"
                        [busy]="editor.busy()"
                        (moved)="editor.move('modifiers', modifierIds(g), i, $event)"
                      />
                      <button
                        appButton
                        variant="secondary"
                        type="button"
                        (click)="editModifier(g, m)"
                        [attr.aria-label]="'Editar ' + m.name"
                      >
                        Editar
                      </button>
                      <button
                        appButton
                        variant="ghost"
                        type="button"
                        [disabled]="editor.busy()"
                        (click)="toggleModifier(m)"
                        [attr.aria-label]="(m.isActive ? 'Desactivar ' : 'Activar ') + m.name"
                      >
                        {{ m.isActive ? 'Desactivar' : 'Activar' }}
                      </button>
                    </div>
                  }
                </li>
              }
            </ul>
          }
        </section>
      }
    </div>
  `,
})
export class MenuGroups {
  protected readonly editor = inject(MenuEditor);
  protected readonly money = formatCop;
  protected readonly groupIds = computed(() => this.editor.groups().map((g) => g.id));

  protected modifierIds(g: MenuGroup) {
    return g.modifiers.map((m) => m.id);
  }

  protected rule(g: MenuGroup): string {
    if (g.minSelect === 0) return `Opcional, hasta ${g.maxSelect}`;
    if (g.minSelect === g.maxSelect) return `Elegir exactamente ${g.minSelect}`;
    return `Elegir de ${g.minSelect} a ${g.maxSelect}`;
  }

  /** Un grupo que pide elegir más opciones de las que tiene activas no deja tomar el pedido. */
  protected shortOfOptions(g: MenuGroup): string | null {
    const active = g.modifiers.filter((m) => m.isActive).length;
    if (!g.isActive || g.minSelect <= active) return null;
    return `Pide elegir al menos ${g.minSelect}, pero tiene ${active} ${active === 1 ? 'opción activa' : 'opciones activas'}. Agrega opciones o baja el mínimo.`;
  }

  protected editGroup(group?: MenuGroup) {
    this.editor.open<GroupDialogData>(GroupDialog, { group });
  }

  protected editModifier(group: MenuGroup, modifier?: MenuModifier) {
    this.editor.open<ModifierDialogData>(ModifierDialog, { group, modifier });
  }

  protected toggleGroup(g: MenuGroup) {
    void this.editor.patch(
      `/api/menu/modifier-groups/${g.id}`,
      { isActive: !g.isActive },
      g.isActive ? `Grupo ${g.name} desactivado.` : `Grupo ${g.name} activado.`,
    );
  }

  protected toggleModifier(m: MenuModifier) {
    void this.editor.patch(
      `/api/menu/modifiers/${m.id}`,
      { isActive: !m.isActive },
      m.isActive ? `${m.name} desactivado.` : `${m.name} activado.`,
    );
  }
}
