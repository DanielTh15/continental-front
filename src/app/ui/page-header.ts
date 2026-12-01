import { Component, input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  template: `
    <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold sm:text-3xl">
          {{ title() }}
          @if (accent()) {
            <span class="text-primary">{{ ' ' + accent() }}</span>
          }
        </h1>
        @if (description()) {
          <p class="mt-1 text-muted">{{ description() }}</p>
        }
      </div>
      <div class="flex flex-wrap gap-2"><ng-content /></div>
    </header>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  /** Segunda parte del título, en el color principal (títulos en dos tonos). */
  readonly accent = input<string | null>(null);
}
