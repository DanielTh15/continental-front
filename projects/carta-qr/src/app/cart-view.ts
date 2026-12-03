import { Component, computed, input, model, output } from '@angular/core';
import { type AppliedCode, type CartLine, MAX_QTY } from './cart';
import { DiscountField } from './discount-field';
import { formatCop } from './money';
import { Photo } from './photo';
import { sentenceCase } from './text';

/** "Doble. Queso, Tocineta": tamaño (si hay más de uno) y adicionales. */
export function lineDetails(l: CartLine): string {
  const parts: string[] = [];
  if (l.product.variants.length > 1) parts.push(sentenceCase(l.variant.name));
  if (l.modifiers.length) parts.push(l.modifiers.map((m) => sentenceCase(m.name)).join(', '));
  return parts.join('. ');
}

/**
 * El pedido: filas con miniatura, nombre, detalle o nota, cantidad y total; el total, el aviso y
 * "Mostrar al mesero". Aún no se envía (Fase 8). Se usa en la pantalla del pedido (teléfono) y en
 * el panel (tableta y escritorio); el contenido proyectado va al lado del título (botón volver).
 */
@Component({
  selector: 'carta-cart-view',
  imports: [Photo, DiscountField],
  host: { class: 'flex min-h-0 flex-col' },
  template: `
    <div class="flex items-center gap-3 px-5 pt-4 pb-3">
      <ng-content />
      <div class="min-w-0 flex-1">
        <h2 [id]="headingId()" class="title text-[22px] leading-tight">Tu pedido</h2>
        <p class="text-[13px] text-muted">{{ countText() }}</p>
      </div>
    </div>

    @if (lines().length === 0) {
      <p class="px-5 pb-6 text-[14px] leading-relaxed text-muted">
        Aún no has elegido nada. Toca un plato para verlo o el botón + para agregarlo.
      </p>
    } @else {
      <ul class="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-5">
        @for (l of lines(); track l.key) {
          <li class="flex gap-3 py-3">
            <carta-photo
              class="size-14 shrink-0 rounded-[14px]"
              [photo]="l.product.photo"
              sizes="56px"
            />
            <div class="flex min-w-0 flex-1 flex-col gap-2">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-[15px] leading-tight font-bold">{{ cap(l.product.name) }}</p>
                  @if (details(l); as d) {
                    <p class="mt-0.5 text-[12px] leading-snug text-muted">{{ d }}</p>
                  }
                  @if (l.note) {
                    <p class="mt-0.5 text-[12px] leading-snug text-muted">Nota: {{ l.note }}</p>
                  }
                </div>
                <p class="price shrink-0 text-[15px]">{{ money(l.totalCop) }}</p>
              </div>
              <div
                class="flex items-center self-start rounded-full border border-control"
                role="group"
                [attr.aria-label]="'Cantidad de ' + cap(l.product.name)"
              >
                <button
                  type="button"
                  class="btn grid size-11 place-items-center rounded-full text-[18px] font-bold"
                  [attr.aria-label]="l.qty === 1 ? 'Quitar' : 'Uno menos'"
                  (click)="qty.emit({ key: l.key, qty: l.qty - 1 })"
                >
                  −
                </button>
                <span class="w-6 text-center text-[15px] font-bold tabular-nums">{{ l.qty }}</span>
                <button
                  type="button"
                  class="btn grid size-11 place-items-center rounded-full text-[18px] font-bold disabled:text-muted"
                  aria-label="Uno más"
                  [disabled]="l.qty >= maxQty"
                  (click)="qty.emit({ key: l.key, qty: l.qty + 1 })"
                >
                  +
                </button>
              </div>
            </div>
          </li>
        }
      </ul>

      <div
        class="flex flex-col gap-4 border-t border-line px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        @if (cartaCode() && (ordering() || mode() === 'domicilio')) {
          <carta-discount-field
            [cartaCode]="cartaCode()"
            [idPrefix]="idPrefix()"
            [applies]="codeApplies()"
            [(code)]="code"
          />
        }
        @if (discountCop() > 0) {
          <p class="flex items-baseline justify-between text-[14px] text-muted">
            <span>Productos</span>
            <span class="tabular-nums">{{ money(totalCop()) }}</span>
          </p>
          <p class="flex items-baseline justify-between text-[15px] font-bold text-primary">
            <span>Descuento {{ code()?.code }}</span>
            <span class="tabular-nums">-{{ money(discountCop()) }}</span>
          </p>
        }
        <p class="flex items-baseline justify-between">
          <span class="text-[16px] font-bold">{{
            mode() === 'domicilio' ? (discountCop() > 0 ? 'Con descuento' : 'Productos') : 'Total'
          }}</span>
          <span class="title text-[28px] tabular-nums">{{
            money(totalCop() - discountCop())
          }}</span>
        </p>
        @if (mode() === 'domicilio') {
          <p class="flex items-baseline justify-between text-[14px] text-muted">
            <span>Domicilio</span>
            <span class="tabular-nums">{{ feeText() }}</span>
          </p>
          @if (belowMin()) {
            <p class="rounded-[16px] bg-surface p-4 text-[13px] leading-relaxed text-notice">
              El pedido mínimo para domicilio es <strong>{{ money(minOrderCop()) }}</strong>. Te
              faltan {{ money(minOrderCop() - totalCop()) }}.
            </p>
          }
          <button
            type="button"
            class="btn min-h-14 rounded-full bg-primary px-5 text-[16px] font-bold text-on-primary disabled:opacity-60"
            [disabled]="belowMin()"
            (click)="deliver.emit()"
          >
            Continuar con el domicilio
          </button>
        } @else if (ordering()) {
          @if (table(); as t) {
            <p class="rounded-[16px] bg-surface p-4 text-[13px] leading-relaxed text-notice">
              <strong class="font-bold">{{ t }}.</strong>
              El mesero revisa tu pedido y lo pasa a la cocina.
            </p>
          } @else {
            <div class="flex flex-col gap-1.5">
              <label [for]="idPrefix() + '-mesa'" class="text-[14px] font-bold"
                >Número de tu mesa</label
              >
              <input
                [id]="idPrefix() + '-mesa'"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                enterkeyhint="send"
                maxlength="20"
                placeholder="Ej. 4"
                class="h-12 w-full rounded-full border border-control bg-surface px-5 text-[18px] font-bold placeholder:font-normal placeholder:text-muted"
                [attr.aria-describedby]="idPrefix() + '-mesa-ayuda'"
                [value]="mesaNumero()"
                (input)="mesaNumero.set($any($event.target).value)"
                (keydown.enter)="send.emit()"
              />
              <p [id]="idPrefix() + '-mesa-ayuda'" class="text-[13px] leading-snug text-muted">
                Está marcado en tu mesa. El mesero revisa tu pedido y lo pasa a la cocina.
              </p>
            </div>
          }
          @if (waiting()) {
            <p class="rounded-[16px] bg-surface p-4 text-[13px] leading-relaxed text-notice">
              Tu pedido anterior espera al mesero. Cuando lo confirme, podrás enviar este.
            </p>
          }
          @if (error()) {
            <p
              class="rounded-[16px] border-2 border-primary p-4 text-[13px] leading-relaxed"
              role="alert"
            >
              <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
            </p>
          }
          <button
            type="button"
            class="btn min-h-12 rounded-full bg-primary px-5 text-[15px] font-bold text-on-primary disabled:opacity-60"
            [disabled]="sending() || waiting()"
            [attr.aria-busy]="sending()"
            (click)="send.emit()"
          >
            {{ sending() ? 'Enviando…' : error() ? 'Reintentar envío' : 'Enviar pedido' }}
          </button>
          <button
            type="button"
            class="btn min-h-12 rounded-full px-5 text-[14px] font-semibold underline"
            (click)="showWaiter.emit()"
          >
            Mostrar al mesero
          </button>
        } @else {
          <p class="rounded-[16px] bg-surface p-4 text-[13px] leading-relaxed text-notice">
            <strong class="font-bold">Muéstrale esta pantalla al mesero.</strong>
            Él toma tu pedido y lo pasa a la cocina.
          </p>
          <button
            type="button"
            class="btn min-h-12 rounded-full bg-ink px-5 text-[15px] font-bold text-on-ink"
            (click)="showWaiter.emit()"
          >
            Mostrar al mesero
          </button>
        }
      </div>
    }
  `,
})
export class CartView {
  readonly lines = input.required<CartLine[]>();
  readonly totalCop = input.required<number>();
  readonly count = input.required<number>();
  /** Hay dos vistas del pedido (pantalla y panel): cada una con sus propios ids. */
  readonly idPrefix = input('pedido');
  readonly qty = output<{ key: string; qty: number }>();
  readonly showWaiter = output();
  /** El restaurante recibe pedidos desde la carta. */
  readonly ordering = input(false);
  /** «Mesa 4» si vino de un QR de mesa; si no, el cliente escribe el número (`mesaNumero`). */
  readonly table = input<string | null>(null);
  readonly mesaNumero = model('');
  readonly sending = input(false);
  readonly waiting = input(false);
  readonly error = input<string | null>(null);
  readonly send = output();
  /** «domicilio»: en vez de la mesa, el botón para llenar los datos de entrega. */
  readonly mode = input<'mesa' | 'domicilio'>('mesa');
  readonly deliveryFeeCop = input(0);
  /** Hay barrios con costos distintos: el costo se ve «desde» hasta elegir el barrio. */
  readonly feeVaries = input(false);
  readonly minOrderCop = input(0);
  readonly deliver = output();
  /** Código de descuento (experimental). */
  readonly cartaCode = input('');
  readonly code = model<AppliedCode | null>(null);
  readonly discountCop = input(0);
  readonly codeApplies = input(true);
  protected readonly belowMin = computed(() => this.totalCop() < this.minOrderCop());
  protected readonly feeText = computed(() =>
    this.deliveryFeeCop() === 0 && !this.feeVaries()
      ? 'Gratis'
      : this.feeVaries()
        ? 'Según tu barrio'
        : formatCop(this.deliveryFeeCop()),
  );

  protected readonly maxQty = MAX_QTY;
  protected readonly cap = sentenceCase;
  protected readonly money = formatCop;
  protected readonly details = lineDetails;
  protected readonly countText = computed(() =>
    this.count() === 1 ? '1 producto' : `${this.count()} productos`,
  );

  protected headingId() {
    return `${this.idPrefix()}-titulo`;
  }
}
