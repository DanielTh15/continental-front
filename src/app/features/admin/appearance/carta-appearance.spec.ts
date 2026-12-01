import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../../testing/a11y';
import { button, text } from '../../../../testing/dom';
import type { CartaThemeView, MenuAdmin } from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { fakeSession } from '../../../core/auth/testing';
import { AppearancePage } from '../appearance.page';
import { CartaAppearance, publicCartaUrl } from './carta-appearance';

const SAVED: CartaThemeView = { fondo: 'clara', color: 'tomate', version: 3, publicCode: 'demo' };
const MENU: MenuAdmin = { version: 1, stations: [], categories: [], modifierGroups: [] };

describe('Apariencia → Carta del cliente', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(saved = SAVED, session = fakeSession('ADMIN')) {
    TestBed.inject(AuthStore).session.set(session);
    const fixture = TestBed.createComponent(CartaAppearance);
    TestBed.tick();
    http.expectOne('/api/theme/carta').flush(saved);
    http.expectOne('/api/menu').flush(MENU);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const preview = () => el.querySelector<HTMLElement>('[role="img"]')!;
    const pick = async (name: string, value: string) => {
      el.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!.click();
      await fixture.whenStable();
    };
    return { fixture, el, preview, pick };
  }

  it('la vista previa cambia en vivo con el fondo y el color, antes de guardar', async () => {
    const { el, preview, pick } = await render();
    expect(preview().style.getPropertyValue('--carta-background')).toBe('#ffffff');
    expect(preview().style.getPropertyValue('--carta-primary')).toBe('#bd3018');
    const save = button(el, 'Guardar la apariencia de la carta');
    expect(save.disabled).toBe(true);

    await pick('carta-fondo', 'oscura');
    await pick('carta-color', 'verde');
    expect(preview().style.getPropertyValue('--carta-background')).toBe('#141211');
    expect(preview().style.getPropertyValue('--carta-primary')).toBe('#4ade80');
    // En el fondo oscuro, la barra "Ver pedido" y los "+" van en claro.
    expect(preview().style.getPropertyValue('--carta-ink')).toBe('#f5f1ee');
    expect(save.disabled).toBe(false);
    expect(await a11yViolations(el)).toEqual([]);

    save.click();
    const req = http.expectOne('/api/theme/carta');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ fondo: 'oscura', color: 'verde' });
    req.flush({ ...SAVED, fondo: 'oscura', color: 'verde', version: 4 });
  });

  it('color propio: avisa si no se lee, lo corrige y muestra su versión para el fondo oscuro', async () => {
    const { fixture, el, preview, pick } = await render();
    await pick('carta-color', 'propio');
    const code = el.querySelector<HTMLInputElement>('input[maxlength="7"]')!;
    code.value = 'ffb3a7';
    code.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(text(el)).toContain('El texto blanco de los botones no se lee');
    expect(text(el)).toContain('En el fondo oscuro se usa una versión más clara');
    expect(button(el, 'Guardar la apariencia de la carta').disabled).toBe(true);

    button(el, 'Corregir automáticamente').click();
    await fixture.whenStable();
    expect(text(el)).toContain('Se lee bien (contraste AA)');
    const fixed = code.value;
    expect(fixed).toMatch(/^#[0-9a-f]{6}$/);
    expect(preview().style.getPropertyValue('--carta-primary')).toBe(fixed);
    button(el, 'Guardar la apariencia de la carta').click();
    const req = http.expectOne('/api/theme/carta');
    expect(req.request.body).toEqual({ fondo: 'clara', color: fixed });
    req.flush({ ...SAVED, color: fixed });
  });

  it('un código mal escrito se explica y no deja guardar', async () => {
    const { fixture, el, pick } = await render();
    await pick('carta-color', 'propio');
    const code = el.querySelector<HTMLInputElement>('input[maxlength="7"]')!;
    code.value = '#12';
    code.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(text(el)).toContain('Escribe el código como #');
    expect(button(el, 'Guardar la apariencia de la carta').disabled).toBe(true);
  });

  it('restaurar por defecto vuelve a carbón + naranja; "Ver la carta" abre la carta pública', async () => {
    const { el, fixture } = await render({ ...SAVED, fondo: 'vainilla', color: '#7a2e8e' });
    expect(el.querySelector<HTMLInputElement>('input[value="propio"]')!.checked).toBe(true);
    button(el, 'Restaurar por defecto').click();
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('input[value="carbon"]')!.checked).toBe(true);
    expect(el.querySelector<HTMLInputElement>('input[value="naranja"]')!.checked).toBe(true);
    const link = el.querySelector<HTMLAnchorElement>('a[target="_blank"]')!;
    expect(link.getAttribute('rel')).toBe('noopener');
    expect(link.getAttribute('href')).toMatch(/\/c\/demo$/);
  });

  it('la dirección de la carta: en desarrollo, su propio servidor (4201); si no, el mismo dominio', () => {
    expect(publicCartaUrl('demo', { protocol: 'http:', hostname: 'localhost', port: '4200' })).toBe(
      'http://localhost:4201/c/demo',
    );
    expect(
      publicCartaUrl('demo', { protocol: 'https:', hostname: 'pos.ejemplo.co', port: '' }),
    ).toBe('/c/demo');
  });

  it('en modo soporte se ve, pero no se puede cambiar', async () => {
    const { el } = await render(
      SAVED,
      fakeSession('SUPER_ADMIN', {
        support: {
          tenantId: 't1',
          tenantName: 'FAST FOOD DEMO',
          expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    );
    expect(el.querySelector<HTMLInputElement>('input[value="gris"]')!.disabled).toBe(true);
    expect([...el.querySelectorAll('button')].some((b) => text(b).includes('Guardar'))).toBe(false);
  });

  it('la página de Apariencia separa "Personal" (sin cambios) de "Carta del cliente"', async () => {
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
    const fixture = TestBed.createComponent(AppearancePage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const tabs = [...el.querySelectorAll('[role="tab"]')].map((t) => text(t).trim());
    expect(tabs).toEqual(['Personal', 'Carta del cliente']);
    expect(el.querySelectorAll('input[name="tema"]').length).toBe(8);
    el.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1]!.click();
    TestBed.tick();
    http.expectOne('/api/theme/carta').flush(SAVED);
    http.expectOne('/api/menu').flush(MENU);
    await fixture.whenStable();
    expect(el.querySelectorAll('input[name="tema"]').length).toBe(0);
    expect(el.querySelectorAll('input[name="carta-fondo"]').length).toBe(7);
    expect(await a11yViolations(el)).toEqual([]);
  });
});
