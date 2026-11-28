import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';

/** Pantalla de cocina: a pantalla completa, sin navegación (se usa en un monitor o una TV). */
@Component({
  selector: 'app-kitchen-home-page',
  imports: [EmptyState, Button, RouterLink],
  template: `
    <main class="flex min-h-dvh flex-col gap-6 px-4 py-6">
      <header class="flex items-center justify-between gap-4">
        <h1 class="text-2xl font-bold">Cocina · {{ auth.session()?.tenant?.name }}</h1>
        <div class="flex gap-2">
          @if (auth.role() !== 'COCINA') {
            <a appButton variant="secondary" routerLink="/">Volver</a>
          }
          <button appButton variant="secondary" type="button" (click)="auth.logout()">Salir</button>
        </div>
      </header>
      <app-empty-state
        icon="👨‍🍳"
        title="Las comandas llegan en la Fase 3"
        text="Aquí se verán las comandas en tiempo real, con colores por tiempo de espera y sonido."
      />
    </main>
  `,
})
export class KitchenHomePage {
  protected readonly auth = inject(AuthStore);
}
