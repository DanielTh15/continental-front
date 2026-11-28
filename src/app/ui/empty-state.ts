import { Component, input } from '@angular/core';

/** Estado vacío que dice qué hacer, no solo que no hay nada. */
@Component({
  selector: 'app-empty-state',
  template: `
    <div
      class="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center"
    >
      @if (icon()) {
        <span class="text-4xl" aria-hidden="true">{{ icon() }}</span>
      }
      <h2 class="text-lg font-bold">{{ title() }}</h2>
      @if (text()) {
        <p class="max-w-md text-muted">{{ text() }}</p>
      }
      <ng-content />
    </div>
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly text = input<string | null>(null);
  readonly icon = input<string | null>(null);
}
