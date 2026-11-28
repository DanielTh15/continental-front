import { Component } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';

@Component({
  selector: 'app-tables-home-page',
  imports: [EmptyState, PageHeader],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header title="Mesas" description="Las mesas del salón y sus pedidos." />
      <app-empty-state
        icon="🍽"
        title="Las mesas llegan en la Fase 2"
        text="Primero verás el salón y la carta; en la Fase 3 podrás tomar pedidos desde aquí, también sin WiFi."
      />
    </div>
  `,
})
export class TablesHomePage {}
