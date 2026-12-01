import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { BusinessSummary } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import { formatCop } from '../../core/format/money';
import { PageHeader } from '../../ui/page-header';
import { todayCo } from '../backoffice/expenses.panel';

const shift = (day: string, days: number) =>
  new Date(new Date(`${day}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);

/** El resumen en CSV (separado por «;» para que Excel en español lo abra en columnas). */
export function summaryCsv(s: BusinessSummary): string {
  const rows: (string | number)[][] = [
    ['Resumen del negocio', `${s.from} a ${s.to}`],
    [],
    ['Concepto', 'Valor (COP)'],
    ['Ventas', s.salesCop],
    ['Pedidos', s.ordersCount],
    ['Ticket promedio', s.avgTicketCop],
    ['Propinas', s.tipsCop],
    ['Descuentos', s.discountsCop],
    ['Comisiones de medios', s.feesCop],
    ['Costo de insumos', s.costOfSalesCop],
    ['Gastos', s.expensesCop],
    ['Nómina', s.payrollCop],
    ['Ganancia estimada', s.profitCop],
    [],
    ['Medio de pago', 'Valor'],
    ...s.byMethod.map((m) => [m.name, m.amountCop]),
    [],
    ['Gasto por categoría', 'Valor'],
    ...s.expensesByCategory.map((e) => [e.category, e.amountCop]),
    [],
    ['Producto', 'Cantidad', 'Valor'],
    ...s.topProducts.map((p) => [p.name, p.qty, p.amountCop]),
    [],
    ['Anulaciones por persona', 'Platos', 'Valor'],
    ...s.voids.map((v) => [v.name, v.lines, v.amountCop]),
  ];
  const cell = (v: string | number) =>
    typeof v === 'number' ? String(v) : `"${v.replace(/"/g, '""')}"`;
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

/** Cada cifra principal con un color de la marca (franja arriba y fondo suave; el texto va encima del suave). */
const TONE = {
  blue: 'border-hue-blue bg-hue-blue-soft',
  orange: 'border-hue-orange bg-hue-orange-soft',
  lavender: 'border-hue-lavender bg-hue-lavender-soft',
  mint: 'border-hue-mint bg-hue-mint-soft',
} as const;

