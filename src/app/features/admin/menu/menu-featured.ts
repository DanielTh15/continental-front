import { Component, inject } from '@angular/core';
import { MoveButtons } from '../../../ui/move-buttons';
import { Button } from '../../../ui/button';
import { MAX_FEATURED, MenuEditor } from './menu-editor';

/**
 * Destacados en la carta pública: los platos del carrusel de la portada, en su orden (hasta 5).
 * Se eligen con "Destacar en la carta" en cada producto; aquí se ordenan o se quitan.
 */
@Component({
  selector: 'app-menu-featured',
  imports: [MoveButtons, Button],
  template: `
    <section
      aria-labelledby="destacados-titulo"
      class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-4"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="destacados-titulo" class="text-lg font-bold">Destacados en la carta</h2>
        <p class="text-sm text-muted">{{ editor.featured().length }} de {{ max }}</p>
      </div>
      @if (editor.featured().length === 0) {
        <p class="text-sm text-muted">
          Ninguno elegido: la carta muestra en la portada un plato con foto y descripción. Toca
          «Destacar en la carta» en un producto para elegir hasta {{ max }}; si eliges más de uno,
          la portada los va rotando.
        </p>
      } @else {
        <ol class="flex flex-col gap-2">
          @for (p of editor.featured(); track p.id; let i = $index) {
            <li class="flex flex-wrap items-center gap-3 rounded-xl bg-background px-3 py-2">
              <span class="w-6 text-center font-bold tabular-nums" aria-hidden="true">{{
                i + 1
              }}</span>
              @if (p.photo) {
                <img
                  [src]="p.photo.small"
                  alt=""
                  width="64"
                  height="48"
                  class="h-10 w-14 shrink-0 rounded-lg object-cover"
                />
              }
              <span class="min-w-0 flex-1 font-semibold">
                {{ p.name }}
                <span class="font-normal text-muted">· {{ categoryOf(p.categoryId) }}</span>
                @if (p.isSoldOut || !p.isActive) {
                  <span class="block text-sm font-normal text-muted"
                    >{{ p.isActive ? 'Agotado' : 'Desactivado' }}: no sale en la carta hasta que
                    vuelva.</span
                  >
                }
              </span>
              @if (!editor.readOnly()) {
                <app-move-buttons
                  [index]="i"
                  [count]="editor.featured().length"
                  [name]="p.name"
                  [busy]="editor.busy()"
                  (moved)="editor.moveFeatured(i, $event)"
                />
                <button
                  appButton
                  variant="ghost"
                  type="button"
                  [disabled]="editor.busy()"
                  [attr.aria-label]="'Quitar de destacados: ' + p.name"
                  (click)="editor.toggleFeatured(p)"
                >
                  Quitar
                </button>
              }
            </li>
          }
        </ol>
      }
    </section>
  `,
})
export class MenuFeatured {
  protected readonly editor = inject(MenuEditor);
  protected readonly max = MAX_FEATURED;

  /** El nombre puede repetirse en dos categorías (Especial Fast Food): se muestra la categoría. */
  protected categoryOf(id: string) {
    return this.editor.categories().find((c) => c.id === id)?.name ?? '';
  }
}
