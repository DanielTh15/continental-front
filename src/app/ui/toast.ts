import { Component, inject, Service, signal } from '@angular/core';

export type ToastTone = 'ok' | 'error' | 'info';

export interface Toast {
  id: number;
  tone: ToastTone;
  text: string;
}

/** Como mucho 3 avisos a la vista: el más viejo sale primero (no tapan la pantalla). */
export const MAX_TOASTS = 3;

/** Avisos cortos ("Clave actualizada ✓"). Los lectores de pantalla los anuncian. */
@Service()
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private next = 1;

  show(text: string, tone: ToastTone = 'ok', ms = 5000) {
    const id = this.next++;
    this.toasts.update((list) => [...list, { id, tone, text }].slice(-MAX_TOASTS));
    setTimeout(() => this.dismiss(id), ms);
  }

  dismiss(id: number) {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}

const ICON: Record<ToastTone, string> = { ok: '✓', error: '!', info: 'i' };
const TONE: Record<ToastTone, string> = {
  ok: 'border-success bg-success-soft',
  error: 'border-danger bg-danger-soft',
  info: 'border-primary bg-primary-soft',
};

@Component({
  selector: 'app-toast-outlet',
  template: `
    <div
      class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
      aria-live="polite"
      role="status"
    >
      @for (t of toasts.toasts(); track t.id) {
        <div
          class="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border-2 px-4 py-3 text-text shadow-lg"
          [class]="tone(t.tone)"
        >
          <span aria-hidden="true" class="font-bold">{{ icon(t.tone) }}</span>
          <p class="flex-1">{{ t.text }}</p>
          <button type="button" class="font-semibold underline" (click)="toasts.dismiss(t.id)">
            Cerrar
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastOutlet {
  protected readonly toasts = inject(ToastService);
  protected icon = (t: ToastTone) => ICON[t];
  protected tone = (t: ToastTone) => TONE[t];
}
