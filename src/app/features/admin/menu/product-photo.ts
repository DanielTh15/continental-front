import { Component, computed, DestroyRef, inject, input, model, signal } from '@angular/core';
import type { ImageUrls } from '../../../core/api/types';
import { Button } from '../../../ui/button';

/** Lo que se hará con la foto al guardar el producto. */
export type PhotoChange = { kind: 'keep' } | { kind: 'set'; file: File } | { kind: 'remove' };

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Mismo criterio que la API: el contenido real del archivo (sus primeros bytes), no la extensión. */
export async function photoProblem(file: File): Promise<string | null> {
  if (file.size > MAX_PHOTO_BYTES)
    return 'La foto pesa más de 5 MB. Elige una más liviana o redúcela antes de subirla.';
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const at = (i: number, ...bytes: number[]) => bytes.every((x, k) => b[i + k] === x);
  const ok =
    at(0, 0xff, 0xd8, 0xff) ||
    at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ||
    (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50));
  return ok ? null : 'Solo se aceptan fotos JPG, PNG o WebP.';
}

/**
 * Foto opcional del producto en su diálogo: muestra la actual (o el aviso de que la carta usa el
 * respaldo de la categoría), deja elegir otra o quitarla. No sube nada: el diálogo aplica el cambio
 * al guardar, junto con lo demás.
 */
@Component({
  selector: 'app-product-photo',
  imports: [Button],
  template: `
    <section aria-labelledby="producto-foto" class="flex flex-col gap-2">
      <h3 id="producto-foto" class="text-sm font-semibold">Foto (opcional)</h3>
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div
          class="flex aspect-[4/3] w-40 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-muted"
        >
          @if (preview(); as src) {
            <img [src]="src" alt="" width="160" height="120" class="size-full object-cover" />
          } @else {
            <span class="px-3 text-center text-sm text-muted">Sin foto</span>
          }
        </div>
        <div class="flex flex-col gap-2">
          <p id="producto-foto-ayuda" class="text-sm text-muted" aria-live="polite">
            @if (problem(); as p) {
              <span class="text-danger"><span aria-hidden="true">! </span>{{ p }}</span>
            } @else if (change().kind === 'set') {
              Se sube al guardar.
            } @else if (change().kind === 'remove') {
              Se quita al guardar. La carta mostrará el color de la categoría.
            } @else if (current()) {
              Así se ve en la carta.
            } @else {
              JPG, PNG o WebP de hasta 5 MB. Sin foto, la carta usa el color de la categoría.
            }
          </p>
          <div class="flex flex-wrap gap-2">
            <label
              class="inline-flex min-h-13 cursor-pointer items-center rounded-xl border border-line bg-surface px-4 font-semibold hover:bg-surface-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary"
            >
              {{ hasPhoto() ? 'Cambiar foto' : 'Elegir foto' }}
              <input
                type="file"
                class="sr-only"
                accept="image/jpeg,image/png,image/webp"
                aria-describedby="producto-foto-ayuda"
                (change)="pick($event)"
              />
            </label>
            @if (hasPhoto()) {
              <button appButton variant="ghost" type="button" (click)="remove()">
                Quitar foto
              </button>
            } @else if (change().kind === 'remove') {
              <button appButton variant="ghost" type="button" (click)="undo()">Deshacer</button>
            }
          </div>
        </div>
      </div>
    </section>
  `,
})
export class ProductPhoto {
  /** Foto guardada del producto (null si no tiene o si es nuevo). */
  readonly current = input<ImageUrls | null>(null);
  readonly change = model<PhotoChange>({ kind: 'keep' });

  protected readonly problem = signal<string | null>(null);
  private readonly picked = signal<string | null>(null);

  protected readonly preview = computed(() => {
    const c = this.change();
    if (c.kind === 'set') return this.picked();
    if (c.kind === 'remove') return null;
    return this.current()?.small ?? null;
  });
  protected readonly hasPhoto = computed(() => this.preview() !== null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revoke());
  }

  private revoke() {
    const url = this.picked();
    if (url) URL.revokeObjectURL(url);
    this.picked.set(null);
  }

  protected async pick(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = await photoProblem(file);
    this.problem.set(problem);
    if (problem) return;
    this.revoke();
    this.picked.set(URL.createObjectURL(file));
    this.change.set({ kind: 'set', file });
  }

  protected remove() {
    this.problem.set(null);
    this.revoke();
    this.change.set(this.current() ? { kind: 'remove' } : { kind: 'keep' });
  }

  protected undo() {
    this.change.set({ kind: 'keep' });
  }
}
