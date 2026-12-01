import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, linkedSignal, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/api/api-error';
import type { Settings } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { INPUT_CLASS } from '../../../ui/field';
import { PageHeader } from '../../../ui/page-header';
import { ToastService } from '../../../ui/toast';

type NumKey = {
  [K in keyof Settings]: Settings[K] extends number ? K : never;
}[keyof Settings];
type BoolKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

interface NumField {
  key: NumKey;
  label: string;
  hint: string;
  /** min: minutos · cop: pesos · pct: porcentaje guardado en puntos básicos. */
  unit: 'min' | 'cop' | 'pct';
}
interface Group {
  title: string;
  checks: { key: BoolKey; label: string; hint: string }[];
  numbers: NumField[];
}

/** Lo que se ajusta, agrupado como lo piensa el dueño. */
export const GROUPS: Group[] = [
  {
    title: 'Pantalla de cocina',
    checks: [
      {
        key: 'kdsBellEnabled',
        label: 'Campana al llegar una comanda',
        hint: 'En la cocina hay que tocar «Activar sonido» una vez por equipo.',
      },
    ],
    numbers: [
      {
        key: 'kdsDelayedMin',
        label: '«Se demora» (amarillo) desde',
        hint: 'Minutos de espera.',
        unit: 'min',
      },
      {
        key: 'kdsLateMin',
        label: '«Atrasada» (rojo) desde',
        hint: 'Minutos de espera.',
        unit: 'min',
      },
      {
        key: 'kdsRecallMin',
        label: 'Platos anulados visibles',
        hint: 'Minutos que se ven tachados en cocina.',
        unit: 'min',
      },
    ],
  },
  {
    title: 'Caja',
    checks: [
      {
        key: 'blockCloseWithOpenOrders',
        label: 'No cerrar caja con pedidos abiertos',
        hint: 'Obliga a cobrar o anular todo antes del cierre.',
      },
    ],
    numbers: [
      { key: 'openingFloatMinCop', label: 'Base mínima', hint: 'Al abrir el turno.', unit: 'cop' },
      { key: 'openingFloatMaxCop', label: 'Base máxima', hint: 'Al abrir el turno.', unit: 'cop' },
      {
        key: 'cashWarnDiffCop',
        label: 'Diferencia que solo avisa',
        hint: 'Faltante o sobrante tolerado.',
        unit: 'cop',
      },
      {
        key: 'cashApprovalDiffCop',
        label: 'Diferencia que pide aprobación',
        hint: 'Desde aquí el cierre lo aprueba un administrador.',
        unit: 'cop',
      },
    ],
  },
  {
    title: 'Propina e impoconsumo',
    checks: [
      {
        key: 'tipEnabled',
        label: 'Sugerir propina voluntaria',
        hint: 'La caja la pregunta y el cliente puede decir que no.',
      },
      {
        key: 'incEnabled',
        label: 'Mostrar impoconsumo incluido',
        hint: 'Los precios ya lo traen; la cuenta y los informes lo separan.',
      },
    ],
    numbers: [
      {
        key: 'tipSuggestedBp',
        label: 'Propina sugerida',
        hint: 'Porcentaje (máximo 10 %).',
        unit: 'pct',
      },
      {
        key: 'incRateBp',
        label: 'Tarifa de impoconsumo',
        hint: 'Porcentaje (en Colombia suele ser 8 %).',
        unit: 'pct',
      },
    ],
  },
  {
    title: 'Domicilios',
    checks: [],
    numbers: [
      {
        key: 'deliveryFeeDefaultCop',
        label: 'Valor del domicilio por defecto',
        hint: 'Se puede cambiar en cada pedido.',
        unit: 'cop',
      },
    ],
  },
];

