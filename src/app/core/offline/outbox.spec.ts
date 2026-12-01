import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { isTransient, type OutboxItem, OutboxService, type OutboxStore } from './outbox.service';

const tick = () => new Promise((r) => setTimeout(r));

/** Almacenamiento en memoria que deja ver lo guardado. */
function memoryStore(): OutboxStore & { saved: OutboxItem[] } {
  const s = {
    saved: [] as OutboxItem[],
    load: async () => s.saved,
    save: async (items: OutboxItem[]) => {
      s.saved = items;
    },
  };
  return s;
}

describe('cola sin conexión', () => {
  let http: HttpTestingController;
  let outbox: OutboxService;
  let store: ReturnType<typeof memoryStore>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    outbox = TestBed.inject(OutboxService);
    store = memoryStore();
    outbox.useStore(store);
    await outbox.flush();
  });

  it('distingue la red caída de un rechazo de la API', () => {
    expect(isTransient(new HttpErrorResponse({ status: 0 }))).toBe(true);
    expect(isTransient(new HttpErrorResponse({ status: 503 }))).toBe(true);
    expect(isTransient(new HttpErrorResponse({ status: 409 }))).toBe(false);
  });

  it('guarda el envío, reintenta con la MISMA clave y lo quita al confirmarse', async () => {
    await outbox.enqueue({ url: '/api/orders', body: { lines: [] }, key: 'k-1', label: 'Mesa 7' });
    await outbox.enqueue({ url: '/api/orders', body: { lines: [] }, key: 'k-1', label: 'Mesa 7' });
    expect(outbox.items().length).toBe(1);
    expect(store.saved.length).toBe(1);

    const first = outbox.flush();
    await tick();
    const r1 = http.expectOne('/api/orders');
    expect(r1.request.headers.get('Idempotency-Key')).toBe('k-1');
    r1.error(new ProgressEvent('error'), { status: 0 });
    await first;
    expect(outbox.items()[0]!.attempts).toBe(1);

    const sent: string[] = [];
    outbox.sent.subscribe(({ item }) => sent.push(item.label));
    const second = outbox.flush();
    await tick();
    const r2 = http.expectOne('/api/orders');
    expect(r2.request.headers.get('Idempotency-Key')).toBe('k-1');
    r2.flush({ id: 'o1' });
    await second;
    expect(outbox.items()).toEqual([]);
    expect(store.saved).toEqual([]);
    expect(sent).toEqual(['Mesa 7']);
  });

  it('un rechazo de la API no se reintenta: queda con el motivo para descartarlo', async () => {
    await outbox.enqueue({ url: '/api/orders', body: {}, key: 'k-2', label: 'Mesa 3' });
    const p = outbox.flush();
    await tick();
    http
      .expectOne('/api/orders')
      .flush(
        { code: 'AGOTADO', message: 'Ese producto está agotado.' },
        { status: 409, statusText: 'Conflict' },
      );
    await p;
    expect(outbox.items()[0]!.error).toContain('agotado');
    expect(outbox.pending()).toBe(0);
    await outbox.discard('k-2');
    expect(outbox.items()).toEqual([]);
  });
});
