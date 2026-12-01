import { Component, ElementRef, signal, viewChildren } from '@angular/core';
import { PageHeader } from '../../ui/page-header';
import { ExpensesPanel } from './expenses.panel';
import { PayrollPanel } from './payroll.panel';

type Tab = 'gastos' | 'nomina';
const TABS: { id: Tab; label: string }[] = [
  { id: 'gastos', label: 'Gastos' },
  { id: 'nomina', label: 'Nómina' },
];

/** Administración → Gastos y nómina. */
@Component({
  selector: 'app-backoffice-page',
  imports: [PageHeader, ExpensesPanel, PayrollPanel],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Gastos y nómina"
        description="Lo que sale de la caja queda en el turno abierto; lo demás, solo en el resumen."
      />
      <div role="tablist" aria-label="Gastos o nómina" class="flex gap-1 border-b border-line">
        @for (t of tabs; track t.id; let i = $index) {
          <button
            #tabButton
            type="button"
            role="tab"
            [id]="'bo-pestana-' + t.id"
            [attr.aria-selected]="tab() === t.id"
            aria-controls="bo-panel"
            [tabIndex]="tab() === t.id ? 0 : -1"
            class="min-h-14 border-b-4 px-4 font-semibold"
            [class.border-primary]="tab() === t.id"
            [class.border-transparent]="tab() !== t.id"
            [class.text-muted]="tab() !== t.id"
            (click)="tab.set(t.id)"
            (keydown)="onKey($event, i)"
          >
            {{ t.label }}
          </button>
        }
      </div>
      <div role="tabpanel" id="bo-panel" [attr.aria-labelledby]="'bo-pestana-' + tab()">
        @if (tab() === 'gastos') {
          <app-expenses-panel [canVoid]="true" />
        } @else {
          <app-payroll-panel />
        }
      </div>
    </div>
  `,
})
export class BackofficePage {
  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('gastos');
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  protected onKey(e: KeyboardEvent, i: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const to = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
    this.tab.set(TABS[to]!.id);
    this.buttons()[to]?.nativeElement.focus();
  }
}
