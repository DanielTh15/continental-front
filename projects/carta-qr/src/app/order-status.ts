import { Component, computed, input, output } from '@angular/core';
import { formatCop } from './money';
import type { QrRequest } from './qr-order';

const TEXT = {
  PENDIENTE: {
    icon: '⏳',
    title: 'Pedido enviado',
    body: 'Esperando que el mesero lo confirme. No cierres esta página.',
  },
  APROBADO: {
    icon: '✓',
    title: 'Pedido confirmado',
    body: 'Ya está en la cocina.',
  },
  RECHAZADO: {
    icon: '!',
    title: 'El mesero no pudo aceptar tu pedido',
    body: '',
  },
  VENCIDO: {
    icon: '!',
    title: 'Nadie confirmó tu pedido a tiempo',
    body: 'Llama al mesero o vuelve a enviarlo.',
  },
} as const;

/** Cómo va el pedido que el cliente envió desde la mesa (se actualiza solo). */
@Component({
  selector: 'carta-order-status',
  template: `
    <section
      class="flex items-start gap-3 rounded-[22px] border-2 bg-background p-4"
      [class.border-primary]="r().status !== 'PENDIENTE'"
      [class.border-line]="r().status === 'PENDIENTE'"
      aria-labelledby="estado-pedido"
      aria-live="polite"
    >
      <span
        class="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
        aria-hidden="true"
        >{{ t().icon }}</span
      >
      <div class="min-w-0 flex-1">
        <h2 id="estado-pedido" class="text-[16px] leading-tight font-bold">
          {{ t().title }}{{ r().orderNumber ? ' · #' + r().orderNumber : '' }}
        </h2>
        <p class="mt-1 text-[13px] leading-snug text-muted">
          {{ r().table ? r().table + ' · ' : '' }}{{ money(r().totalCop) }}
        </p>
        <p class="mt-1 text-[14px] leading-snug">
          {{ r().status === 'RECHAZADO' ? 'Motivo: ' + (r().rejectReason ?? '') : t().body }}
        </p>
      </div>
      @if (r().status !== 'PENDIENTE') {
        <button
          type="button"
          class="btn min-h-11 shrink-0 rounded-full border border-control px-4 text-[14px] font-semibold"
          (click)="dismiss.emit()"
        >
          Entendido
        </button>
      }
    </section>
  `,
})
export class OrderStatus {
  readonly request = input.required<QrRequest>();
  readonly dismiss = output();
  protected readonly money = formatCop;
  protected readonly r = this.request;
  protected readonly t = computed(() => TEXT[this.request().status]);
}
