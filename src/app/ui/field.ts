import { Component, input } from '@angular/core';

/** Estilo común de los campos de texto (grandes, con foco visible). */
export const INPUT_CLASS =
  'block w-full min-h-12 rounded-2xl border-2 border-line bg-surface px-4 text-base text-text ' +
  'transition-colors placeholder:text-muted focus:border-primary aria-[invalid=true]:border-danger';

/**
 * Etiqueta + campo + ayuda + error, con los ids enlazados para lectores de pantalla.
 * El <input> se proyecta y debe llevar id="{{ inputId }}" y aria-describedby="{{ inputId }}-ayuda".
 * (Se llama `inputId` y no `id` para no repetir el id en el propio <app-field>: ids duplicados
 * rompen la etiqueta y los lectores de pantalla.)
 */
@Component({
  selector: 'app-field',
  template: `
    <div class="flex flex-col gap-1.5">
      <label [for]="inputId()" class="text-sm font-semibold">{{ label() }}</label>
      <ng-content />
      <p
        [id]="inputId() + '-ayuda'"
        class="text-sm"
        [class.text-danger]="!!error()"
        [class.text-muted]="!error()"
      >
        @if (error()) {
          <span aria-hidden="true">! </span>{{ error() }}
        } @else if (hint()) {
          {{ hint() }}
        }
      </p>
    </div>
  `,
})
export class Field {
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly hint = input<string | null>(null);
  readonly error = input<string | null>(null);
}
