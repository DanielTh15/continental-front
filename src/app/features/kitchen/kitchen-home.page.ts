import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import type { KitchenBoard, KitchenTicket } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';
import { ToastService } from '../../ui/toast';
import { showVariant } from '../waiter/orders.service';
import { KitchenApi, waitTone } from './kitchen.api';

/** Cada cuánto se piden comandas nuevas (hasta que llegue el tiempo real por WebSocket). */
export const KITCHEN_POLL_MS = 5_000;
const STATION_KEY = 'pos:cocina:estacion';

type Line = KitchenTicket['lines'][number];

const TONE_CLASS = {
  ok: 'border-line',
  warn: 'border-warning',
  late: 'border-danger',
} as const;

/** Pantalla de cocina: a pantalla completa, sin navegación (se usa en un monitor o una TV). */
@Component({
  selector: 'app-kitchen-home-page',
  imports: [EmptyState, Button, RouterLink],
  template: `
    <main class="flex min-h-dvh flex-col gap-4 px-4 py-4">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold">
          Cocina · {{ auth.session()?.tenant?.name }}
          <span class="ml-2 text-base font-normal text-muted" aria-live="polite"
            >{{ pending().length }} comanda{{ pending().length === 1 ? '' : 's' }}</span
          >
        </h1>
        <div class="flex flex-wrap gap-2">
          <button
            appButton
            variant="secondary"
            type="button"
            [attr.aria-pressed]="sound()"
            (click)="toggleSound()"
          >
            {{ sound() ? '🔔 Sonido activo' : '🔕 Activar sonido' }}
          </button>
          @if (auth.role() !== 'COCINA') {
            <a appButton variant="secondary" routerLink="/">Volver</a>
          }
          <button appButton variant="secondary" type="button" (click)="auth.logout()">Salir</button>
        </div>
      </header>

      @if ((board()?.stations ?? []).length > 1) {
        <div class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Estación">
          <button
            type="button"
            class="min-h-12 shrink-0 rounded-full border-2 px-4 font-semibold"
            [class]="
              station() === null ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
            "
            [attr.aria-pressed]="station() === null"
            (click)="pickStation(null)"
          >
            Todas
          </button>
          @for (s of board()!.stations; track s.id) {
            <button
              type="button"
              class="min-h-12 shrink-0 rounded-full border-2 px-4 font-semibold"
              [class]="
                station() === s.id ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
              "
              [attr.aria-pressed]="station() === s.id"
              (click)="pickStation(s.id)"
            >
              {{ s.name }}
            </button>
          }
        </div>
      }

      @if (error() && !board()) {
        <app-empty-state icon="!" title="No se pudieron cargar las comandas" [text]="error()!">
          <button appButton variant="secondary" type="button" (click)="load()">Reintentar</button>
        </app-empty-state>
      } @else if (!board()) {
        <p class="text-muted" role="status">Cargando comandas…</p>
      } @else if (tickets().length === 0) {
        <app-empty-state
          icon="👨‍🍳"
          title="Sin comandas"
          text="Cuando un mesero envíe un pedido aparece aquí, con su hora de llegada."
        />
      } @else {
        @if (error()) {
          <p class="rounded-xl border-2 border-danger bg-danger-soft px-4 py-2" role="alert">
            <span aria-hidden="true">! </span>Sin conexión: lo que ves puede estar desactualizado.
          </p>
        }
        <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          @for (t of tickets(); track ticketKey(t)) {
            <li
              class="flex flex-col gap-3 rounded-2xl border-4 bg-surface p-4"
              [class]="done(t) ? 'border-success opacity-80' : toneClass(t)"
            >
              <div class="flex items-start justify-between gap-2">
                <div>
                  <p class="text-2xl leading-tight font-bold">{{ where(t) }}</p>
                  <p class="text-sm text-muted">
                    #{{ t.number }}{{ t.batch > 1 ? ' · envío ' + t.batch : ''
                    }}{{ t.station && !station() ? ' · ' + t.station.name : '' }}
                  </p>
                </div>
                <p class="text-right">
                  <span class="block text-2xl font-bold tabular-nums">{{ minutes(t) }} min</span>
                  <span class="text-sm font-semibold">{{ waitLabel(t) }}</span>
                </p>
              </div>
              <ul class="flex flex-col gap-2">
                @for (l of t.lines; track l.id) {
                  <li class="flex items-start justify-between gap-2 border-t border-line pt-2">
                    <div class="min-w-0">
                      <p class="text-lg font-bold" [class.line-through]="l.status === 'LISTO'">
                        {{ l.qty }}× {{ l.productName }}
                        @if (showVariant(l.variantName)) {
                          <span class="font-normal">· {{ l.variantName }}</span>
                        }
                      </p>
                      @if (l.modifiers.length) {
                        <p>+ {{ l.modifiers.join(', ') }}</p>
                      }
                      @if (l.notes) {
                        <p class="font-semibold"><span aria-hidden="true">✎ </span>{{ l.notes }}</p>
                      }
                    </div>
                    @switch (l.status) {
                      @case ('PENDIENTE') {
                        <button
                          appButton
                          variant="secondary"
                          type="button"
                          [loading]="busy().has(l.id)"
                          (click)="mark(l, 'PREPARANDO')"
                        >
                          Empezar<span class="sr-only"> {{ l.productName }}</span>
                        </button>
                      }
                      @case ('PREPARANDO') {
                        <button
                          appButton
                          type="button"
                          [loading]="busy().has(l.id)"
                          (click)="mark(l, 'LISTO')"
                        >
                          Listo<span class="sr-only"> {{ l.productName }}</span>
                        </button>
                      }
                      @default {
                        <span class="shrink-0 font-semibold"
                          ><span aria-hidden="true">✓ </span>Listo</span
                        >
                      }
                    }
                  </li>
                }
              </ul>
              @if (!done(t) && t.lines.length > 1) {
                <button appButton variant="secondary" type="button" (click)="allReady(t)">
                  Todo listo
                </button>
              }
              @if (done(t)) {
                <p class="text-sm font-semibold">Esperando al mesero</p>
              }
            </li>
          }
        </ul>
      }
    </main>
  `,
})
export class KitchenHomePage {
  protected readonly auth = inject(AuthStore);
  private readonly api = inject(KitchenApi);
  private readonly toast = inject(ToastService);
  protected readonly board = signal<KitchenBoard | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(new Set<string>());
  protected readonly station = signal<string | null>(readStation());
  protected readonly sound = signal(false);
  protected readonly showVariant = showVariant;
  private readonly now = signal(Date.now());
  private seen: Set<string> | null = null;
  private audio: AudioContext | null = null;

