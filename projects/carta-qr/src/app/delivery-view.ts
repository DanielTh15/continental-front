import {
  Component,
  computed,
  type ElementRef,
  input,
  output,
  type Signal,
  signal,
  viewChild,
} from '@angular/core';
import type { CartLine } from './cart';
import { lineDetails } from './cart-view';
import type { DeliveryInfo } from './delivery-info';
import { Delivery, PAGOS, type Pago, whatsappText, whatsappUrl } from './delivery';
import { formatCop } from './money';
import { sentenceCase } from './text';

const OTRO = '__otro__';

/**
 * Domicilio (experimental), en pantalla completa: datos de entrega, forma de pago y total con el
 * domicilio. Al enviar, el pedido queda en la caja y se abre WhatsApp con el mensaje ya escrito.
 * Siempre tiene «Atrás» (vuelve al pedido) e «Inicio» (vuelve a la carta).
 */
@Component({
  selector: 'carta-delivery-view',
  template: `
    <dialog #dialog class="screen" aria-labelledby="domicilio-titulo" (close)="onClosed()">
      <div class="flex h-full max-h-[inherit] flex-col">
        <div class="flex items-center gap-2 px-4 pt-4 pb-3">
          @if (!sent()) {
            <button
              type="button"
              class="btn flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border border-control pr-5 pl-3.5 text-[15px] font-bold"
              (click)="goBack()"
            >
              <span aria-hidden="true">‹</span> Atrás
            </button>
          }
          <button
            type="button"
            class="btn flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border border-control px-4 text-[15px] font-bold"
            (click)="goHome()"
          >
            <span aria-hidden="true">⌂</span> Inicio
          </button>
          <span class="ml-auto flex shrink-0 items-center">
            <img
              src="brand/logo.webp"
              width="800"
              height="267"
              alt="Continental"
              class="logo-sobre-oscuro h-10 w-auto"
            />
            <img
              src="brand/logo-tinta.webp"
              width="800"
              height="267"
              alt="Continental"
              class="logo-sobre-claro h-10 w-auto"
            />
          </span>
        </div>

        @if (sent(); as r) {
          <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pb-8">
            <div>
              <p class="text-[13px] font-extrabold tracking-[0.08em] text-primary">
                PEDIDO #{{ r.ticket }}
              </p>
              <h2 id="domicilio-titulo" class="title mt-1 text-[30px] leading-tight">
                ¡Ya casi! Envíanos el mensaje
              </h2>
              <p class="mt-2 text-[15px] leading-relaxed text-muted">
                Toca el botón: se abre WhatsApp con tu pedido ya escrito. Solo dale a enviar y te
                confirmamos por ahí.
              </p>
            </div>
            <a
              class="btn flex min-h-16 items-center justify-center gap-3 rounded-full bg-primary px-6 text-[18px] font-extrabold text-on-primary"
              [href]="waUrl()"
              target="_blank"
              rel="noopener"
              >Enviar por WhatsApp</a
            >
            <div class="rounded-[20px] border border-line p-4 text-[14px] leading-relaxed">
              <p class="font-bold">{{ r.customerName }} · {{ r.delivery.phone }}</p>
              <p>{{ r.delivery.address }}{{ r.delivery.zone ? ' · ' + r.delivery.zone : '' }}</p>
              <p class="mt-2 flex justify-between">
                <span>Productos</span><span class="tabular-nums">{{ money(r.totalCop) }}</span>
              </p>
              <p class="flex justify-between">
                <span>Domicilio</span
                ><span class="tabular-nums">{{ money(r.deliveryFeeCop) }}</span>
              </p>
              <p class="mt-1 flex justify-between text-[18px] font-extrabold">
                <span>Total</span><span class="tabular-nums">{{ money(r.grandTotalCop) }}</span>
              </p>
            </div>
            <button
              type="button"
              class="btn min-h-12 rounded-full border border-control px-5 text-[15px] font-bold"
              (click)="goHome()"
            >
              Volver a la carta
            </button>
          </div>
        } @else {
          <form
            class="flex min-h-0 flex-1 flex-col"
            novalidate
            (submit)="$event.preventDefault(); submit()"
          >
            <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-4">
              <div>
                <h2 id="domicilio-titulo" class="title text-[28px] leading-tight">
                  Datos del domicilio
                </h2>
                <p class="text-[14px] text-muted">
                  {{ count() }} {{ count() === 1 ? 'producto' : 'productos' }} ·
                  {{ money(totalCop()) }}
                </p>
              </div>

              <div class="flex flex-col gap-1.5">
                <label for="dom-nombre" class="text-[15px] font-bold">Tu nombre</label>
                <input
                  id="dom-nombre"
                  class="field"
                  autocomplete="name"
                  maxlength="80"
                  [value]="f().name"
                  (input)="set('name', $event)"
                />
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="dom-celular" class="text-[15px] font-bold">Celular</label>
                <input
                  id="dom-celular"
                  class="field"
                  type="tel"
                  inputmode="tel"
                  autocomplete="tel"
                  maxlength="20"
                  placeholder="300 123 4567"
                  [value]="f().phone"
                  (input)="set('phone', $event)"
                />
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="dom-direccion" class="text-[15px] font-bold">Dirección</label>
                <input
                  id="dom-direccion"
                  class="field"
                  autocomplete="street-address"
                  maxlength="120"
                  placeholder="Ej. Calle 10 # 20-30, apto 301"
                  [value]="f().address"
                  (input)="set('address', $event)"
                />
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="dom-barrio" class="text-[15px] font-bold">Barrio</label>
                @if (zones().length) {
                  <select
                    id="dom-barrio"
                    class="field"
                    [value]="zoneChoice()"
                    (change)="pickZone($any($event.target).value)"
                  >
                    <option value="">Elige tu barrio</option>
                    @for (z of zones(); track z.name) {
                      <option [value]="z.name">{{ z.name }} · {{ money(z.feeCop) }}</option>
                    }
                    <option [value]="otro">Otro barrio (escríbelo)</option>
                  </select>
                  @if (zoneChoice() === otro) {
                    <label for="dom-barrio-otro" class="sr-only">Escribe tu barrio</label>
                    <input
                      id="dom-barrio-otro"
                      class="field"
                      maxlength="60"
                      placeholder="Escribe tu barrio"
                      [value]="f().zone"
                      (input)="set('zone', $event)"
                    />
                  }
                } @else {
                  <input
                    id="dom-barrio"
                    class="field"
                    maxlength="60"
                    [value]="f().zone"
                    (input)="set('zone', $event)"
                  />
                }
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="dom-indicaciones" class="text-[15px] font-bold"
                  >Indicaciones <span class="font-normal text-muted">(opcional)</span></label
                >
                <input
                  id="dom-indicaciones"
                  class="field"
                  maxlength="120"
                  placeholder="Ej. casa de rejas negras, timbre 2"
                  [value]="f().reference"
                  (input)="set('reference', $event)"
                />
              </div>

              <fieldset class="flex flex-col gap-2">
                <legend class="mb-1.5 text-[15px] font-bold">¿Cómo vas a pagar?</legend>
                @for (p of pagos; track p.value) {
                  <label
                    class="flex min-h-14 cursor-pointer items-center gap-3 rounded-[16px] border-2 px-4 text-[16px] font-bold has-[:checked]:border-primary"
                    [class.border-control]="f().payment !== p.value"
                  >
                    <input
                      type="radio"
                      name="dom-pago"
                      class="size-5 accent-[var(--carta-primary)]"
                      [value]="p.value"
                      [checked]="f().payment === p.value"
                      (change)="pay(p.value)"
                    />
                    {{ p.label }}
                  </label>
                }
              </fieldset>
              @if (f().payment === 'EFECTIVO') {
                <div class="flex flex-col gap-1.5">
                  <label for="dom-efectivo" class="text-[15px] font-bold"
                    >¿Con cuánto pagas?
                    <span class="font-normal text-muted">(para llevarte el cambio)</span></label
                  >
                  <input
                    id="dom-efectivo"
                    class="field"
                    inputmode="numeric"
                    maxlength="12"
                    placeholder="Ej. 50.000"
                    [value]="f().cashFor"
                    (input)="set('cashFor', $event)"
                  />
                </div>
              }
            </div>

            <div
              class="flex flex-col gap-2 border-t border-line px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            >
              <p class="flex justify-between text-[14px] text-muted">
                <span>Productos</span><span class="tabular-nums">{{ money(totalCop()) }}</span>
              </p>
              @if (applied(); as c) {
                <p class="flex justify-between text-[14px] font-bold text-primary">
                  <span>Código {{ c.code }} ({{ c.percent }} %)</span
                  ><span class="tabular-nums">-{{ money(discountCop()) }}</span>
                </p>
              }
              <p class="flex justify-between text-[14px] text-muted">
                <span>Domicilio</span><span class="tabular-nums">{{ money(fee()) }}</span>
              </p>
              <p class="flex items-baseline justify-between">
                <span class="text-[16px] font-bold">Total</span>
                <span class="title text-[28px] tabular-nums">{{
                  money(totalCop() - discountCop() + fee())
                }}</span>
              </p>
              @if (delivery().error(); as e) {
                <p
                  class="rounded-[16px] border-2 border-primary p-4 text-[14px] leading-relaxed"
                  role="alert"
                >
                  <span aria-hidden="true" class="font-bold">! </span>{{ e }}
                </p>
              }
              <button
                type="submit"
                class="btn min-h-14 rounded-full bg-primary px-5 text-[16px] font-bold text-on-primary disabled:opacity-60"
                [disabled]="delivery().sending()"
                [attr.aria-busy]="delivery().sending()"
              >
                {{ delivery().sending() ? 'Enviando…' : 'Enviar pedido por WhatsApp' }}
              </button>
            </div>
          </form>
        }
      </div>
    </dialog>
  `,
  styles: `
    .field {
      min-height: 3.25rem;
      width: 100%;
      border-radius: 9999px;
      border: 1px solid var(--carta-control, currentColor);
      background: var(--carta-surface, transparent);
      padding: 0 1.25rem;
      font-size: 17px;
    }
  `,
})
export class DeliveryView {
  readonly code = input.required<string>();
  readonly info = input.required<DeliveryInfo>();
  /** El estado del domicilio (formulario y envío) vive con esta pantalla. */
  protected readonly delivery = computed(() => {
    const d = new Delivery(this.code(), this.info());
    d.init();
    return d;
  });
  /** El carrito de la carta (sus señales: platos, total y cantidad). */
  readonly cart = input.required<{
    lines: Signal<CartLine[]>;
    totalCop: Signal<number>;
    count: Signal<number>;
    code: Signal<{ code: string; percent: number } | null>;
    discountCop: Signal<number>;
  }>();
  protected readonly discountCop = computed(() => this.cart().discountCop());
  protected readonly applied = computed(() => this.cart().code());
  protected readonly lines = computed(() => this.cart().lines());
  protected readonly totalCop = computed(() => this.cart().totalCop());
  protected readonly count = computed(() => this.cart().count());
  readonly restaurant = input('');
  /** «Atrás»: vuelve al pedido. */
  readonly back = output();
  /** «Inicio»: vuelve al comienzo de la carta. */
  readonly home = output();
  /** El domicilio llegó: el carrito se vacía. */
  readonly done = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly pagos = PAGOS;
  protected readonly otro = OTRO;
  protected readonly money = formatCop;
  protected readonly cap = sentenceCase;
  protected readonly details = lineDetails;
  protected readonly f = computed(() => this.delivery().form());
  protected readonly sent = computed(() => this.delivery().sent());
  protected readonly zones = computed(() => this.info().zones);
  protected readonly fee = computed(() => this.delivery().feeFor(this.f().zone));
  /** Lo elegido en la lista de barrios: uno de la lista u «Otro». */
  protected readonly zoneChoice = signal('');
  protected readonly waUrl = computed(() => {
    const r = this.sent();
    const phone = r?.whatsapp ?? this.info().whatsapp;
    return r && phone ? whatsappUrl(phone, whatsappText(r, this.restaurant())) : '#';
  });

