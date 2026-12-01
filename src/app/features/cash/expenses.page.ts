import { Component } from '@angular/core';
import { ExpensesPanel } from '../backoffice/expenses.panel';
import { PageHeader } from '../../ui/page-header';

/** Caja → Gastos: el cajero registra lo que paga del efectivo (no anula: eso lo hace el administrador). */
@Component({
  selector: 'app-cash-expenses-page',
  imports: [PageHeader, ExpensesPanel],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header title="Gastos" description="Lo que se paga con el efectivo de la caja." />
      <app-expenses-panel />
    </div>
  `,
})
export class CashExpensesPage {}
