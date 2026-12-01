import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../../testing/a11y';
import { button, settle, text } from '../../../../testing/dom';
import { AuthStore } from '../../../core/auth/auth.store';
import { fakeSession } from '../../../core/auth/testing';
import { SettingsPage } from './settings.page';
import { SETTINGS } from './testing';

describe('administración: ajustes', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
  });

  it('muestra los porcentajes en % y guarda en puntos básicos', async () => {
    const fixture = TestBed.createComponent(SettingsPage);
    TestBed.tick();
    http.expectOne('/api/settings').flush(SETTINGS);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Pantalla de cocina');
    const tip = el.querySelector<HTMLInputElement>('#aj-tipSuggestedBp')!;
    expect(tip.value).toBe('10');
    tip.value = '7.5';
    tip.dispatchEvent(new Event('input'));
    const late = el.querySelector<HTMLInputElement>('#aj-kdsLateMin')!;
    late.value = '20';
    late.dispatchEvent(new Event('input'));
    expect(await a11yViolations(el)).toEqual([]);
    button(el, 'Guardar ajustes').click();
    const req = http.expectOne('/api/settings');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toMatchObject({ tipSuggestedBp: 750, kdsLateMin: 20 });
    req.flush({ ...SETTINGS, tipSuggestedBp: 750, kdsLateMin: 20 });
    await settle(fixture);
    fixture.destroy();
  }, 20_000);
});
