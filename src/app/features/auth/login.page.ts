import { Component, inject, input, signal } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { NgOptimizedImage } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import { AuthStore } from '../../core/auth/auth.store';
import { Button } from '../../ui/button';
import { Field, INPUT_CLASS } from '../../ui/field';

@Component({
  selector: 'app-login-page',
  imports: [FormField, Field, Button, RouterLink, NgOptimizedImage],
  template: `
    <main class="flex min-h-dvh items-center justify-center px-4 py-10">
      <div class="w-full max-w-sm">
        <header class="mb-8 text-center">
          <!-- Logo sin fondo: letras claras en el tema oscuro y tinta oscura en el claro. -->
          <img
            ngSrc="brand/logo.webp"
            width="800"
            height="267"
            priority
            alt="Continental Street Food. Un mundo de sabor"
            class="logo-sobre-oscuro mx-auto mb-6 h-auto w-full max-w-xs"
          />
          <img
            ngSrc="brand/logo-tinta.webp"
            width="800"
            height="267"
            priority
            alt="Continental Street Food. Un mundo de sabor"
            class="logo-sobre-claro mx-auto mb-6 h-auto w-full max-w-xs"
          />
          <h1 class="text-3xl font-bold">Iniciar sesión</h1>
          <p class="mt-2 text-muted">
            Entra con el usuario y la clave que te dio el administrador.
          </p>
        </header>

        <form
          class="flex flex-col gap-4 overflow-hidden rounded-2xl border border-line bg-surface p-6 shadow-sm"
          (submit)="onSubmit($event)"
          novalidate
        >
          @if (error()) {
            <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
              <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
            </p>
          }

          <app-field inputId="usuario" label="Usuario" [error]="fieldError('username')">
            <input
              id="usuario"
              [formField]="f.username"
              [class]="inputClass"
              autocomplete="username"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              aria-describedby="usuario-ayuda"
              [attr.aria-invalid]="!!fieldError('username')"
            />
          </app-field>

          <app-field inputId="clave" label="Clave" [error]="fieldError('password')">
            <div class="relative">
              <input
                id="clave"
                [formField]="f.password"
                [type]="showPassword() ? 'text' : 'password'"
                [class]="inputClass + ' pr-24'"
                autocomplete="current-password"
                aria-describedby="clave-ayuda"
                [attr.aria-invalid]="!!fieldError('password')"
              />
              <button
                type="button"
                class="absolute inset-y-0 right-1 my-1 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-surface-muted"
                [attr.aria-pressed]="showPassword()"
                (click)="showPassword.set(!showPassword())"
              >
                {{ showPassword() ? 'Ocultar' : 'Mostrar' }}
              </button>
            </div>
          </app-field>

          <button appButton type="submit" size="lg" [block]="true" [loading]="sending()">
            {{ sending() ? 'Entrando…' : 'Entrar' }}
          </button>
        </form>

        <p class="mt-6 text-center text-sm text-muted">
          ¿Olvidaste tu clave? Pídele al administrador que te asigne una nueva.
          <br />
          <a routerLink="/estado" class="font-semibold text-primary underline"
            >Estado del sistema</a
          >
        </p>
      </div>
    </main>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  /** A dónde volver después de entrar (?vuelta=/admin/usuarios). */
  readonly vuelta = input<string | undefined>();

  protected readonly inputClass = INPUT_CLASS;
  protected readonly model = signal({ username: '', password: '' });
  protected readonly f = form(this.model, (p) => {
    required(p.username, { message: 'Escribe tu usuario' });
    required(p.password, { message: 'Escribe tu clave' });
  });
  protected readonly showPassword = signal(false);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected fieldError(name: 'username' | 'password'): string | null {
    const state = this.f[name]();
    if (!state.touched()) return null;
    return state.errors()[0]?.message ?? null;
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    this.error.set(null);
    await submit(this.f, async () => {
      this.sending.set(true);
      try {
        await this.auth.login(this.model().username, this.model().password);
        const target = this.safeReturn() ?? this.auth.home();
        await this.router.navigateByUrl(target);
      } catch (e) {
        this.error.set(toApiError(e).message);
        // Se borra la clave sin marcar el campo en rojo: el mensaje de arriba ya explica qué pasó.
        this.f.password().reset('');
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }

  /** Solo rutas internas: nunca redirige a otro sitio. */
  private safeReturn(): string | null {
    const v = this.vuelta();
    return v && v.startsWith('/') && !v.startsWith('//') && !this.auth.user()?.mustChangePassword
      ? v
      : null;
  }
}