  /** Primero lo que falta, de la más antigua a la más nueva; lo ya listo al final. */
  protected readonly tickets = computed(() =>
    [...(this.board()?.tickets ?? [])].sort(
      (a, b) => Number(this.done(a)) - Number(this.done(b)) || a.firedAt.localeCompare(b.firedAt),
    ),
  );
  protected readonly pending = computed(() => this.tickets().filter((t) => !this.done(t)));

  constructor() {
    void this.load();
    const poll = setInterval(() => void this.load(), KITCHEN_POLL_MS);
    const clock = setInterval(() => this.now.set(Date.now()), 15_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(poll);
      clearInterval(clock);
      void this.audio?.close();
    });
  }

  async load() {
    try {
      const board = await this.api.board(this.station());
      this.announce(board);
      this.board.set(board);
      this.error.set(null);
    } catch (e) {
      this.error.set(toApiError(e).message);
    }
  }

  protected pickStation(id: string | null) {
    this.station.set(id);
    try {
      if (id) localStorage.setItem(STATION_KEY, id);
      else localStorage.removeItem(STATION_KEY);
    } catch {
      /* sin almacenamiento: solo dura esta sesión */
    }
    this.seen = null;
    void this.load();
  }

  protected ticketKey(t: KitchenTicket) {
    return `${t.orderId}:${t.station?.id ?? '-'}:${t.batch}`;
  }

  protected done(t: KitchenTicket) {
    return t.lines.every((l) => l.status === 'LISTO');
  }

  protected where(t: KitchenTicket) {
    if (t.type === 'LLEVAR') return t.customerName ? `Llevar · ${t.customerName}` : 'Para llevar';
    return t.tables.join(' + ') || 'Mesa';
  }

  protected minutes(t: KitchenTicket) {
    return Math.max(0, Math.floor((this.now() - Date.parse(t.firedAt)) / 60_000));
  }

  protected toneClass(t: KitchenTicket) {
    return TONE_CLASS[waitTone(this.minutes(t))];
  }

  /** El color nunca va solo: también se dice con palabras. */
  protected waitLabel(t: KitchenTicket) {
    if (this.done(t)) return 'Lista';
    return { ok: 'A tiempo', warn: 'Se demora', late: 'Atrasada' }[waitTone(this.minutes(t))];
  }

  protected async mark(l: Line, status: 'PREPARANDO' | 'LISTO') {
    this.busy.update((s) => new Set(s).add(l.id));
    try {
      await this.api.setStatus(l.id, status);
      this.patch(l.id, status);
    } catch (e) {
      this.toast.show(toApiError(e).message, 'error');
    } finally {
      this.busy.update((s) => {
        const n = new Set(s);
        n.delete(l.id);
        return n;
      });
    }
  }

  protected async allReady(t: KitchenTicket) {
    for (const l of t.lines.filter((x) => x.status !== 'LISTO')) await this.mark(l, 'LISTO');
  }

  protected toggleSound() {
    const on = !this.sound();
    this.sound.set(on);
    if (on) {
      try {
        this.audio ??= new AudioContext();
        void this.audio.resume();
        this.beep();
      } catch {
        this.sound.set(false);
      }
    }
  }

  private patch(lineId: string, status: Line['status']) {
    this.board.update((b) =>
      b
        ? {
            ...b,
            tickets: b.tickets.map((t) => ({
              ...t,
              lines: t.lines.map((l) => (l.id === lineId ? { ...l, status } : l)),
            })),
          }
        : b,
    );
  }

  /** Suena cuando llega una comanda que no estaba (no en la primera carga). */
  private announce(board: KitchenBoard) {
    const keys = new Set(board.tickets.map((t) => this.ticketKey(t)));
    const fresh = this.seen !== null && [...keys].some((k) => !this.seen!.has(k));
    this.seen = keys;
    if (fresh && this.sound()) this.beep();
  }

  private beep() {
    const ctx = this.audio;
    if (!ctx) return;
    for (const [i, freq] of [880, 1320].entries()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.17);
    }
  }
}

function readStation(): string | null {
  try {
    return localStorage.getItem(STATION_KEY);
  } catch {
    return null;
  }
}
