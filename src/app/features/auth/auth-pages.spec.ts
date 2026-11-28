import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { a11yViolations } from '../../../testing/a11y';
import { AuthStore } from '../../core/auth/auth.store';
import { fakeSession, fakeSessionResponse } from '../../core/auth/testing';
import { ChangePasswordPage } from './change-password.page';
import { LoginPage } from './login.page';

function type(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

/** Deja terminar las promesas del envío (HTTP → acción del formulario) y vuelve a pintar. */
async function settle(fixture: { whenStable: () => Promise<unknown> }) {
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  }
}

describe('pantallas de sesión', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  describe('login', () => {
    async function render() {
      const fixture = TestBed.createComponent(LoginPage);
      await fixture.whenStable();
      return { fixture, el: fixture.nativeElement as HTMLElement };
    }

    it('no tiene problemas de accesibilidad (axe)', async () => {
      const { el } = await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('sin datos, explica qué falta en cada campo y no llama a la API', async () => {
      const { fixture, el } = await render();
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      expect(el.textContent).toContain('Escribe tu usuario');
      expect(el.textContent).toContain('Escribe tu clave');
      expect(el.querySelector('#usuario')!.getAttribute('aria-invalid')).toBe('true');
      http.expectNone('/api/auth/login');
    });

    it('muestra el mensaje de la API en español y borra la clave', async () => {
      const { fixture, el } = await render();
      type(el, '#usuario', 'ana');
      type(el, '#clave', 'mala');
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      http
        .expectOne('/api/auth/login')
        .flush(
          { code: 'CREDENCIALES_INVALIDAS', message: 'Usuario o clave incorrectos.' },
          { status: 401, statusText: 'Unauthorized' },
        );
      await settle(fixture);
      expect(el.querySelector('[role="alert"]')!.textContent).toContain(
        'Usuario o clave incorrectos.',
      );
      expect(el.querySelector<HTMLInputElement>('#clave')!.value).toBe('');
      // Un solo mensaje: el campo vacío no se marca en rojo con "Escribe tu clave".
      expect(el.textContent).not.toContain('Escribe tu clave');
    });

    it('sin conexión lo dice claramente', async () => {
      const { fixture, el } = await render();
      type(el, '#usuario', 'ana');
      type(el, '#clave', 'x');
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      http.expectOne('/api/auth/login').error(new ProgressEvent('error'), { status: 0 });
      await settle(fixture);
      expect(el.querySelector('[role="alert"]')!.textContent).toContain(
        'No hay conexión con el servidor',
      );
    });

    it('al entrar lleva a la pantalla del rol', async () => {
      const { fixture, el } = await render();
      type(el, '#usuario', 'maria');
      type(el, '#clave', 'Clave1234');
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      http.expectOne('/api/auth/login').flush(fakeSessionResponse('MESERO'));
      await settle(fixture);
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/mesas');
    });

    it('la clave se puede mostrar y ocultar', async () => {
      const { fixture, el } = await render();
      const toggle = [...el.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Mostrar'),
      )!;
      expect(el.querySelector('#clave')!.getAttribute('type')).toBe('password');
      toggle.click();
      await fixture.whenStable();
      expect(el.querySelector('#clave')!.getAttribute('type')).toBe('text');
      expect(toggle.getAttribute('aria-pressed')).toBe('true');
    });
  });

  describe('cambiar la clave', () => {
    async function render() {
      const pending = fakeSession('MESERO');
      pending.user.mustChangePassword = true;
      pending.user.username = 'maria';
      TestBed.inject(AuthStore).session.set(pending);
      const fixture = TestBed.createComponent(ChangePasswordPage);
      await fixture.whenStable();
      return { fixture, el: fixture.nativeElement as HTMLElement };
    }

    it('con clave temporal, pide crear una propia; accesible (axe)', async () => {
      const { el } = await render();
      expect(el.querySelector('h1')!.textContent).toContain('Crea tu clave');
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('muestra en vivo qué requisitos cumple y que las claves coincidan', async () => {
      const { fixture, el } = await render();
      type(el, '#nueva', 'maria2026');
      await fixture.whenStable();
      const rules = [...el.querySelectorAll('#reglas li')].map((li) =>
        li.textContent?.replace(/\s+/g, ' ').trim(),
      );
      expect(rules).toEqual([
        '✓ Al menos 8 caracteres (cumple)',
        '✓ Letras y números (cumple)',
        '○ No contiene tu usuario (falta)',
      ]);
      type(el, '#repetir', 'otra');
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      expect(el.textContent).toContain('Las dos claves no coinciden');
      http.expectNone('/api/auth/change-password');
    });
  });
});
