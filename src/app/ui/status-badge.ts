import { Component, computed, input } from '@angular/core';

/** ok, pendiente, error; `off` = apagado a propósito (desactivado), sin alarma. */
export type StatusTone = 'ok' | 'pending' | 'error' | 'off';

/** Estado con icono + texto + color (nunca solo color). */
@Component({
  selector: 'app-status-badge',
  template: `
    <span
      class="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold"
      [class]="toneClass()"
    >
      <span aria-hidden="true">{{ icon() }}</span>
      <span>{{ label() }}</span>
    </span>
  `,
})
export class StatusBadge {
  readonly tone = input.required<StatusTone>();
  readonly label = input.required<string>();

  protected readonly icon = computed(
    () => ({ ok: '✓', pending: '⟳', error: '!', off: '○' })[this.tone()],
  );
  protected readonly toneClass = computed(
    () =>
      ({
        ok: 'border-success bg-success-soft text-text',
        pending: 'border-warning bg-warning-soft text-text',
        error: 'border-danger bg-danger-soft text-text',
        off: 'border-line bg-surface-muted text-text',
      })[this.tone()],
  );
}
