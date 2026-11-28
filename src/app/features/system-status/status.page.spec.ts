import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StatusPage } from './status.page';

describe('StatusPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StatusPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function render(respond: () => void) {
    const fixture = TestBed.createComponent(StatusPage);
    // Dispara las peticiones de httpResource; la página no queda "estable" hasta que se respondan.
    TestBed.tick();
    respond();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  /** Una fila de la lista: su insignia ("✓ En línea") y su texto de ayuda. */
  function row(el: HTMLElement, name: string) {
    const h2 = [...el.querySelectorAll('h2')].find((h) => h.textContent?.trim() === name);
    const box = h2?.closest('div')?.parentElement;
    const squash = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
    return {
      badge: [...(box?.querySelectorAll('app-status-badge span span') ?? [])]
        .map((s) => squash(s.textContent))
        .join(' '),
      help: squash(box?.querySelector('p')?.textContent),
    };
  }

  it('muestra API en línea y base lista cuando todo responde', async () => {
    const el = await render(() => {
      http.expectOne('/api/health').flush({ status: 'ok' });
      http.expectOne('/api/ready').flush({ status: 'ok', info: { database: { status: 'up' } } });
    });
    expect(row(el, 'API')).toEqual({ badge: '✓ En línea', help: '' });
    expect(row(el, 'Base de datos')).toEqual({ badge: '✓ Lista', help: '' });
  });

  it('explica qué hacer cuando la API no responde', async () => {
    const el = await render(() => {
      http.expectOne('/api/health').error(new ProgressEvent('error'), { status: 0 });
      http.expectOne('/api/ready').error(new ProgressEvent('error'), { status: 0 });
    });
    expect(row(el, 'API')).toEqual({
      badge: '! Sin conexión',
      help: 'Inicia la API con npm run start:dev en pos-api.',
    });
    expect(row(el, 'Base de datos').badge).toBe('! No responde');
  });

  it('distingue cuando la API vive pero la base no responde (503)', async () => {
    const el = await render(() => {
      http.expectOne('/api/health').flush({ status: 'ok' });
      http
        .expectOne('/api/ready')
        .flush(
          { status: 'error', error: { database: { status: 'down' } } },
          { status: 503, statusText: 'Service Unavailable' },
        );
    });
    expect(row(el, 'API').badge).toBe('✓ En línea');
    expect(row(el, 'Base de datos').badge).toBe('! No responde');
    expect(row(el, 'Base de datos').help).toContain('no llega a PostgreSQL');
  });
});
