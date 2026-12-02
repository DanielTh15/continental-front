import { Component, type ElementRef, input, output, viewChild } from '@angular/core';
import type { Modo } from './delivery-info';

/**
 * Después del logo animado, si el cliente entró sin QR de mesa ni link de domicilios, se le
 * pregunta: ¿está en el restaurante, quiere domicilio o reservar? (experimental). Botones grandes.
 */
@Component({
  selector: 'carta-mode-choice',
  template: `
    <dialog
      #dialog
      class="screen"
      aria-labelledby="modo-titulo"
      (cancel)="$event.preventDefault(); chosen.emit('mesa')"
    >
      <div class="mx-auto flex h-full max-w-md flex-col justify-center gap-5 px-6 py-8">
        <!-- La marca también aquí: el logo de Continental, sin fondo. -->
        <div class="mb-2 flex justify-center">
          <img
            src="brand/logo.webp"
            width="800"
            height="267"
            alt="Continental"
            class="logo-sobre-oscuro h-auto w-[min(72vw,18rem)]"
          />
          <img
            src="brand/logo-tinta.webp"
            width="800"
            height="267"
            alt="Continental"
            class="logo-sobre-claro h-auto w-[min(72vw,18rem)]"
          />
        </div>
        <div>
          <p class="text-[13px] font-extrabold tracking-[0.08em] text-primary">
            BIENVENIDO A {{ restaurant().toUpperCase() }}
          </p>
          <h2 id="modo-titulo" class="title mt-1 text-[32px] leading-tight">
            {{ reservations() ? '¿Qué quieres hacer?' : '¿Cómo quieres pedir?' }}
          </h2>
        </div>
        <button
          type="button"
          class="btn flex min-h-24 flex-col items-start justify-center gap-1 rounded-[24px] bg-primary px-6 text-left text-on-primary"
          (click)="chosen.emit('mesa')"
        >
          <span class="text-[20px] font-extrabold">Estoy en el restaurante</span>
          <span class="text-[14px] opacity-90">Pido desde mi mesa o para llevar</span>
        </button>
        @if (delivery()) {
          <button
            type="button"
            class="btn flex min-h-24 flex-col items-start justify-center gap-1 rounded-[24px] border-2 border-primary px-6 text-left"
            (click)="chosen.emit('domicilio')"
          >
            <span class="text-[20px] font-extrabold">Quiero un domicilio</span>
            <span class="text-[14px] text-muted">Te lo llevamos a tu casa</span>
          </button>
        }
        @if (reservations()) {
          <button
            type="button"
            class="btn flex min-h-24 flex-col items-start justify-center gap-1 rounded-[24px] border-2 border-primary px-6 text-left"
            (click)="chosen.emit('reserva')"
          >
            <span class="text-[20px] font-extrabold">Reservar una mesa</span>
            <span class="text-[14px] text-muted">Mira qué mesas hay libres y aparta la tuya</span>
          </button>
        }
      </div>
    </dialog>
  `,
})
export class ModeChoice {
  readonly restaurant = input('');
  readonly delivery = input(true);
  readonly reservations = input(false);
  readonly chosen = output<Modo | 'reserva'>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  show() {
    const d = this.dialog().nativeElement;
    if (!d.open) d.showModal?.();
  }

  close() {
    this.dialog().nativeElement.close?.();
  }
}
