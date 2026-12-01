import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type QRCodeFactory from 'qrcode-generator';
import { formatCode, formatPhone, type Loyalty, programRule } from './loyalty';
import { formatCop } from './money';

/** Las celdas oscuras de un QR como un solo trazo SVG (la librería se carga al pedir el código). */
export function qrPath(qrcode: typeof QRCodeFactory, text: string): { size: number; d: string } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  return { size: n + 8, d };
}

const DAY = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
const SHORT = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });
const NUM = new Intl.NumberFormat('es-CO');

/** 125 → «125 puntos»; 1 → «1 punto». */
export const pointsLabel = (n: number) =>
  `${NUM.format(n)} ${Math.abs(n) === 1 ? 'punto' : 'puntos'}`;

/** Segundos que quedan → «9:05». */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const KIND = { ACUMULA: 'Compra', CANJE: 'Canje', AJUSTE: 'Ajuste' } as const;

/**
 * Puntos Continental en la carta: registrarse o entrar (nombre, celular, dirección y un PIN), ver
 * los puntos y mostrar el código que la caja lee para sumar o canjear.
 */
@Component({
  selector: 'carta-points',
  template: `
    <dialog
      #dialog
      class="screen"
      aria-labelledby="puntos-titulo"
      (close)="onClosed()"
      (click)="backdropClick($event)"
    >
      <div class="flex h-full max-h-[inherit] flex-col">
        <div class="flex items-center gap-3 border-b border-line px-4 py-3">
          <button
            type="button"
            class="btn flex min-h-12 items-center gap-1.5 rounded-full pr-5 pl-3.5 text-[15px] font-bold bg-surface text-text"
            (click)="close()"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              class="size-5"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M15 5l-7 7 7 7" />
            </svg>
            Atrás
          </button>
          <h2 id="puntos-titulo" class="title text-[20px] leading-tight">Puntos Continental</h2>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-8">
          @if (loyalty().me(); as me) {
            <section class="rounded-[24px] bg-primary px-5 py-6 text-on-primary">
              <p class="text-[14px] font-semibold">Hola, {{ me.customer.name }}</p>
              <p class="title mt-1 text-[44px] leading-none">{{ points(me.balance) }}</p>
              <p class="mt-2 text-[15px] font-semibold">
                Valen {{ cop(me.valueCop) }} en tu próximo pedido
              </p>
            </section>
            <p class="mt-3 text-[14px] text-muted">{{ rule(me) }}.</p>
            @if (me.nextExpiry; as x) {
              <p class="mt-1 text-[14px] text-muted">
                {{ points(x.points) }} vencen el {{ day(x.at) }}.
              </p>
            }

            <section class="mt-6" aria-labelledby="puntos-codigo">
              <h3 id="puntos-codigo" class="title text-[18px]">Mi código para la caja</h3>
              @if (loyalty().code(); as k) {
                @if (left() > 0 && qr(); as q) {
                  <!-- El lector necesita negro sobre blanco en ambos temas: el SVG trae su fondo blanco. -->
                  <div class="mx-auto mt-3 w-full max-w-[260px] overflow-hidden rounded-[20px]">
                    <svg
                      [attr.viewBox]="'0 0 ' + q.size + ' ' + q.size"
                      class="block h-auto w-full"
                      role="img"
                      [attr.aria-label]="'Código QR ' + k.code"
                      shape-rendering="crispEdges"
                    >
                      <rect [attr.width]="q.size" [attr.height]="q.size" fill="white" />
                      <path [attr.d]="q.d" fill="black" />
                    </svg>
                  </div>
                  <p class="title mt-3 text-center text-[30px] tracking-[.12em]">
                    {{ codeText(k.code) }}
                  </p>
                  <p class="text-center text-[14px] text-muted" aria-live="off">
                    Vence en {{ clock(left()) }} · sirve para un canje
                  </p>
                } @else {
                  <p class="mt-2 text-[15px]">Tu código venció. Pide uno nuevo.</p>
                }
                <button
                  type="button"
                  class="btn mt-3 min-h-12 w-full rounded-full border border-control text-[15px] font-bold"
                  [disabled]="loyalty().busy()"
                  (click)="showCode()"
                >
                  Código nuevo
                </button>
              } @else {
                <p class="mt-1 text-[15px] text-muted">
                  Muéstralo al pagar: la caja lo lee para sumarte los puntos de la compra o
                  descontarlos de la cuenta.
                </p>
                <button
                  type="button"
                  class="btn mt-3 min-h-12 w-full rounded-full bg-primary text-[15px] font-bold text-on-primary"
                  [disabled]="loyalty().busy()"
                  (click)="showCode()"
                >
                  Mostrar mi código
                </button>
              }
            </section>

            @if (loyalty().error(); as e) {
              <p role="alert" class="mt-3 text-[14px] font-semibold">{{ e }}</p>
            }

            <section class="mt-8" aria-labelledby="puntos-historial">
              <h3 id="puntos-historial" class="title text-[18px]">Movimientos</h3>
              @if (me.entries.length) {
                <ul class="mt-2 divide-y divide-line">
                  @for (e of me.entries; track $index) {
                    <li class="flex items-center justify-between gap-3 py-3">
                      <div class="min-w-0">
                        <p class="text-[15px] font-semibold">{{ kind(e.kind) }}</p>
                        <p class="text-[13px] text-muted">
                          {{ short(e.createdAt) }} · {{ cop(e.amountCop) }}
                        </p>
                      </div>
                      <p class="shrink-0 text-[15px] font-bold">
                        {{ e.points > 0 ? '+' : '' }}{{ points(e.points) }}
                      </p>
                    </li>
                  }
                </ul>
              } @else {
                <p class="mt-1 text-[15px] text-muted">
                  Aún no tienes movimientos. Muestra tu código al pagar y empieza a sumar.
                </p>
              }
            </section>

            <p class="mt-8 text-[13px] text-muted">
              {{ phone(me.customer.phone) }}
              @if (me.customer.address) {
                · {{ me.customer.address }}
              }
            </p>
            <button
              type="button"
              class="btn mt-2 min-h-12 rounded-full border border-control px-5 text-[14px] font-semibold"
              (click)="loyalty().logout()"
            >
              Salir
            </button>
          } @else {
            @if (loyalty().program(); as p) {
              <p class="text-[15px] leading-relaxed">
                Gana {{ rulePlain(p) }}. Tus puntos se descuentan de cualquier pedido cuando
                vuelvas.
              </p>
            }
            <div
              class="mt-5 grid grid-cols-2 gap-2 rounded-full bg-surface p-1"
              role="group"
              aria-label="Cuenta"
            >
              <button
                type="button"
                class="btn min-h-12 rounded-full text-[15px] font-bold aria-pressed:bg-primary aria-pressed:text-on-primary"
                [attr.aria-pressed]="mode() === 'registro'"
                (click)="setMode('registro')"
              >
                Registrarme
              </button>
              <button
                type="button"
                class="btn min-h-12 rounded-full text-[15px] font-bold aria-pressed:bg-primary aria-pressed:text-on-primary"
                [attr.aria-pressed]="mode() === 'ingreso'"
                (click)="setMode('ingreso')"
              >
                Ya tengo cuenta
              </button>
            </div>

            <form class="mt-5 flex flex-col gap-4" novalidate (submit)="submit($event)">
              @if (mode() === 'registro') {
                <div class="flex flex-col gap-1.5">
                  <label for="cliente-nombre" class="text-[14px] font-semibold">Nombre</label>
                  <input
                    id="cliente-nombre"
                    name="name"
                    autocomplete="name"
                    maxlength="80"
                    class="h-12 rounded-[14px] border border-control bg-surface px-4 text-[16px]"
                  />
                </div>
              }
              <div class="flex flex-col gap-1.5">
                <label for="cliente-celular" class="text-[14px] font-semibold">Celular</label>
                <input
                  id="cliente-celular"
                  name="phone"
                  type="tel"
                  inputmode="tel"
                  autocomplete="tel-national"
                  maxlength="16"
                  placeholder="300 123 4567"
                  class="h-12 rounded-[14px] border border-control bg-surface px-4 text-[16px] placeholder:text-muted"
                />
              </div>
              @if (mode() === 'registro') {
                <div class="flex flex-col gap-1.5">
                  <label for="cliente-direccion" class="text-[14px] font-semibold">
                    Dirección
                    <span class="font-normal text-muted">(para domicilios, opcional)</span>
                  </label>
                  <input
                    id="cliente-direccion"
                    name="address"
                    autocomplete="street-address"
                    maxlength="160"
                    class="h-12 rounded-[14px] border border-control bg-surface px-4 text-[16px]"
                  />
                </div>
              }
              <div class="flex flex-col gap-1.5">
                <label for="cliente-pin" class="text-[14px] font-semibold">
                  {{ mode() === 'registro' ? 'Crea un PIN de 4 números' : 'Tu PIN' }}
                </label>
                <input
                  id="cliente-pin"
                  name="pin"
                  type="password"
                  inputmode="numeric"
                  autocomplete="off"
                  maxlength="4"
                  class="h-12 rounded-[14px] border border-control bg-surface px-4 text-[16px] tracking-[.3em]"
                />
              </div>
              @if (loyalty().error(); as e) {
                <p role="alert" class="text-[14px] font-semibold">{{ e }}</p>
              }
              <button
                type="submit"
                class="btn min-h-12 rounded-full bg-primary text-[16px] font-bold text-on-primary"
                [disabled]="loyalty().busy()"
              >
                {{
                  loyalty().busy()
                    ? 'Un momento…'
                    : mode() === 'registro'
                      ? 'Crear mi cuenta'
                      : 'Entrar'
                }}
              </button>
            </form>
          }
        </div>
      </div>
    </dialog>
  `,
})
export class PointsView {
  readonly loyalty = input.required<Loyalty>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly mode = signal<'registro' | 'ingreso'>('registro');
  protected readonly now = signal(Date.now());
  private timer: ReturnType<typeof setInterval> | null = null;