/** Administración → Ajustes: cocina, caja, propina, impoconsumo, domicilios e inventario. */
@Component({
  selector: 'app-settings-page',
  imports: [PageHeader, Button],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        title="Ajustes"
        description="Valores del restaurante. Los que trae vienen por defecto y se pueden cambiar cuando quieras."
      />
      @if (form(); as f) {
        <form class="flex flex-col gap-5" (submit)="save($event)" novalidate>
          @for (g of groups; track g.title) {
            <fieldset
              class="flex flex-col gap-4 rounded-3xl border border-line bg-surface shadow-md p-5"
            >
              <legend class="px-1 text-lg font-bold">{{ g.title }}</legend>
              @for (c of g.checks; track c.key) {
                <label class="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    class="mt-1 size-6 accent-primary"
                    [checked]="f[c.key]"
                    (change)="patch(c.key, $any($event.target).checked)"
                  />
                  <span>
                    <span class="block font-semibold">{{ c.label }}</span>
                    <span class="text-sm text-muted">{{ c.hint }}</span>
                  </span>
                </label>
              }
              <div class="grid gap-4 sm:grid-cols-2">
                @for (n of g.numbers; track n.key) {
                  <div>
                    <label [for]="'aj-' + n.key" class="mb-1 block font-semibold">{{
                      n.label
                    }}</label>
                    <input
                      [id]="'aj-' + n.key"
                      type="number"
                      min="0"
                      [step]="n.unit === 'pct' ? 0.5 : 1"
                      inputmode="decimal"
                      [attr.aria-describedby]="'aj-' + n.key + '-ayuda'"
                      [attr.aria-invalid]="!!fieldErrors()[n.key]"
                      [class]="inputClass"
                      [value]="shown(f, n)"
                      (input)="setNumber(n, $any($event.target).value)"
                    />
                    <p [id]="'aj-' + n.key + '-ayuda'" class="mt-1 text-sm text-muted">
                      {{ n.hint }}
                    </p>
                    @if (fieldErrors()[n.key]; as e) {
                      <p class="mt-1 text-sm font-semibold text-danger">{{ e }}</p>
                    }
                  </div>
                }
              </div>
            </fieldset>
          }
          <fieldset
            class="flex flex-col gap-3 rounded-3xl border border-line bg-surface shadow-md p-5"
          >
            <legend class="px-1 text-lg font-bold">Inventario</legend>
            <p class="text-muted">¿Cuándo se descuentan los insumos de las recetas?</p>
            @for (o of depleteOptions; track o.value) {
              <label class="flex cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name="deplete"
                  class="size-5 accent-primary"
                  [checked]="f.depleteOn === o.value"
                  (change)="patchDeplete(o.value)"
                />
                <span>{{ o.label }}</span>
              </label>
            }
          </fieldset>
          @if (error()) {
            <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
              <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
            </p>
          }
          <div>
            <button appButton type="submit" [loading]="saving()">Guardar ajustes</button>
          </div>
        </form>
      } @else if (settings.error()) {
        <p role="alert">No se pudieron cargar los ajustes. Revisa la conexión.</p>
      } @else {
        <p class="text-muted" role="status">Cargando…</p>
      }
    </div>
  `,
})
export class SettingsPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly groups = GROUPS;
  protected readonly depleteOptions = [
    { value: 'SEND_TO_KITCHEN' as const, label: 'Al enviar el pedido a cocina (recomendado)' },
    { value: 'PAYMENT' as const, label: 'Al cobrar el pedido' },
  ];
  protected readonly settings = httpResource<Settings>(() => '/api/settings');
  protected readonly form = linkedSignal<Settings | null>(() =>
    this.settings.hasValue() ? this.settings.value() : null,
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  protected shown(f: Settings, n: NumField) {
    return n.unit === 'pct' ? f[n.key] / 100 : f[n.key];
  }

  protected setNumber(n: NumField, raw: string) {
    const v = Number(raw.replace(',', '.'));
    if (!Number.isFinite(v)) return;
    this.patch(n.key, n.unit === 'pct' ? Math.round(v * 100) : Math.round(v));
  }

  protected patch<K extends keyof Settings>(key: K, value: Settings[K]) {
    this.form.update((f) => (f ? { ...f, [key]: value } : f));
  }

  protected patchDeplete(v: Settings['depleteOn']) {
    this.patch('depleteOn', v);
  }

  protected async save(event: Event) {
    event.preventDefault();
    const f = this.form();
    if (!f) return;
    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});
    try {
      const saved = await firstValueFrom(this.http.put<Settings>('/api/settings', f));
      this.settings.set(saved);
      this.toast.show('Ajustes guardados');
    } catch (e) {
      const err = toApiError(e);
      this.fieldErrors.set(err.fieldErrors);
      this.error.set(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      this.saving.set(false);
    }
  }
}
