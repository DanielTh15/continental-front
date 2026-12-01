import { HttpClient, httpResource } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import type { LoyaltyCard, LoyaltyCustomer, LoyaltyMovement } from '../../core/api/types';
import { formatCop, parseCop } from '../../core/format/money';
import { Button } from '../../ui/button';
import { INPUT_CLASS } from '../../ui/field';
import { PageHeader } from '../../ui/page-header';
import { ToastService } from '../../ui/toast';

/** Lo que trae el QR o lo que se escribe: «abcd-2345» → «ABCD2345». null si no tiene la forma. */
export function cleanCode(text: string): string | null {
  const v = text.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-HJ-NP-Z2-9]{8}$/.test(v) ? v : null;
}

/** Puntos que da una compra con las reglas del restaurante. */
export const pointsFor = (amountCop: number, copPerPoint: number) =>
  Math.floor(amountCop / copPerPoint);

const NUM = new Intl.NumberFormat('es-CO');
export const pointsText = (n: number) =>
  `${NUM.format(n)} ${Math.abs(n) === 1 ? 'punto' : 'puntos'}`;

interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (o: { formats: string[] }) => Detector;

/**
 * Caja → Puntos Continental: leer el código del cliente (cámara o escrito), sumar los puntos de
 * la compra o canjearlos como descuento. Abajo, los clientes registrados (con su dirección para
 * domicilios).
 */
