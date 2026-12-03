import { Component, input, model, signal } from '@angular/core';
import type { AppliedCode } from './cart';

/**
 * «¿Tienes un código de descuento?»: el cliente lo escribe y la carta lo revisa (sin gastar cupo;
 * el cupo se gasta al enviar el pedido). Solo descuenta los platos normales, no las promociones.
 */
@Component({
  selector: 'carta-discount-field',
  template: `
    @if (code(); as c) {
      <div
        class="flex min-h-14 items-center justify-between gap-3 rounded-[16px] border-2 border-primary px-4"
      >
        <p class="text-[15px] font-bold">
          Código {{ c.code }} · {{ c.percent }} % menos
          @if (!applies()) {
            <span class="block text-[13px] font-normal text-muted"
              >No aplica a productos en promoción o combo.</span
            >
          }
        </p>
        <button
          type="button"
          class="btn min-h-12 rounded-full px-4 text-[14px] font-semibold underline"
          (click)="code.set(null)"
        >
          Quitar<span class="sr-only"> el código {{ c.code }}</span>
        </button>
      </div>
    } @else if (!open()) {
      <button
        type="button"
        class="btn min-h-12 self-start rounded-full px-1 text-[15px] font-bold text-primary underline"
        (click)="open.set(true)"
      >
        ¿Tienes un código de descuento?
      </button>
    } @else {
      <form class="flex flex-col gap-1.5" (submit)="$event.preventDefault(); apply()">
        <label [for]="idPrefix() + '-codigo'" class="text-[14px] font-bold"
          >Código de descuento</label
        >
        <div class="flex gap-2">
          <input
            [id]="idPrefix() + '-codigo'"
            type="text"
            autocomplete="off"
            autocapitalize="characters"
            enterkeyhint="done"
            maxlength="30"
            placeholder="Ej. CHRISTIAN"
            class="h-14 min-w-0 flex-1 rounded-full border border-control bg-surface px-5 text-[17px] font-bold uppercase placeholder:font-normal placeholder:normal-case placeholder:text-muted"
            [attr.aria-describedby]="error() ? idPrefix() + '-codigo-error' : null"
            [attr.aria-invalid]="!!error()"
            [value]="text()"
            (input)="text.set($any($event.target).value); error.set(null)"
          />
          <button
            type="submit"
            class="btn min-h-14 shrink-0 rounded-full bg-ink px-5 text-[16px] font-bold text-on-ink disabled:opacity-60"
            [disabled]="checking()"
            [attr.aria-busy]="checking()"
          >
            {{ checking() ? 'Revisando…' : 'Aplicar' }}
          </button>
        </div>
        @if (error(); as e) {
          <p [id]="idPrefix() + '-codigo-error'" class="text-[13px] font-semibold" role="alert">
            <span aria-hidden="true">! </span>{{ e }}
          </p>
        }
        <p class="text-[13px] text-muted">
          Aplica a los productos normales de la carta, no a promociones ni combos.
        </p>
      </form>
    }
  `,
  host: { class: 'flex flex-col' },
})
export class DiscountField {
  /** Código público del restaurante (para la ruta de la API). */
  readonly cartaCode = input.required<string>();
  readonly idPrefix = input('pedido');
  /** Hay platos normales en el pedido (si todo es promoción, el código no descuenta nada). */
  readonly applies = input(true);
  readonly code = model<AppliedCode | null>(null);
  protected readonly open = signal(false);
  protected readonly text = signal('');
  protected readonly checking = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async apply() {
    const raw = this.text().trim();
    if (!raw) {
      this.error.set('Escribe el código.');
      return;
    }
    this.checking.set(true);
    this.error.set(null);
    try {
      const res = await fetch(
        `/api/public/carta/${encodeURIComponent(this.cartaCode())}/descuentos/${encodeURIComponent(raw)}`,
        { headers: { accept: 'application/json' } },
      );
      const body = (await res.json().catch(() => null)) as
        (AppliedCode & { message?: unknown }) | null;
      if (!res.ok || !body) {
        this.error.set(
          typeof body?.message === 'string' ? body.message : 'Ese código no existe o ya se agotó.',
        );
        return;
      }
      this.code.set({ code: body.code, percent: body.percent });
      this.text.set('');
      this.open.set(false);
    } catch {
      this.error.set('No hay conexión. Revisa el internet e inténtalo de nuevo.');
    } finally {
      this.checking.set(false);
    }
  }
}