  show() {
    const zone = this.f().zone;
    const known = this.zones().some((z) => z.name === zone);
    this.zoneChoice.set(known ? zone : zone ? OTRO : '');
    const d = this.dialog().nativeElement;
    if (!d.open) d.showModal?.();
  }

  close() {
    this.dialog().nativeElement.close?.();
  }

  protected set(field: 'name' | 'phone' | 'address' | 'zone' | 'reference' | 'cashFor', e: Event) {
    this.delivery().patch({ [field]: (e.target as HTMLInputElement).value });
  }

  protected pickZone(v: string) {
    this.zoneChoice.set(v);
    this.delivery().patch({ zone: v === OTRO ? '' : v });
  }

  protected pay(p: Pago) {
    this.delivery().patch({ payment: p });
  }

  protected async submit() {
    const r = await this.delivery().send(
      this.lines(),
      this.totalCop() - this.discountCop(),
      this.applied()?.code ?? null,
    );
    if (!r) return;
    this.done.emit();
    // Se intenta abrir WhatsApp de una vez; si el navegador lo bloquea, queda el botón grande.
    try {
      globalThis.open?.(this.waUrl(), '_blank', 'noopener');
    } catch {
      /* queda el botón */
    }
  }

  protected goBack() {
    this.close();
    this.back.emit();
  }

  protected goHome() {
    this.close();
    this.home.emit();
  }

  protected onClosed() {
    // Al cerrar después de enviar, la próxima vez empieza de nuevo el formulario.
    if (this.delivery().sent()) this.delivery().sent.set(null);
  }
}
