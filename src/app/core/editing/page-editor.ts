import { Dialog } from '@angular/cdk/dialog';
import type { ComponentType } from '@angular/cdk/portal';
import { HttpClient } from '@angular/common/http';
import { inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../auth/auth.store';
import { toApiError } from '../api/api-error';
import { DIALOG_CONFIG } from '../../ui/dialog-frame';
import { ToastService } from '../../ui/toast';

/**
 * Base de las pantallas de administración que cambian datos y recargan (carta, salón, medios de
 * pago): un cambio a la vez, aviso del resultado y recarga desde la API (la fuente de verdad).
 */
export abstract class PageEditor {
  protected readonly http = inject(HttpClient);
  private readonly dialog = inject(Dialog);
  private readonly toasts = inject(ToastService);

  readonly readOnly = inject(AuthStore).readOnly;
  /** Mientras corre una acción, los botones de cambio se deshabilitan (evita dobles toques). */
  readonly busy = signal(false);

  /** Vuelve a pedir los datos de la pantalla. */
  protected abstract reload(): void;

  async run(action: () => Promise<unknown>, done?: string): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    try {
      await action();
      if (done) this.toasts.show(done);
      return true;
    } catch (e) {
      this.toasts.show(toApiError(e).message, 'error', 8000);
      return false;
    } finally {
      this.busy.set(false);
      this.reload();
    }
  }

  patch(url: string, body: object, done?: string) {
    return this.run(() => firstValueFrom(this.http.patch(url, body)), done);
  }

  post(url: string, body: object, done?: string) {
    return this.run(() => firstValueFrom(this.http.post(url, body)), done);
  }

  /** Intercambia un elemento con su vecino y manda la lista completa en el orden nuevo. */
  reorder(url: string, extra: object, ids: readonly string[], index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= ids.length) return Promise.resolve(false);
    const next = [...ids];
    [next[index], next[to]] = [next[to]!, next[index]!];
    return this.post(url, { ...extra, ids: next });
  }

  /** Abre un formulario. Se cierra con el aviso (texto) si guardó algo, o sin nada si se canceló. */
  open<D>(component: ComponentType<unknown>, data: D): void {
    this.dialog
      .open<string, D>(component, { ...DIALOG_CONFIG, data })
      .closed.subscribe((message) => {
        if (message === undefined) return;
        this.reload();
        if (message) this.toasts.show(message);
      });
  }
}