@Component({
  selector: 'app-points-page',
  imports: [PageHeader, Button],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Puntos Continental"
        description="Pídele al cliente que abra «Mi código» en la carta y léelo aquí para sumar o canjear."
      />

      <section
        aria-labelledby="leer-codigo"
        class="flex flex-col gap-4 rounded-3xl border border-line bg-surface shadow-md p-5"
      >
        <h2 id="leer-codigo" class="text-xl font-bold">Código del cliente</h2>
        <form class="flex flex-wrap items-end gap-3" (submit)="lookup($event)" novalidate>
          <div class="min-w-0 flex-1 basis-56">
            <label for="puntos-codigo" class="mb-1 block font-semibold">8 letras y números</label>
            <input
              id="puntos-codigo"
              autocomplete="off"
              autocapitalize="characters"
              maxlength="12"
              placeholder="ABCD 2345"
              [class]="inputClass + ' font-mono text-lg tracking-widest uppercase'"
              [value]="typed()"
              (input)="typed.set($any($event.target).value)"
            />
          </div>
          <button appButton type="submit" [loading]="loading()">Buscar</button>
          @if (canScan) {
            <button appButton variant="secondary" type="button" (click)="toggleScan()">
              {{ scanning() ? 'Cerrar cámara' : 'Leer con la cámara' }}
            </button>
          }
        </form>
        @if (scanning()) {
          <!-- La vista de la cámara: el QR del cliente se lee solo. -->
          <video
            #video
            class="aspect-square w-full max-w-sm rounded-2xl bg-background object-cover"
            muted
            playsinline
            aria-label="Vista de la cámara"
          ></video>
        }
        @if (error()) {
          <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
          </p>
        }
      </section>

      @if (card(); as c) {
        <section
          aria-labelledby="cliente-nombre"
          class="flex flex-col gap-5 rounded-2xl border-2 border-primary bg-surface p-5"
        >
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
              <h2 id="cliente-nombre" class="text-2xl font-bold">{{ c.customer.name }}</h2>
              <p class="text-muted">
                {{ phone(c.customer.phone) }}
                @if (c.customer.address) {
                  · {{ c.customer.address }}
                }
              </p>
            </div>
            <div class="text-right">
              <p class="text-3xl font-bold">{{ points(c.balance) }}</p>
              <p class="text-muted">valen {{ cop(c.valueCop) }}</p>
            </div>
          </div>

          <div class="grid gap-5 md:grid-cols-2">
            <form class="flex flex-col gap-2" (submit)="earn($event)" novalidate>
              <h3 class="text-lg font-bold">Sumar por la compra</h3>
              <label for="puntos-compra" class="font-semibold">Valor pagado</label>
              <input
                id="puntos-compra"
                inputmode="numeric"
                autocomplete="off"
                placeholder="45.900"
                aria-describedby="puntos-compra-ayuda"
                [class]="inputClass"
                [value]="amount()"
                (input)="amount.set($any($event.target).value)"
              />
              <p id="puntos-compra-ayuda" class="text-sm text-muted">
                {{ earnHint() }}
              </p>
              <button appButton type="submit" [loading]="busy() === 'earn'">Sumar puntos</button>
            </form>

            <form class="flex flex-col gap-2" (submit)="redeem($event)" novalidate>
              <h3 class="text-lg font-bold">Canjear como descuento</h3>
              <label for="puntos-canje" class="font-semibold">Puntos a canjear</label>
              <input
                id="puntos-canje"
                inputmode="numeric"
                autocomplete="off"
                aria-describedby="puntos-canje-ayuda"
                [class]="inputClass"
                [value]="redeemPts()"
                (input)="redeemPts.set($any($event.target).value)"
              />
              <p id="puntos-canje-ayuda" class="text-sm text-muted">{{ redeemHint() }}</p>
              <button
                appButton
                variant="secondary"
                type="submit"
                [loading]="busy() === 'redeem'"
                [disabled]="c.balance < c.program.minRedeemPoints"
              >
                Canjear
              </button>
            </form>
          </div>
          <div>
            <button appButton variant="secondary" type="button" (click)="clear()">
              Otro cliente
            </button>
          </div>
        </section>
      }

      <section aria-labelledby="clientes" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h2 id="clientes" class="text-xl font-bold">Clientes registrados</h2>
          <div class="w-full max-w-xs">
            <label for="clientes-buscar" class="sr-only">Buscar por nombre o celular</label>
            <input
              id="clientes-buscar"
              type="search"
              placeholder="Buscar por nombre o celular"
              [class]="inputClass"
              (input)="q.set($any($event.target).value)"
            />
          </div>
        </div>
        @if (customers.hasValue()) {
          @if (customers.value().customers.length) {
            <div class="overflow-x-auto rounded-2xl border border-line">
              <table class="w-full min-w-[36rem] text-left">
                <thead class="bg-surface-muted text-sm text-muted">
                  <tr>
                    <th scope="col" class="px-4 py-3 font-semibold">Nombre</th>
                    <th scope="col" class="px-4 py-3 font-semibold">Celular</th>
                    <th scope="col" class="px-4 py-3 font-semibold">Dirección</th>
                    <th scope="col" class="px-4 py-3 text-right font-semibold">Puntos</th>
                  </tr>
                </thead>
                <tbody>
                  @for (u of customers.value().customers; track u.id) {
                    <tr class="border-t border-line">
                      <td class="px-4 py-3 font-semibold">{{ u.name }}</td>
                      <td class="px-4 py-3">{{ phone(u.phone) }}</td>
                      <td class="px-4 py-3 text-muted">{{ u.address ?? '—' }}</td>
                      <td class="px-4 py-3 text-right font-bold">{{ num(u.balance) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="rounded-xl border border-line bg-surface-muted px-4 py-3">
              {{ q() ? 'Nadie coincide con la búsqueda.' : 'Aún no hay clientes registrados.' }}
            </p>
          }
        } @else if (customers.error()) {
          <p role="alert">No se pudo cargar la lista. Revisa la conexión.</p>
        } @else {
          <p class="text-muted" role="status">Cargando…</p>
        }
      </section>
    </div>
  `,
})
export class PointsPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly cop = formatCop;
  protected readonly points = pointsText;
  protected readonly num = (n: number) => NUM.format(n);
  protected readonly phone = (p: string) =>
    /^\d{10}$/.test(p) ? `${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6)}` : p;

  protected readonly typed = signal('');
  protected readonly code = signal<string | null>(null);
  protected readonly card = signal<LoyaltyCard | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal<'earn' | 'redeem' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly amount = signal('');
  protected readonly redeemPts = signal('');
  protected readonly q = signal('');
  protected readonly customers = httpResource<{ customers: LoyaltyCustomer[] }>(() => {
    const q = this.q().trim();
    return q ? `/api/loyalty/customers?q=${encodeURIComponent(q)}` : '/api/loyalty/customers';
  });

  protected readonly earnHint = computed(() => {
    const c = this.card();
    if (!c) return '';
    const v = parseCop(this.amount());
    const rule = `1 punto por cada ${formatCop(c.program.copPerPoint)}`;
    return v ? `Suma ${pointsText(pointsFor(v, c.program.copPerPoint))} (${rule}).` : `${rule}.`;
  });
  protected readonly redeemHint = computed(() => {
    const c = this.card();
    if (!c) return '';
    const n = Number(this.redeemPts());
    const min = `Mínimo ${pointsText(c.program.minRedeemPoints)}`;
    if (c.balance < c.program.minRedeemPoints) return `${min}: aún no le alcanza.`;
    return Number.isInteger(n) && n > 0
      ? `Descuento de ${formatCop(n * c.program.pointValueCop)} en la cuenta. ${min}.`
      : `${min}. Cada punto vale ${formatCop(c.program.pointValueCop)}.`;
  });

  protected readonly canScan =
    typeof (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector === 'function';
  protected readonly scanning = signal(false);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stream: MediaStream | null = null;
  private scanTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopScan());
  }

  protected lookup(event: Event) {
    event.preventDefault();
    void this.open(this.typed());
  }

  protected async open(text: string) {
    const code = cleanCode(text);
    this.error.set(null);
    if (!code) {
      this.error.set('El código del cliente son 8 letras y números, como ABCD 2345.');
      return;
    }
    this.loading.set(true);
    try {
      const c = await firstValueFrom(this.http.get<LoyaltyCard>(`/api/loyalty/codes/${code}`));
      this.code.set(code);
      this.card.set(c);
      this.amount.set('');
      this.redeemPts.set(String(c.balance >= c.program.minRedeemPoints ? c.balance : ''));
    } catch (e) {
      this.card.set(null);
      this.error.set(toApiError(e).message);
    } finally {
      this.loading.set(false);
    }
  }

  protected async earn(event: Event) {
    event.preventDefault();
    const amountCop = parseCop(this.amount());
    if (!amountCop) {
      this.error.set('Escribe el valor pagado en pesos, por ejemplo 45.900.');
      return;
    }
    await this.move('earn', { amountCop }, (m) => `Se sumaron ${pointsText(m.points)}.`);
  }

  protected async redeem(event: Event) {
    event.preventDefault();
    const points = Number(this.redeemPts());
    if (!Number.isInteger(points) || points < 1) {
      this.error.set('Escribe cuántos puntos canjea, en números enteros.');
      return;
    }
    await this.move(
      'redeem',
      { points },
      (m) => `Canje hecho: descuenta ${formatCop(m.amountCop)} de la cuenta.`,
    );
  }

  protected clear() {
    this.card.set(null);
    this.code.set(null);
    this.typed.set('');
    this.error.set(null);
  }

  private async move(
    kind: 'earn' | 'redeem',
    body: Record<string, number>,
    done: (m: LoyaltyMovement) => string,
  ) {
    const code = this.code();
    if (!code || this.busy()) return;
    this.busy.set(kind);
    this.error.set(null);
    try {
      const m = await firstValueFrom(
        this.http.post<LoyaltyMovement>(`/api/loyalty/${kind}`, { code, ...body }),
      );
      this.toast.show(done(m));
      this.card.update((c) =>
        c ? { ...c, balance: m.balance, valueCop: m.balance * c.program.pointValueCop } : c,
      );
      this.amount.set('');
      // Un canje gasta el código: para otro movimiento el cliente abre uno nuevo.
      if (kind === 'redeem') this.clear();
      this.customers.reload();
    } catch (e) {
      const err = toApiError(e);
      this.error.set(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async toggleScan() {
    if (this.scanning()) return this.stopScan();
    this.error.set(null);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
    } catch {
      this.error.set('No se pudo abrir la cámara. Escribe el código a mano.');
      return;
    }
    this.scanning.set(true);
    await new Promise((r) => setTimeout(r));
    const video = this.video()?.nativeElement;
    if (!video) return this.stopScan();
    video.srcObject = this.stream;
    await video.play().catch(() => undefined);
    const Ctor = (globalThis as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
    const detector = new Ctor({ formats: ['qr_code'] });
    this.scanTimer = setInterval(async () => {
      const found = await detector.detect(video).catch(() => []);
      const value = found[0]?.rawValue;
      if (value && cleanCode(value)) {
        this.typed.set(value);
        this.stopScan();
        void this.open(value);
      }
    }, 300);
  }

  private stopScan() {
    if (this.scanTimer) clearInterval(this.scanTimer);
    this.scanTimer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.scanning.set(false);
  }
}
