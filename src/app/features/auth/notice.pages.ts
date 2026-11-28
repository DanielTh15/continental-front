import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';

@Component({
  selector: 'app-forbidden-page',
  imports: [EmptyState, Button, RouterLink],
  template: `
    <main class="mx-auto flex min-h-dvh max-w-lg items-center px-4">
      <app-empty-state
        icon="🔒"
        title="No tienes permiso para ver esta pantalla"
        text="Tu rol no incluye esta parte del sistema. Si crees que deberías verla, habla con el administrador."
      >
        <a appButton routerLink="/">Ir a mi inicio</a>
      </app-empty-state>
    </main>
  `,
})
export class ForbiddenPage {}

@Component({
  selector: 'app-tenant-inactive-page',
  imports: [EmptyState, Button],
  template: `
    <main class="mx-auto flex min-h-dvh max-w-lg items-center px-4">
      <app-empty-state
        icon="⏸"
        [title]="title()"
        text="Mientras esté desactivado no se puede operar. Los datos no se borran. Habla con el administrador de la plataforma."
      >
        <button appButton variant="secondary" type="button" (click)="auth.logout()">Salir</button>
      </app-empty-state>
    </main>
  `,
})
export class TenantInactivePage {
  protected readonly auth = inject(AuthStore);
  protected readonly title = computed(
    () => `${this.auth.session()?.tenant?.name ?? 'Este restaurante'} está desactivado`,
  );
}