/** Administración → Resumen: cómo va el negocio en un día o un rango, con alertas. */
@Component({
  selector: 'app-admin-home-page',
  imports: [PageHeader, RouterLink],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Hola,"
        [accent]="firstName()"
        description="Cómo va tu restaurante: ventas, costos, gastos y lo que hay que revisar."
      />

      <div class="flex flex-wrap items-end gap-3">
        <div class="flex flex-wrap gap-2" role="group" aria-label="Periodo rápido">
          @for (p of presets; track p.label) {
            <button
              type="button"
              class="min-h-11 rounded-full border-2 px-4 font-semibold"
              [class.border-primary]="isPreset(p.days)"
              [class.border-line]="!isPreset(p.days)"
              [attr.aria-pressed]="isPreset(p.days)"
              (click)="pick(p.days)"
            >
              {{ p.label }}
            </button>
          }
        </div>
        <label class="flex flex-col gap-1 text-sm font-semibold" for="res-desde">
          Desde
          <input
            id="res-desde"
            type="date"
            class="min-h-11 rounded-full border-2 border-line bg-surface px-4"
            [value]="from()"
            (change)="from.set($any($event.target).value)"
          />
        </label>
        <label class="flex flex-col gap-1 text-sm font-semibold" for="res-hasta">
          Hasta
          <input
            id="res-hasta"
            type="date"
            class="min-h-11 rounded-full border-2 border-line bg-surface px-4"
            [value]="to()"
            (change)="to.set($any($event.target).value)"
          />
        </label>
        @if (data.hasValue()) {
          <button
            type="button"
            class="min-h-11 rounded-xl border-2 border-line px-3 font-semibold"
            (click)="download()"
          >
            Descargar CSV
          </button>
        }
      </div>

      @if (data.isLoading() && !data.hasValue()) {
        <p class="text-muted" role="status">Cargando resumen…</p>
      } @else if (data.error()) {
        <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
          No se pudo cargar el resumen.
        </p>
      }

      @if (data.value(); as s) {
        @if (s.alerts.length) {
          <section
            class="rounded-2xl border-2 border-warning bg-warning-soft px-4 py-3"
            aria-labelledby="res-alertas"
          >
            <h2 id="res-alertas" class="font-bold">
              <span aria-hidden="true">⚠ </span>Para revisar
            </h2>
            <ul class="list-disc pl-5">
              @for (a of s.alerts; track a) {
                <li>{{ a }}</li>
              }
            </ul>
          </section>
        }

        <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Cifras principales">
          @for (k of kpis(); track k.label) {
            <li class="rounded-2xl border-t-4 p-4 shadow-sm" [class]="k.tone">
              <p class="text-sm text-muted">{{ k.label }}</p>
              <p class="text-2xl font-bold tabular-nums" [class.text-danger]="k.negative">
                {{ k.value }}
              </p>
            </li>
          }
        </ul>

        <div class="grid gap-4 lg:grid-cols-2">
          <section
            class="rounded-3xl border border-line bg-surface shadow-md p-4"
            aria-labelledby="res-cuentas"
          >
            <h2 id="res-cuentas" class="mb-2 text-lg font-bold">De dónde sale la ganancia</h2>
            <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
              <dt>Ventas</dt>
              <dd class="text-right">{{ money(s.salesCop) }}</dd>
              <dt>− Costo de insumos</dt>
              <dd class="text-right">{{ money(s.costOfSalesCop) }}</dd>
              <dt>− Gastos</dt>
              <dd class="text-right">{{ money(s.expensesCop) }}</dd>
              <dt>− Nómina</dt>
              <dd class="text-right">{{ money(s.payrollCop) }}</dd>
              <dt>− Comisiones (datáfono…)</dt>
              <dd class="text-right">{{ money(s.feesCop) }}</dd>
              <dt class="border-t border-line pt-1 font-bold">Ganancia estimada</dt>
              <dd
                class="border-t border-line pt-1 text-right font-bold"
                [class.text-danger]="s.profitCop < 0"
              >
                {{ money(s.profitCop) }}
              </dd>
            </dl>
            <p class="mt-2 text-sm text-muted">
              Propinas {{ money(s.tipsCop) }} (no son del negocio) · descuentos
              {{ money(s.discountsCop) }}.
            </p>
          </section>

          <section
            class="rounded-3xl border border-line bg-surface shadow-md p-4"
            aria-labelledby="res-medios"
          >
            <h2 id="res-medios" class="mb-2 text-lg font-bold">Por medio de pago</h2>
            <ul class="flex flex-col gap-1 tabular-nums">
              @for (m of s.byMethod; track m.name) {
                <li class="flex justify-between">
                  <span>{{ m.name }}</span><span>{{ money(m.amountCop) }}</span>
                </li>
              } @empty {
                <li class="text-muted">Sin cobros en el periodo.</li>
              }
            </ul>
            @if (s.expensesByCategory.length) {
              <h3 class="mt-4 mb-1 font-bold">Gastos por categoría</h3>
              <ul class="flex flex-col gap-1 tabular-nums">
                @for (e of s.expensesByCategory; track e.category) {
                  <li class="flex justify-between">
                    <span>{{ e.category }}</span><span>{{ money(e.amountCop) }}</span>
                  </li>
                }
              </ul>
            }
          </section>

          <section
            class="rounded-3xl border border-line bg-surface shadow-md p-4"
            aria-labelledby="res-top"
          >
            <h2 id="res-top" class="mb-2 text-lg font-bold">Lo más vendido</h2>
            <ol class="flex flex-col gap-1 tabular-nums">
              @for (p of s.topProducts; track p.name; let i = $index) {
                <li class="flex justify-between gap-2">
                  <span>{{ i + 1 }}. {{ p.name }} ×{{ p.qty }}</span
                  ><span>{{ money(p.amountCop) }}</span>
                </li>
              } @empty {
                <li class="text-muted">Sin ventas en el periodo.</li>
              }
            </ol>
          </section>

          <section
            class="rounded-3xl border border-line bg-surface shadow-md p-4"
            aria-labelledby="res-horas"
          >
            <h2 id="res-horas" class="mb-2 text-lg font-bold">Ventas por hora</h2>
            <ul class="flex flex-col gap-1">
              @for (h of s.byHour; track h.hour) {
                <li
                  class="grid grid-cols-[3.5rem_1fr_6rem] items-center gap-2 text-sm tabular-nums"
                >
                  <span>{{ h.hour }}:00</span>
                  <span
                    class="h-3 rounded-full bg-hue-orange"
                    [style.width.%]="barOf(h.amountCop)"
                    aria-hidden="true"
                  ></span>
                  <span class="text-right">{{ money(h.amountCop) }}</span>
                </li>
              } @empty {
                <li class="text-muted">Sin ventas en el periodo.</li>
              }
            </ul>
          </section>

          <section
            class="rounded-3xl border border-line bg-surface shadow-md p-4 lg:col-span-2"
            aria-labelledby="res-anulaciones"
          >
            <h2 id="res-anulaciones" class="mb-2 text-lg font-bold">Anulaciones por persona</h2>
            <ul class="flex flex-col gap-1 tabular-nums">
              @for (v of s.voids; track v.name) {
                <li class="flex justify-between">
                  <span>{{ v.name }} · {{ v.lines }} plato{{ v.lines === 1 ? '' : 's' }}</span
                  ><span>{{ money(v.amountCop) }}</span>
                </li>
              } @empty {
                <li class="text-muted">Nadie anuló platos en el periodo.</li>
              }
            </ul>
          </section>
        </div>
      }

      <nav aria-label="Accesos rápidos" class="flex flex-wrap gap-2">
        @for (l of links; track l.path) {
          <a
            [routerLink]="l.path"
            class="rounded-xl border border-line bg-surface px-4 py-3 font-semibold hover:border-primary"
            >{{ l.label }}</a
          >
        }
      </nav>
    </div>
  `,
})
export class AdminHomePage {
  private readonly auth = inject(AuthStore);
  protected readonly firstName = () => this.auth.user()?.fullName.split(' ')[0] ?? '';
  protected readonly money = formatCop;

  protected readonly presets = [
    { label: 'Hoy', days: 0 },
    { label: 'Últimos 7 días', days: 6 },
    { label: 'Últimos 30 días', days: 29 },
  ];
  protected readonly links = [
    { label: 'Inventario', path: '/admin/inventario' },
    { label: 'Gastos y nómina', path: '/admin/gastos-y-nomina' },
    { label: 'Puntos Continental', path: '/admin/puntos' },
    { label: 'Turnos de caja', path: '/admin/caja' },
    { label: 'Carta', path: '/admin/carta' },
    { label: 'Usuarios', path: '/admin/usuarios' },
  ];

  private readonly today = todayCo();
  protected readonly from = signal(this.today);
  protected readonly to = signal(this.today);
  protected readonly data = httpResource<BusinessSummary>(
    () => `/api/reports/summary?from=${this.from()}&to=${this.to()}`,
  );

  protected isPreset(days: number) {
    return this.to() === this.today && this.from() === shift(this.today, -days);
  }
  protected pick(days: number) {
    this.to.set(this.today);
    this.from.set(shift(this.today, -days));
  }

  protected readonly kpis = computed(() => {
    const s = this.data.value();
    if (!s) return [];
    return [
      { label: 'Ventas', value: formatCop(s.salesCop), negative: false, tone: TONE.blue },
      { label: 'Pedidos', value: String(s.ordersCount), negative: false, tone: TONE.orange },
      {
        label: 'Ticket promedio',
        value: formatCop(s.avgTicketCop),
        negative: false,
        tone: TONE.lavender,
      },
      {
        label: 'Ganancia estimada',
        value: formatCop(s.profitCop),
        negative: s.profitCop < 0,
        tone: TONE.mint,
      },
    ];
  });

  private readonly maxHour = computed(() =>
    Math.max(1, ...(this.data.value()?.byHour ?? []).map((h) => h.amountCop)),
  );
  protected barOf(amount: number) {
    return Math.max(2, Math.round((amount / this.maxHour()) * 100));
  }

  protected download() {
    const s = this.data.value();
    if (!s) return;
    const url = URL.createObjectURL(new Blob([summaryCsv(s)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `resumen-${s.from}${s.to !== s.from ? '-a-' + s.to : ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
