import { Component, computed, input, output } from '@angular/core';
import { formatCop } from './money';
import type { QrRequest, QrRequestLine } from './qr-order';
import { sentenceCase } from './text';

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
        <h2 id="estado-pedido" class="text-[16px] leading-tight font-bold">{{ t().title }}</h2>
        @if (r().ticket) {
          <p class="mt-1 text-[14px] leading-tight">
            Tu número de pedido:
            <strong class="title text-[24px] text-primary tabular-nums">{{ r().ticket }}</strong>
          </p>
        }
        <p class="mt-1 text-[13px] leading-snug text-muted">
          {{ r().table ? r().table + ' · ' : '' }}{{ money(r().totalCop) }}
        </p>
        <p class="mt-1 text-[14px] leading-snug">
          {{ r().status === 'RECHAZADO' ? 'Motivo: ' + (r().rejectReason ?? '') : t().body }}
        </p>
        @if (r().lines.length) {
          <details class="mt-2">
            <summary
              class="flex min-h-12 cursor-pointer items-center text-[14px] font-semibold underline"
            >
              Ver detalle ({{ count() }})
            </summary>
            <ul class="max-h-[40dvh] divide-y divide-line overflow-y-auto">
              @for (l of r().lines; track $index) {
                <li class="flex items-start justify-between gap-3 py-2">
                  <div class="min-w-0">
                    <p class="text-[14px] leading-tight font-bold">
                      {{ l.qty }}× {{ cap(l.productName) }}
                      @if (showVariant(l)) {
                        <span class="font-normal text-muted">· {{ cap(l.variantName) }}</span>
                      }
                    </p>
                    @for (m of l.modifiers; track $index) {
                      <p class="text-[13px] leading-snug text-muted">+ {{ cap(m) }}</p>
                    }
                    @if (l.notes) {
                      <p class="text-[13px] leading-snug text-muted">Nota: {{ l.notes }}</p>
                    }
                  </div>
                  <p class="price shrink-0 text-[14px]">{{ money(l.lineTotalCop) }}</p>
                </li>
              }
            </ul>
          </details>
        }
      </div>
      @if (r().status !== 'PENDIENTE') {
        <button
          type="button"
          class="btn min-h-12 shrink-0 rounded-full border border-control px-4 text-[14px] font-semibold"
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
  protected readonly cap = sentenceCase;
  protected readonly count = computed(() => {
    const n = this.request().lines.reduce((s, l) => s + l.qty, 0);
    return n === 1 ? '1 producto' : `${n} productos`;
  });
  /** El tamaño solo se nombra si no es el único («Doble»; no «Única» ni «Normal»). */
  protected showVariant(l: QrRequestLine) {
    return (
      !!l.variantName && !/^([uú]nic[oa]|normal|est[aá]ndar|regular)$/i.test(l.variantName.trim())
    );
  }
}
