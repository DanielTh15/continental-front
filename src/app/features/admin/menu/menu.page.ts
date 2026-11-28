import { Component, computed, ElementRef, inject, signal, viewChildren } from '@angular/core';
import { toApiError } from '../../../core/api/api-error';
import { Button } from '../../../ui/button';
import { EmptyState } from '../../../ui/empty-state';
import { PageHeader } from '../../../ui/page-header';
import { MenuEditor } from './menu-editor';
import { MenuGroups } from './menu-groups';
import { MenuProducts } from './menu-products';
import { MenuStations } from './menu-stations';

type Tab = 'productos' | 'adicionales' | 'estaciones';
const TABS: { id: Tab; label: string }[] = [
  { id: 'productos', label: 'Productos' },
  { id: 'adicionales', label: 'Adicionales' },
  { id: 'estaciones', label: 'Estaciones de cocina' },
];

/** Administración → Carta: productos y precios, adicionales y estaciones de cocina. */
@Component({
  selector: 'app-menu-page',
  imports: [PageHeader, Button, EmptyState, MenuProducts, MenuGroups, MenuStations],
  providers: [MenuEditor],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Carta"
        description="Lo que se vende, a qué precio y a qué estación de cocina llega. Nada se borra: se desactiva."
      />

      @if (editor.readOnly()) {
        <p class="rounded-xl border border-warning bg-warning-soft px-4 py-3" role="note">
          <span aria-hidden="true">👁 </span>Modo soporte: puedes ver, pero no cambiar nada.
        </p>
      }

      @if (editor.soldOut().length > 0) {
        <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="status">
          <span aria-hidden="true" class="font-bold">! </span>
          <strong>Agotados ahora ({{ editor.soldOut().length }}):</strong>
          {{ soldOutNames() }}
        </p>
      }

      @if (editor.resource.isLoading() && !editor.menu()) {
        <p class="text-muted" role="status">Cargando carta…</p>
      } @else if (editor.resource.error() && !editor.menu()) {
        <app-empty-state icon="!" title="No se pudo cargar la carta" [text]="errorText()">
          <button appButton variant="secondary" type="button" (click)="editor.resource.reload()">
            Reintentar
          </button>
        </app-empty-state>
      } @else if (editor.menu()) {
        <div
          role="tablist"
          aria-label="Partes de la carta"
          class="flex gap-1 overflow-x-auto border-b border-line"
        >
          @for (t of tabs; track t.id; let i = $index) {
            <button
              #tabButton
              type="button"
              role="tab"
              [id]="'pestana-' + t.id"
              [attr.aria-selected]="tab() === t.id"
              [attr.aria-controls]="'panel-' + t.id"
              [tabIndex]="tab() === t.id ? 0 : -1"
              class="min-h-12 shrink-0 border-b-4 px-4 font-semibold"
              [class.border-primary]="tab() === t.id"
              [class.border-transparent]="tab() !== t.id"
              [class.text-muted]="tab() !== t.id"
              (click)="tab.set(t.id)"
              (keydown)="onTabKey($event, i)"
            >
              {{ t.label }}
            </button>
          }
        </div>
        <div role="tabpanel" [id]="'panel-' + tab()" [attr.aria-labelledby]="'pestana-' + tab()">
          @switch (tab()) {
            @case ('productos') {
              <app-menu-products />
            }
            @case ('adicionales') {
              <app-menu-groups />
            }
            @case ('estaciones') {
              <app-menu-stations />
            }
          }
        </div>
      }
    </div>
  `,
})
export class MenuPage {
  protected readonly editor = inject(MenuEditor);
  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('productos');
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  protected readonly soldOutNames = computed(() =>
    this.editor
      .soldOut()
      .map((p) => p.name)
      .join(', '),
  );
  protected errorText = () => toApiError(this.editor.resource.error()).message;

  /** Flechas, Inicio y Fin entre pestañas (patrón de pestañas de WAI-ARIA). */
  protected onTabKey(event: KeyboardEvent, i: number) {
    const n = TABS.length;
    const moves: Record<string, number> = {
      ArrowRight: (i + 1) % n,
      ArrowLeft: (i - 1 + n) % n,
      Home: 0,
      End: n - 1,
    };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    this.tab.set(TABS[to]!.id);
    this.tabButtons()[to]?.nativeElement.focus();
  }
}
