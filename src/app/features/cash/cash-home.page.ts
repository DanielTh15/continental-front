import { Component } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { PageHeader } from '../../ui/page-header';

@Component({
  selector: 'app-cash-home-page',
  imports: [EmptyState, PageHeader],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header title="Caja" description="Abrir turno, cobrar y cerrar a ciegas." />
      <app-empty-state
        icon="💵"
        title="La caja llega en la Fase 4"
        text="Aquí vas a abrir el turno con la base, cobrar (parcial, dividido, con propina) y hacer el cierre a ciegas paso a paso."
      />
    </div>
  `,
})
export class CashHomePage {}
