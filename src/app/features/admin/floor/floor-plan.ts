import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { FloorZone } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { ToastService } from '../../../ui/toast';

type Pos = { x: number; y: number };
/** Cuánto se mueve una mesa con cada flecha del teclado (en % del plano). */
const STEP = 2;
const clamp = (v: number) => Math.min(95, Math.max(0, Math.round(v)));

/** Siguiente lugar libre en una cuadrícula de 6 columnas, para ubicar mesas nuevas. */
export function freeSpot(taken: Pos[]): Pos {
  for (let i = 0; i < 60; i++) {
    const p = { x: 4 + (i % 6) * 16, y: 6 + Math.floor(i / 6) * 18 };
    if (!taken.some((t) => Math.abs(t.x - p.x) < 8 && Math.abs(t.y - p.y) < 8)) return p;
  }
  return { x: 0, y: 0 };
}

/**
 * Plano de una zona: se arrastran las mesas con el dedo o el mouse, o con las flechas del
 * teclado (accesible). Las posiciones van en % para verse igual en cualquier pantalla.
 */
@Component({
  selector: 'app-floor-plan',
  imports: [Button],
  template: `
    <div class="flex flex-col gap-3 p-4">
      <p class="text-sm text-muted" [id]="'ayuda-plano-' + zone().id">
        Arrastra cada mesa a su lugar, o selecciónala y muévela con las flechas del teclado.
      </p>
      <div
        class="relative w-full touch-none overflow-hidden rounded-xl border-2 border-dashed border-line bg-background"
        style="aspect-ratio: 16 / 10"
        role="group"
        [attr.aria-label]="'Plano de ' + zone().name"
        (pointermove)="onMove($event)"
        (pointerup)="dragging.set(null)"
        (pointercancel)="dragging.set(null)"
        (pointerleave)="dragging.set(null)"
      >
        @for (t of placed(); track t.id) {
          <button
            type="button"
            class="absolute flex min-h-14 min-w-16 cursor-grab flex-col items-center justify-center rounded-xl border-2 border-primary bg-surface px-2 py-1 text-sm font-bold shadow"
            [class.cursor-grabbing]="dragging() === t.id"
            [style.left.%]="t.pos.x"
            [style.top.%]="t.pos.y"
            [disabled]="readOnly()"
            [attr.aria-describedby]="'ayuda-plano-' + zone().id"
            [attr.aria-label]="t.label + ', ' + t.seats + ' puestos'"
            (pointerdown)="start($event, t.id)"
            (keydown)="onKey($event, t.id)"
          >
            {{ t.label }}
            <span class="text-xs font-normal text-muted" aria-hidden="true">{{ t.seats }} p.</span>
          </button>
        }
      </div>
      @if (unplaced().length) {
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-sm text-muted">Sin ubicar:</span>
          @for (t of unplaced(); track t.id) {
            <button
              appButton
              variant="secondary"
              type="button"
              [disabled]="readOnly()"
              (click)="place(t.id)"
            >
              + {{ t.label }}
            </button>
          }
        </div>
      }
      @if (!readOnly()) {
        <div class="flex flex-wrap gap-2">
          <button
            appButton
            type="button"
            [loading]="saving()"
            [disabled]="!dirty()"
            (click)="save()"
          >
            Guardar plano
          </button>
          @if (dirty()) {
            <button appButton variant="ghost" type="button" (click)="positions.set(initial())">
              Descartar
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class FloorPlan {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastService);

  readonly zone = input.required<FloorZone>();
  readonly readOnly = input(false);
  readonly saved = output<void>();

  private readonly tables = computed(() => this.zone().tables.filter((t) => t.isActive));
  protected readonly initial = computed<Record<string, Pos | null>>(() =>
    Object.fromEntries(
      this.tables().map((t) => [
        t.id,
        t.posX !== null && t.posY !== null ? { x: t.posX, y: t.posY } : null,
      ]),
    ),
  );
  protected readonly positions = linkedSignal(() => this.initial());
  protected readonly placed = computed(() =>
    this.tables()
      .map((t) => ({ ...t, pos: this.positions()[t.id] ?? null }))
      .filter((t): t is typeof t & { pos: Pos } => t.pos !== null),
  );
  protected readonly unplaced = computed(() =>
    this.tables().filter((t) => !this.positions()[t.id]),
  );
  protected readonly dirty = computed(
    () => JSON.stringify(this.positions()) !== JSON.stringify(this.initial()),
  );
  protected readonly dragging = signal<string | null>(null);
  protected readonly saving = signal(false);
  private grab = { dx: 0, dy: 0 };

  protected place(id: string) {
    const taken = Object.values(this.positions()).filter((p): p is Pos => p !== null);
    this.setPos(id, freeSpot(taken));
  }

  protected start(e: PointerEvent, id: string) {
    if (this.readOnly()) return;
    const btn = e.currentTarget as HTMLElement;
    const r = btn.getBoundingClientRect();
    this.grab = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    this.dragging.set(id);
  }

  protected onMove(e: PointerEvent) {
    const id = this.dragging();
    if (!id) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width || !box.height) return;
    this.setPos(id, {
      x: ((e.clientX - this.grab.dx - box.left) / box.width) * 100,
      y: ((e.clientY - this.grab.dy - box.top) / box.height) * 100,
    });
  }

  protected onKey(e: KeyboardEvent, id: string) {
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
    };
    const m = d[e.key];
    const p = this.positions()[id];
    if (!m || !p) return;
    e.preventDefault();
    this.setPos(id, { x: p.x + m[0], y: p.y + m[1] });
  }

  private setPos(id: string, p: Pos) {
    this.positions.update((all) => ({ ...all, [id]: { x: clamp(p.x), y: clamp(p.y) } }));
  }

  protected async save() {
    const before = this.initial();
    const changed = Object.entries(this.positions())
      .filter(([id, p]) => JSON.stringify(p) !== JSON.stringify(before[id]))
      .map(([id, p]) => ({ id, posX: p?.x ?? null, posY: p?.y ?? null }));
    if (!changed.length) return;
    this.saving.set(true);
    try {
      await firstValueFrom(this.http.put('/api/floor/layout', { positions: changed }));
      this.toasts.show(`Plano de ${this.zone().name} guardado.`);
      this.saved.emit();
    } catch (e) {
      this.toasts.show(toApiError(e).message, 'error');
    } finally {
      this.saving.set(false);
    }
  }
}
