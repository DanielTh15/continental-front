import { Component, computed, inject } from '@angular/core';
import { WaiterData } from './waiter-data';

/** "● Carta al día" / "⟳ Actualizando" / "! Sin conexión": siempre icono + texto + color. */
@Component({
  selector: 'app-sync-status',
  template: `
    <p
      class="inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-semibold"
      [class]="tone()"
      role="status"
    >
      <span aria-hidden="true">{{ view().icon }}</span>{{ view().text }}
      @if (canRetry()) {
        <button type="button" class="min-h-11 px-1 underline" (click)="data.refresh()">
          Reintentar
        </button>
      }
    </p>
  `,
})
export class SyncStatus {
  protected readonly data = inject(WaiterData);
  protected readonly canRetry = computed(() => ['offline', 'error'].includes(this.data.state()));
  protected readonly view = computed(() => {
    switch (this.data.state()) {
      case 'fresh':
        return { icon: '●', text: 'Carta al día' };
      case 'loading':
        return { icon: '⟳', text: 'Actualizando…' };
      case 'offline':
        return {
          icon: '!',
          text: this.data.data() ? 'Sin conexión · copia guardada' : 'Sin conexión',
        };
      default:
        return { icon: '!', text: 'No se pudo actualizar' };
    }
  });
  protected readonly tone = computed(
    () =>
      ({
        fresh: 'border-success bg-success-soft text-text',
        loading: 'border-warning bg-warning-soft text-text',
        offline: 'border-warning bg-warning-soft text-text',
        error: 'border-danger bg-danger-soft text-text',
      })[this.data.state()],
  );
}
