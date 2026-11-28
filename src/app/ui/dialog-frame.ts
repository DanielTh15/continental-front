import { DialogRef } from '@angular/cdk/dialog';
import { Component, inject, input } from '@angular/core';

/**
 * Marco común de los diálogos (CDK Dialog: foco atrapado, Escape cierra, vuelve el foco al salir).
 * En el celular se muestra como hoja inferior a todo lo ancho.
 */
@Component({
  selector: 'app-dialog-frame',
  template: `
    <section
      class="flex max-h-[90dvh] w-full flex-col rounded-t-2xl border border-line bg-surface text-text shadow-xl sm:rounded-2xl"
      aria-labelledby="dialogo-titulo"
    >
      <header class="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 id="dialogo-titulo" class="text-xl font-bold">{{ title() }}</h2>
          @if (subtitle()) {
            <p class="text-sm text-muted">{{ subtitle() }}</p>
          }
        </div>
        <button
          type="button"
          class="min-h-11 min-w-11 rounded-xl text-2xl leading-none hover:bg-surface-muted"
          aria-label="Cerrar"
          (click)="close()"
        >
          ×
        </button>
      </header>
      <div class="overflow-y-auto px-5 py-4"><ng-content /></div>
      <footer
        class="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end"
      >
        <ng-content select="[actions]" />
      </footer>
    </section>
  `,
})
export class DialogFrame {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  private readonly ref = inject(DialogRef, { optional: true });

  close() {
    this.ref?.close();
  }
}

/** Opciones comunes para abrir un diálogo. */
export const DIALOG_CONFIG = {
  panelClass: 'pos-dialog',
  backdropClass: 'pos-dialog-backdrop',
  autoFocus: 'first-tabbable',
  restoreFocus: true,
} as const;
