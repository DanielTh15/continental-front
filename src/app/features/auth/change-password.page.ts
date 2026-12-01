import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, required, submit, validate } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import { AuthStore } from '../../core/auth/auth.store';
import { Button } from '../../ui/button';
import { Field, INPUT_CLASS } from '../../ui/field';
import { ToastService } from '../../ui/toast';

@Component({
  selector: 'app-change-password-page',
  imports: [FormField, Field, Button],
  template: `
    <main class="flex min-h-dvh items-center justify-center px-4 py-10">
      <div class="w-full max-w-md">
        <header class="mb-6">
          <h1 class="text-3xl font-bold">
            {{ mandatory() ? 'Crea tu clave' : 'Cambiar mi clave' }}
          </h1>
          <p class="mt-2 text-muted">
            @if (mandatory()) {
              Entraste con una clave temporal. Antes de seguir, crea una clave que solo tú conozcas.
            } @else {
              Al cambiarla, se cierran tus sesiones en otros equipos.
            }
          </p>
        </header>

        <form
          class="flex flex-col gap-4 rounded-3xl border border-line bg-surface shadow-md p-6"
          (submit)="onSubmit($event)"
          novalidate
        >
          @if (error()) {
            <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
              <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
            </p>
          }

          <app-field
            inputId="actual"
            [label]="mandatory() ? 'Clave temporal' : 'Clave actual'"
            [error]="fieldError('current')"
          >
            <input
              id="actual"
              type="password"
              [formField]="f.current"
              [class]="inputClass"
              autocomplete="current-password"
              aria-describedby="actual-ayuda"
              [attr.aria-invalid]="!!fieldError('current')"
            />
          </app-field>

          <app-field inputId="nueva" label="Clave nueva" [error]="fieldError('next')">
            <input
              id="nueva"
              type="password"
              [formField]="f.next"
              [class]="inputClass"
              autocomplete="new-password"
              aria-describedby="nueva-ayuda reglas"
              [attr.aria-invalid]="!!fieldError('next')"
            />
          </app-field>

          <ul id="reglas" class="flex flex-col gap-1 text-sm" aria-label="Requisitos de la clave">
            @for (rule of rules(); track rule.text) {
              <li [class.text-success]="rule.ok" [class.text-muted]="!rule.ok">
                <span aria-hidden="true">{{ rule.ok ? '✓' : '○' }}</span> {{ rule.text }}
                <span class="sr-only">{{ rule.ok ? '(cumple)' : '(falta)' }}</span>
              </li>
            }
          </ul>

          <app-field inputId="repetir" label="Repite la clave nueva" [error]="fieldError('repeat')">
            <input
              id="repetir"
              type="password"
              [formField]="f.repeat"
              [class]="inputClass"
              autocomplete="new-password"
              aria-describedby="repetir-ayuda"
              [attr.aria-invalid]="!!fieldError('repeat')"
            />
          </app-field>

          <button appButton type="submit" size="lg" [block]="true" [loading]="sending()">
            Guardar clave
          </button>
          @if (mandatory()) {
            <button appButton type="button" variant="ghost" [block]="true" (click)="auth.logout()">
              Salir
            </button>
          } @else {
            <button appButton type="button" variant="ghost" [block]="true" (click)="back()">
              Cancelar
            </button>
          }
        </form>
      </div>
    </main>
  `,
})
export class ChangePasswordPage {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  protected readonly inputClass = INPUT_CLASS;
  protected readonly mandatory = computed(() => this.auth.user()?.mustChangePassword === true);
  protected readonly model = signal({ current: '', next: '', repeat: '' });
  protected readonly f = form(this.model, (p) => {
    required(p.current, { message: 'Escribe tu clave actual' });
    required(p.next, { message: 'Escribe la clave nueva' });
    validate(p.next, ({ value }) =>
      this.ruleFailures(value()).length
        ? { kind: 'reglas', message: 'La clave nueva no cumple los requisitos' }
        : undefined,
    );
    validate(p.repeat, ({ value, valueOf }) =>
      value() !== valueOf(p.next)
        ? { kind: 'repetir', message: 'Las dos claves no coinciden' }
        : undefined,
    );
  });
  protected readonly rules = computed(() => {
    const v = this.model().next;
    const user = this.auth.user()?.username ?? '';
    return [
      { text: 'Al menos 8 caracteres', ok: v.length >= 8 },
      { text: 'Letras y números', ok: /\p{L}/u.test(v) && /\d/.test(v) },
      {
        text: 'No contiene tu usuario',
        ok: v.length > 0 && !v.toLowerCase().includes(user.toLowerCase()),
      },
    ];
  });
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  private ruleFailures(v: string) {
    const user = this.auth.user()?.username ?? '';
    return [
      v.length >= 8,
      /\p{L}/u.test(v) && /\d/.test(v),
      !v.toLowerCase().includes(user.toLowerCase()),
    ].filter((ok) => !ok);
  }

  protected fieldError(name: 'current' | 'next' | 'repeat'): string | null {
    const state = this.f[name]();
    return state.touched() ? (state.errors()[0]?.message ?? null) : null;
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    this.error.set(null);
    await submit(this.f, async () => {
      this.sending.set(true);
      try {
        await this.auth.changePassword(this.model().current, this.model().next);
        this.toasts.show('Clave actualizada.');
        await this.router.navigateByUrl(this.auth.home());
      } catch (e) {
        this.error.set(toApiError(e).message);
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }

  protected back() {
    void this.router.navigateByUrl(this.auth.home());
  }
}