  private readonly qrLib = signal<typeof QRCodeFactory | null>(null);
  protected readonly qr = computed(() => {
    const lib = this.qrLib();
    const k = this.loyalty().code();
    return lib && k ? qrPath(lib, k.code) : null;
  });
  protected readonly left = computed(() => {
    const k = this.loyalty().code();
    return k ? Math.max(0, Math.round((Date.parse(k.expiresAt) - this.now()) / 1000)) : 0;
  });

  protected readonly cop = formatCop;
  protected readonly points = pointsLabel;
  protected readonly clock = clock;
  protected readonly phone = formatPhone;
  protected readonly codeText = formatCode;
  protected readonly day = (iso: string) => DAY.format(new Date(iso));
  protected readonly short = (iso: string) => SHORT.format(new Date(iso));
  protected readonly kind = (k: keyof typeof KIND) => KIND[k];
  protected readonly rule = (me: { program: Parameters<typeof programRule>[0] }) =>
    programRule(me.program, formatCop);
  protected readonly rulePlain = (p: Parameters<typeof programRule>[0]) =>
    `1 punto por cada ${formatCop(p.copPerPoint)} que compras; cada punto vale ${formatCop(p.pointValueCop)}`;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopClock());
    // Se abre con cada toque en «Puntos» (también el que llegó mientras esta pantalla cargaba).
    afterRenderEffect(() => {
      if (this.loyalty().openRequests() > this.seen) {
        this.seen = this.loyalty().openRequests();
        untracked(() => this.show());
      }
    });
  }
  private seen = 0;

  show() {
    this.loyalty().error.set(null);
    const d = this.dialog().nativeElement;
    if (!d.open) d.showModal?.();
    void this.loyalty().refresh();
    this.startClock();
  }

  close() {
    this.dialog().nativeElement.close?.();
  }

  protected onClosed() {
    this.stopClock();
  }

  protected backdropClick(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) this.close();
  }

  protected setMode(m: 'registro' | 'ingreso') {
    this.mode.set(m);
    this.loyalty().error.set(null);
  }

  protected async showCode() {
    if (!this.qrLib())
      this.qrLib.set((await import('qrcode-generator')).default as typeof QRCodeFactory);
    await this.loyalty().newCode();
    this.now.set(Date.now());
  }

  protected async submit(event: Event) {
    event.preventDefault();
    const f = new FormData(event.target as HTMLFormElement);
    const v = (k: string) => String(f.get(k) ?? '');
    const l = this.loyalty();
    if (this.mode() === 'registro')
      await l.register({
        name: v('name'),
        phone: v('phone'),
        address: v('address'),
        pin: v('pin'),
      });
    else await l.login(v('phone'), v('pin'));
  }

  private startClock() {
    this.stopClock();
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
  }

  private stopClock() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
