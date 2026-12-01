import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toApiError } from '../../core/api/api-error';
import type { KitchenBoard, KitchenTicket } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { Button } from '../../ui/button';
import { EmptyState } from '../../ui/empty-state';
import { ToastService } from '../../ui/toast';
import { showVariant } from '../waiter/orders.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { DEFAULT_WAIT, KitchenApi, waitTone } from './kitchen.api';

/** Respaldo: si el aviso en vivo se cae, igual se piden las comandas cada tanto. */
export const KITCHEN_POLL_MS = 30_000;
const STATION_KEY = 'pos:cocina:estacion';
const BIG_KEY = 'pos:cocina:grande';
const SEEN_KEY = 'pos:cocina:visto';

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
    <main class="flex min-h-dvh flex-col gap-4 px-4 py-4" [style.zoom]="big() ? 1.35 : null">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold">
          Cocina · {{ auth.session()?.tenant?.name }}
          <span class="ml-2 text-base font-normal text-muted" aria-live="polite"
            >{{ pending().length }} comanda{{ pending().length === 1 ? '' : 's' }}</span
          >
        </h1>
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-sm font-semibold" role="status">
            {{ rt.live() ? '● En vivo' : '○ Reconectando…' }}
          </span>
          <button
            appButton
            variant="secondary"
            type="button"
            [attr.aria-pressed]="big()"
            (click)="toggleBig()"
          >
            {{ big() ? 'Letra normal' : 'Letra grande (TV)' }}
          </button>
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
          <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-2" role="alert">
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
              @if (notice(t); as n) {
                <div
                  class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-warning bg-warning-soft px-3 py-2"
                  role="alert"
                >
                  <p class="font-bold"><span aria-hidden="true">⚠ </span>{{ n }}</p>
                  <button appButton variant="secondary" type="button" (click)="ack(t)">
                    Visto<span class="sr-only"> pedido {{ t.number }}</span>
                  </button>
                </div>
              }
              <ul class="flex flex-col gap-2">
                @for (l of t.lines; track l.id) {
                  <li class="flex items-start justify-between gap-2 border-t border-line pt-2">
                    <div class="min-w-0">
                      <p
                        class="text-lg font-bold"
                        [class.line-through]="l.status === 'LISTO' || l.status === 'ANULADO'"
                      >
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
                      @if (l.status === 'ANULADO') {
                        <p class="font-semibold">Motivo: {{ l.voidReason }}</p>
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
                      @case ('ANULADO') {
                        <span class="shrink-0 font-bold"
                          ><span aria-hidden="true">✕ </span>Anulado</span
                        >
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
              @if (!done(t) && live(t).length > 1) {
                <button appButton variant="secondary" type="button" (click)="allReady(t)">
                  Todo listo
                </button>
              }
              @if (cancelled(t)) {
                <p class="text-sm font-semibold">Pedido anulado: no prepares nada.</p>
              } @else if (done(t)) {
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
  protected readonly rt = inject(RealtimeService);
  protected readonly big = signal(readFlag(BIG_KEY));
  /** Avisos ya vistos: platos anulados y cambios de mesa («Visto»). */
  private readonly seenNotices = signal(readSeen());
  /** Rótulo anterior de cada comanda, para avisar si la movieron de mesa. */
  private readonly lastWhere = new Map<string, string>();
  private readonly moved = signal(new Map<string, string>());
  private readonly toast = inject(ToastService);
  protected readonly board = signal<KitchenBoard | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(new Set<string>());
  protected readonly station = signal<string | null>(readStation());
  protected readonly sound = signal(false);
  protected readonly showVariant = showVariant;
  private readonly now = signal(Date.now());
  private seen: Set<string> | null = null;
  private hadVoids: boolean | null = null;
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
    const live = this.rt.on('pedidos', 'ajustes').subscribe(() => void this.load());
    inject(DestroyRef).onDestroy(() => {
      live.unsubscribe();
      clearInterval(poll);
      clearInterval(clock);
      void this.audio?.close();
    });
  }

  async load() {
    try {
      const board = await this.api.board(this.station());
      this.announce(board);
      this.trackMoves(board);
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

  /** Platos que siguen en pie (sin los anulados). */
  protected live(t: KitchenTicket) {
    return t.lines.filter((l) => l.status !== 'ANULADO');
  }

  protected done(t: KitchenTicket) {
    return this.live(t).every((l) => l.status === 'LISTO');
  }

  protected cancelled(t: KitchenTicket) {
    return this.live(t).length === 0;
  }

  /** Qué cambió en la comanda y la cocina aún no ha visto (o null). */
  protected notice(t: KitchenTicket): string | null {
    const seen = this.seenNotices();
    const parts: string[] = [];
    const moved = this.moved().get(this.ticketKey(t));
    if (moved && !seen.has(`mesa:${this.ticketKey(t)}:${this.where(t)}`))
      parts.push(`Cambió de mesa: antes ${moved}, ahora ${this.where(t)}`);
    const voided = t.lines.filter((l) => l.status === 'ANULADO' && !seen.has(l.id));
    if (voided.length)
      parts.push(
        `Anularon ${voided.map((l) => `${l.qty}× ${l.productName}`).join(', ')}` +
          (voided.some((l) => l.voidedAfterStart) ? ' (ya se estaba preparando)' : ''),
      );
    return parts.length ? parts.join(' · ') : null;
  }

  protected ack(t: KitchenTicket) {
    const next = new Set(this.seenNotices());
    for (const l of t.lines) if (l.status === 'ANULADO') next.add(l.id);
    next.add(`mesa:${this.ticketKey(t)}:${this.where(t)}`);
    this.seenNotices.set(next);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...next].slice(-300)));
    } catch {
      /* sin almacenamiento: solo dura esta sesión */
    }
  }

  protected toggleBig() {
    const on = !this.big();
    this.big.set(on);
    try {
      if (on) localStorage.setItem(BIG_KEY, '1');
      else localStorage.removeItem(BIG_KEY);
    } catch {
      /* sin almacenamiento */
    }
  }

  protected where(t: KitchenTicket) {
    if (t.type === 'LLEVAR') return t.customerName ? `Llevar · ${t.customerName}` : 'Para llevar';
    if (t.type === 'DOMICILIO')
      return t.customerName ? `Domicilio · ${t.customerName}` : 'Domicilio';
    return t.tables.join(' + ') || 'Mesa';
  }

  protected minutes(t: KitchenTicket) {
    return Math.max(0, Math.floor((this.now() - Date.parse(t.firedAt)) / 60_000));
  }

  private limits() {
    return this.board()?.settings ?? DEFAULT_WAIT;
  }

  protected toneClass(t: KitchenTicket) {
    return TONE_CLASS[waitTone(this.minutes(t), this.limits())];
  }

  /** El color nunca va solo: también se dice con palabras. */
  protected waitLabel(t: KitchenTicket) {
    if (this.cancelled(t)) return 'Anulada';
    if (this.done(t)) return 'Lista';
    return { ok: 'A tiempo', warn: 'Se demora', late: 'Atrasada' }[
      waitTone(this.minutes(t), this.limits())
    ];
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
    for (const l of this.live(t).filter((x) => x.status !== 'LISTO')) await this.mark(l, 'LISTO');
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

  /** Guarda el rótulo anterior de cada comanda cuando el pedido cambia de mesa. */
  private trackMoves(board: KitchenBoard) {
    const moved = new Map(this.moved());
    for (const t of board.tickets) {
      const k = this.ticketKey(t);
      const now = this.where(t);
      const before = this.lastWhere.get(k);
      if (before !== undefined && before !== now) moved.set(k, before);
      this.lastWhere.set(k, now);
    }
    this.moved.set(moved);
  }

  /** Suena cuando llega una comanda que no estaba (no en la primera carga). */
  private announce(board: KitchenBoard) {
    const keys = new Set(board.tickets.map((t) => this.ticketKey(t)));
    const fresh = this.seen !== null && [...keys].some((k) => !this.seen!.has(k));
    // También suena si anularon algo nuevo (la cocina debe parar de prepararlo).
    const voided = board.tickets.some((t) =>
      t.lines.some((l) => l.status === 'ANULADO' && !this.seenNotices().has(l.id)),
    );
    const newVoid = voided && this.hadVoids === false;
    this.hadVoids = voided;
    this.seen = keys;
    if ((fresh || newVoid) && this.sound()) this.beep();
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

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function readSeen(): Set<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
