import { Component, inject, input } from '@angular/core';
import type { ReorderKind } from '../../../core/api/types';
import { MenuEditor } from './menu-editor';

/** Subir / bajar un elemento en su lista (con teclado y lector de pantalla, sin arrastrar). */
@Component({
  selector: 'app-move-buttons',
  template: `
    <span class="inline-flex gap-1">
      <button
        type="button"
        class="min-h-11 min-w-11 rounded-xl border border-line bg-surface text-lg hover:bg-surface-muted disabled:opacity-40"
        [disabled]="index() === 0 || editor.busy()"
        [attr.aria-label]="'Subir ' + name()"
        (click)="editor.move(kind(), ids(), index(), -1)"
      >
        <span aria-hidden="true">↑</span>
      </button>
      <button
        type="button"
        class="min-h-11 min-w-11 rounded-xl border border-line bg-surface text-lg hover:bg-surface-muted disabled:opacity-40"
        [disabled]="index() === ids().length - 1 || editor.busy()"
        [attr.aria-label]="'Bajar ' + name()"
        (click)="editor.move(kind(), ids(), index(), 1)"
      >
        <span aria-hidden="true">↓</span>
      </button>
    </span>
  `,
})
export class MoveButtons {
  protected readonly editor = inject(MenuEditor);
  readonly kind = input.required<ReorderKind>();
  readonly ids = input.required<readonly string[]>();
  readonly index = input.required<number>();
  readonly name = input.required<string>();
}
