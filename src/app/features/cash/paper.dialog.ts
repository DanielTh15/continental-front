import { DialogRef } from '@angular/cdk/dialog';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import type { Order, WaiterBootstrap } from '../../core/api/types';
import { formatCop } from '../../core/format/money';
import { matchesProduct } from '../../core/format/search';
import { Button } from '../../ui/button';
import { DialogFrame } from '../../ui/dialog-frame';
import { INPUT_CLASS } from '../../ui/field';

interface PaperLine {
  variantId: string;
  name: string;
  priceCop: number;
  qty: number;
}

/** Hora local para <input type="datetime-local">: 2026-12-01T13:05. */
export function localInputValue(d: Date): string {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

/**
 * Contingencia: cargar una comanda escrita en papel. Queda con la hora de la hoja, no pasa por
 * cocina (ya se sirvió), descuenta inventario y aparece en la lista para cobrarla.
 */
@Component({
  selector: 'app-paper-dialog',
  imports: [DialogFrame, Button],
  template: `
    <app-dialog-frame
      title="Comanda de papel"
      subtitle="Lo que se anotó a mano cuando no había sistema."
    >
      <div class="flex flex-col gap-4">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="flex flex-col gap-1 font-semibold" for="papel-hoja">
            Número de la hoja
            <input
              id="papel-hoja"
              [class]="inputClass"
              [value]="ref()"
              (input)="ref.set($any($event.target).value)"
            />
          </label>
          <label class="flex flex-col gap-1 font-semibold" for="papel-hora">
            Hora de la hoja
            <input
              id="papel-hora"
              type="datetime-local"
              [class]="inputClass"
              [value]="at()"
              (change)="at.set($any($event.target).value)"
            />
          </label>
          <label class="flex flex-col gap-1 font-semibold" for="papel-tipo">
            Tipo
            <select
              id="papel-tipo"
              [class]="inputClass"
              [value]="type()"
              (change)="type.set($any($event.target).value)"
            >
              <option value="MESA">Mesa</option>
              <option value="LLEVAR">Para llevar</option>
            </select>
          </label>
          @if (type() === 'MESA') {
            <label class="flex flex-col gap-1 font-semibold" for="papel-mesa">
              Mesa
              <select
                id="papel-mesa"
                [class]="inputClass"
                [value]="tableId()"
                (change)="tableId.set($any($event.target).value)"
              >
                <option value="">Elige…</option>
                @for (t of tables(); track t.id) {
                  <option [value]="t.id">{{ t.label }}</option>
                }
              </select>
            </label>
          }
        </div>

        <label class="flex flex-col gap-1 font-semibold" for="papel-buscar">
          Buscar plato
          <input
            id="papel-buscar"
            type="search"
            [class]="inputClass"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </label>
        <ul class="flex max-h-56 flex-col gap-1 overflow-y-auto" aria-label="Platos de la carta">
          @for (v of found(); track v.variantId) {
            <li>
              <button
                type="button"
                class="flex min-h-11 w-full items-center justify-between rounded-lg border border-line px-3 text-left hover:border-primary"
                (click)="add(v)"
              >
                <span>{{ v.name }}</span><span class="tabular-nums">{{ money(v.priceCop) }} +</span>
              </button>
            </li>
          }
        </ul>

        <section aria-labelledby="papel-lineas">
          <h3 id="papel-lineas" class="font-bold">En la hoja · {{ money(total()) }}</h3>
          <ul class="flex flex-col gap-1">
            @for (l of lines(); track l.variantId) {
              <li class="flex items-center justify-between gap-2">
                <span>{{ l.qty }} × {{ l.name }}</span>
                <span class="flex items-center gap-1">
                  <button
                    appButton
                    variant="ghost"
                    type="button"
                    [attr.aria-label]="'Quitar uno de ' + l.name"
                    (click)="dec(l.variantId)"
                  >
                    −
                  </button>
                  <button
                    appButton
                    variant="ghost"
                    type="button"
                    [attr.aria-label]="'Agregar uno de ' + l.name"
                    (click)="add(l)"
                  >
                    +
                  </button>
                </span>
              </li>
            } @empty {
              <li class="text-muted">Toca los platos de la carta para anotarlos.</li>
            }
          </ul>
        </section>

        @if (error()) {
          <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            {{ error() }}
          </p>
        }
      </div>
      <div actions class="contents">
        <button appButton variant="secondary" type="button" (click)="ref_.close()">Cancelar</button>
        <button
          appButton
          type="button"
          [loading]="sending()"
          [disabled]="!lines().length"
          (click)="save()"
        >
          Cargar hoja
        </button>
      </div>
    </app-dialog-frame>
  `,
})
export class PaperDialog {
  private readonly http = inject(HttpClient);
  protected readonly ref_ = inject(DialogRef<Order>);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly money = formatCop;

  protected readonly boot = httpResource<WaiterBootstrap>(() => '/api/bootstrap/mesero');
  protected readonly tables = computed(() =>
    (this.boot.value()?.zones ?? []).flatMap((z) => z.tables),
  );
  private readonly variants = computed(() =>
    (this.boot.value()?.menu.categories ?? []).flatMap((c) =>
      c.products.flatMap((p) =>
        p.variants.map((v) => ({
          variantId: v.id,
          name: v.name === 'Único' ? p.name : `${p.name} · ${v.name}`,
          priceCop: v.priceCop,
          product: p,
          category: c.name,
        })),
      ),
    ),
  );
  protected readonly query = signal('');
  protected readonly found = computed(() => {
    const q = this.query().trim();
    const all = this.variants();
    return (q ? all.filter((v) => matchesProduct(v.product, v.category, q)) : all).slice(0, 30);
  });

  protected readonly ref = signal('');
  protected readonly at = signal(localInputValue(new Date()));
  protected readonly type = signal<'MESA' | 'LLEVAR'>('MESA');
  protected readonly tableId = signal('');
  protected readonly lines = signal<PaperLine[]>([]);
  protected readonly total = computed(() =>
    this.lines().reduce((s, l) => s + l.qty * l.priceCop, 0),
  );
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected add(v: Pick<PaperLine, 'variantId' | 'name' | 'priceCop'>) {
    this.lines.update((ls) =>
      ls.some((l) => l.variantId === v.variantId)
        ? ls.map((l) => (l.variantId === v.variantId ? { ...l, qty: l.qty + 1 } : l))
        : [...ls, { variantId: v.variantId, name: v.name, priceCop: v.priceCop, qty: 1 }],
    );
  }
  protected dec(id: string) {
    this.lines.update((ls) =>
      ls.map((l) => (l.variantId === id ? { ...l, qty: l.qty - 1 } : l)).filter((l) => l.qty > 0),
    );
  }

  protected async save() {
    this.sending.set(true);
    this.error.set(null);
    try {
      const order = await firstValueFrom(
        this.http.post<Order>('/api/cash/paper-orders', {
          paperRef: this.ref(),
          paperAt: new Date(this.at()).toISOString(),
          type: this.type(),
          tableId: this.type() === 'MESA' ? this.tableId() || null : null,
          lines: this.lines().map((l) => ({ variantId: l.variantId, qty: l.qty })),
        }),
      );
      this.ref_.close(order);
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.sending.set(false);
    }
  }
}
