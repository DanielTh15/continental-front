import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { type CustomerMe, formatCode, formatPhone, Loyalty, registerProblem } from './loyalty';
import { clock, PointsView, pointsLabel } from './points-view';

const PROGRAM = {
  enabled: true,
  copPerPoint: 1000,
  pointValueCop: 10,
  expiryMonths: 12,
  minRedeemPoints: 100,
};

const ME: CustomerMe = {
  customer: { name: 'Ana Pérez', phone: '3001234567', address: 'Calle 1 # 2-3' },
  balance: 1250,
  valueCop: 12500,
  nextExpiry: { points: 300, at: '2027-05-01T12:00:00Z' },
  program: PROGRAM,
  entries: [
    {
      kind: 'ACUMULA',
      points: 45,
      amountCop: 45900,
      note: null,
      createdAt: '2026-11-30T12:00:00Z',
    },
    { kind: 'CANJE', points: -100, amountCop: 1000, note: null, createdAt: '2026-11-29T12:00:00Z' },
  ],
};

async function a11yViolations(el: Element): Promise<string[]> {
  const result = await axe.run(el, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map((v) => `${v.id}: ${v.help}`);
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
  };
}

/** Un servidor de mentira: guarda lo que se pidió y responde según la ruta. */
function fakeServer(routes: Record<string, (init?: RequestInit) => Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const path = url.replace('/api/public/carta/demo/clientes', '');
    const r = routes[path];
    return r ? r(init) : json(404, { message: 'No' });
  }) as typeof fetch;
  return { fn, calls };
}

describe('Puntos Continental en la carta', () => {
  it('formatos y validación en el teléfono', () => {
    expect(formatPhone('3001234567')).toBe('300 123 4567');
    expect(formatCode('ABCD2345')).toBe('ABCD 2345');
    expect(pointsLabel(1)).toBe('1 punto');
    expect(pointsLabel(1250)).toBe('1.250 puntos');
    expect(clock(545)).toBe('9:05');
    const ok = { name: 'Ana', phone: '+57 300 123 4567', address: '', pin: '1234' };
    expect(registerProblem(ok)).toBeNull();
    expect(registerProblem({ ...ok, phone: '12345' })).toContain('celular');
    expect(registerProblem({ ...ok, pin: '12' })).toContain('PIN');
  });

  it('apagado: no hay botón ni se busca la sesión guardada', async () => {
    const s = fakeServer({ '/programa': () => json(200, { ...PROGRAM, enabled: false }) });
    const storage = memoryStorage();
    storage.setItem('carta:demo:puntos', 'tok');
    const l = new Loyalty('demo', s.fn, storage);
    await l.init();
    expect(l.enabled()).toBe(false);
    expect(s.calls.map((c) => c.url)).toEqual(['/api/public/carta/demo/clientes/programa']);
  });

  it('registrarse guarda la sesión; la siguiente visita entra sola; salir la olvida', async () => {
    const s = fakeServer({
      '/programa': () => json(200, PROGRAM),
      '/registro': () => json(201, { token: 'tok-1', me: ME }),
      '/yo': () => json(200, ME),
      '/salir': () => json(200, { updated: 1 }),
    });
    const storage = memoryStorage();
    const l = new Loyalty('demo', s.fn, storage);
    await l.init();
    expect(
      await l.register({ name: ' Ana ', phone: '300 123 4567', address: '', pin: '1234' }),
    ).toBe(true);
    expect(JSON.parse(String(s.calls[1]!.init!.body))).toEqual({
      name: 'Ana',
      phone: '3001234567',
      address: null,
      pin: '1234',
    });
    expect(storage.getItem('carta:demo:puntos')).toBe('tok-1');

    const again = new Loyalty('demo', s.fn, storage);
    await again.init();
    expect(again.me()?.balance).toBe(1250);
    const yo = s.calls.at(-1)!;
    expect((yo.init!.headers as Record<string, string>)['x-cliente']).toBe('tok-1');

    await again.logout();
    expect(again.me()).toBeNull();
    expect(storage.getItem('carta:demo:puntos')).toBeNull();
  });

  it('una sesión vencida se olvida sin mostrar error', async () => {
    const s = fakeServer({
      '/programa': () => json(200, PROGRAM),
      '/yo': () => json(401, { message: 'Tu sesión terminó' }),
    });
    const storage = memoryStorage();
    storage.setItem('carta:demo:puntos', 'viejo');
    const l = new Loyalty('demo', s.fn, storage);
    await l.init();
    expect(l.me()).toBeNull();
    expect(l.error()).toBeNull();
    expect(storage.getItem('carta:demo:puntos')).toBeNull();
  });

  it('el panel muestra los puntos, su valor y los movimientos, y es accesible', async () => {
    const s = fakeServer({ '/programa': () => json(200, PROGRAM), '/yo': () => json(200, ME) });
    const l = new Loyalty('demo', s.fn, memoryStorage());
    await l.init();
    l.me.set(ME);
    const fixture = TestBed.createComponent(PointsView);
    fixture.componentRef.setInput('loyalty', l);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const dialog = el.querySelector('dialog')!;
    dialog.setAttribute('open', '');
    await fixture.whenStable();
    const t = el.textContent!.replace(/\s+/g, ' ');
    expect(t).toContain('1.250 puntos');
    expect(t).toContain('Valen $12.500');
    expect(t).toContain('300 puntos vencen el');
    expect(t).toContain('+45 puntos');
    expect(t).toContain('-100 puntos');
    expect(await a11yViolations(el)).toEqual([]);
  });

  it('sin cuenta: formulario de registro con etiquetas y accesible', async () => {
    const s = fakeServer({ '/programa': () => json(200, PROGRAM) });
    const l = new Loyalty('demo', s.fn, memoryStorage());
    await l.init();
    const fixture = TestBed.createComponent(PointsView);
    fixture.componentRef.setInput('loyalty', l);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector('dialog')!.setAttribute('open', '');
    await fixture.whenStable();
    expect(el.querySelector('#cliente-nombre')).not.toBeNull();
    expect(el.textContent).toContain('1 punto por cada $1.000');
    expect(await a11yViolations(el)).toEqual([]);
  });
});
