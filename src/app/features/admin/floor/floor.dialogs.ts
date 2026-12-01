import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, max, maxLength, min, required, submit } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../../core/api/api-error';
import type { FloorTable, FloorZone } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { Field, INPUT_CLASS } from '../../../ui/field';

/** Primer error visible de un campo (tocado), o el que mandó la API para ese campo. */
function fieldError(
  state: { touched(): boolean; errors(): readonly { message?: string }[] },
  apiError: ApiError | null,
  apiName: string,
): string | null {
  if (state.touched() && state.errors()[0]) return state.errors()[0]!.message ?? null;
  return apiError?.fieldErrors[apiName] ?? null;
}

// ---- Zona ---------------------------------------------------------------------------------------

export interface ZoneDialogData {
  zone?: FloorZone;
}

@Component({
  selector: 'app-zone-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        [title]="data.zone ? 'Renombrar zona' : 'Nueva zona'"
        subtitle="Ej.: Salón, Terraza, Segundo piso."
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <app-field inputId="zona-nombre" label="Nombre" [error]="err()">
          <input
            id="zona-nombre"
            [formField]="f.name"
            [class]="inputClass"
            aria-describedby="zona-nombre-ayuda"
            [attr.aria-invalid]="!!err()"
          />
        </app-field>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">
            {{ data.zone ? 'Guardar' : 'Crear zona' }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class ZoneDialog {
  protected readonly data = inject<ZoneDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly model = signal({ name: this.data.zone?.name ?? '' });
  protected readonly f = form(this.model, (p) => {
    required(p.name, { message: 'Escribe el nombre de la zona' });
    maxLength(p.name, 40, { message: 'El nombre admite hasta 40 letras' });
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);
  protected err = () => fieldError(this.f.name(), this.apiError(), 'name');

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      const name = this.model().name.trim();
      this.sending.set(true);
      this.apiError.set(null);
      try {
        const z = this.data.zone;
        if (z) {
          if (name !== z.name)
            await firstValueFrom(this.http.patch(`/api/floor/zones/${z.id}`, { name }));
          this.ref.close(name !== z.name ? `Zona ${name} guardada.` : '');
        } else {
          await firstValueFrom(this.http.post('/api/floor/zones', { name }));
          this.ref.close(`Zona ${name} creada. Agrégale sus mesas.`);
        }
      } catch (e) {
        this.apiError.set(toApiError(e));
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }
}

// ---- Varias mesas --------------------------------------------------------------------------------

export interface TablesDialogData {
  zone: FloorZone;
  /** Siguiente número libre (después de la mesa con el número más alto de todo el salón). */
  nextNumber: number;
}

@Component({
  selector: 'app-tables-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame [title]="'Agregar mesas a ' + data.zone.name" [subtitle]="preview()">
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="grid grid-cols-2 gap-3">
          <app-field inputId="mesas-cantidad" label="Cuántas" [error]="err('count')">
            <input
              id="mesas-cantidad"
              type="number"
              [formField]="f.count"
              [class]="inputClass"
              aria-describedby="mesas-cantidad-ayuda"
              [attr.aria-invalid]="!!err('count')"
            />
          </app-field>
          <app-field inputId="mesas-desde" label="Desde el número" [error]="err('from')">
            <input
              id="mesas-desde"
              type="number"
              [formField]="f.from"
              [class]="inputClass"
              aria-describedby="mesas-desde-ayuda"
              [attr.aria-invalid]="!!err('from')"
            />
          </app-field>
          <app-field
            inputId="mesas-prefijo"
            label="Nombre"
            hint="Ej.: Mesa, Barra, T"
            [error]="err('prefix')"
          >
            <input
              id="mesas-prefijo"
              [formField]="f.prefix"
              [class]="inputClass"
              aria-describedby="mesas-prefijo-ayuda"
              [attr.aria-invalid]="!!err('prefix')"
            />
          </app-field>
          <app-field inputId="mesas-puestos" label="Puestos de cada una" [error]="err('seats')">
            <input
              id="mesas-puestos"
              type="number"
              [formField]="f.seats"
              [class]="inputClass"
              aria-describedby="mesas-puestos-ayuda"
              [attr.aria-invalid]="!!err('seats')"
            />
          </app-field>
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">Agregar mesas</button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class TablesDialog {
  protected readonly data = inject<TablesDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly model = signal({
    count: 4,
    from: this.data.nextNumber,
    prefix: 'Mesa',
    seats: 4,
  });
  protected readonly f = form(this.model, (p) => {
    required(p.count, { message: 'Escribe cuántas mesas' });
    min(p.count, 1, { message: 'Agrega al menos 1 mesa' });
    max(p.count, 50, { message: 'Hasta 50 mesas de una vez' });
    required(p.from, { message: 'Escribe desde qué número' });
    min(p.from, 1, { message: 'Desde 1 en adelante' });
    max(p.from, 9999, { message: 'Hasta 9999' });
    maxLength(p.prefix, 14, { message: 'Hasta 14 letras' });
    required(p.seats, { message: 'Escribe los puestos' });
    min(p.seats, 1, { message: 'Al menos 1 puesto' });
    max(p.seats, 50, { message: 'Hasta 50 puestos' });
  });
  protected readonly preview = computed(() => {
    const { count, from, prefix } = this.model();
    if (!(count >= 1) || !(from >= 1)) return 'Se crean con nombres seguidos.';
    const name = (n: number) => `${prefix.trim() ? prefix.trim() + ' ' : ''}${n}`;
    return count === 1
      ? `Se crea ${name(from)}.`
      : `Se crean de ${name(from)} a ${name(from + count - 1)}.`;
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);
  protected err = (k: 'count' | 'from' | 'prefix' | 'seats') =>
    fieldError(this.f[k](), this.apiError(), k);

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      const m = this.model();
      this.sending.set(true);
      this.apiError.set(null);
      try {
        await firstValueFrom(
          this.http.post('/api/floor/tables/bulk', {
            zoneId: this.data.zone.id,
            prefix: m.prefix.trim(),
            from: m.from,
            count: m.count,
            seats: m.seats,
          }),
        );
        this.ref.close(
          `${m.count === 1 ? 'Mesa agregada' : m.count + ' mesas agregadas'} a ${this.data.zone.name}.`,
        );
      } catch (e) {
        this.apiError.set(toApiError(e));
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }
}

// ---- Una mesa ------------------------------------------------------------------------------------

export interface TableDialogData {
  table: FloorTable;
  zones: FloorZone[];
}

@Component({
  selector: 'app-table-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame [title]="'Editar ' + data.table.label">
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="mesa-nombre" label="Nombre" [error]="err('label')">
            <input
              id="mesa-nombre"
              [formField]="f.label"
              [class]="inputClass"
              aria-describedby="mesa-nombre-ayuda"
              [attr.aria-invalid]="!!err('label')"
            />
          </app-field>
          <app-field inputId="mesa-puestos" label="Puestos" [error]="err('seats')">
            <input
              id="mesa-puestos"
              type="number"
              [formField]="f.seats"
              [class]="inputClass"
              aria-describedby="mesa-puestos-ayuda"
              [attr.aria-invalid]="!!err('seats')"
            />
          </app-field>
          <app-field inputId="mesa-zona" label="Zona">
            <select
              id="mesa-zona"
              [formField]="f.zoneId"
              [class]="inputClass"
              aria-describedby="mesa-zona-ayuda"
            >
              @for (z of zoneOptions; track z.id) {
                <option [value]="z.id">{{ z.name }}</option>
              }
            </select>
          </app-field>
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">Guardar cambios</button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class TableDialog {
  protected readonly data = inject<TableDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly zoneOptions = this.data.zones.filter(
    (z) => z.isActive || z.id === this.data.table.zoneId,
  );
  protected readonly model = signal({
    label: this.data.table.label,
    seats: this.data.table.seats,
    zoneId: this.data.table.zoneId,
  });
  protected readonly f = form(this.model, (p) => {
    required(p.label, { message: 'Escribe el nombre de la mesa' });
    maxLength(p.label, 20, { message: 'El nombre admite hasta 20 letras' });
    required(p.seats, { message: 'Escribe los puestos' });
    min(p.seats, 1, { message: 'Al menos 1 puesto' });
    max(p.seats, 50, { message: 'Hasta 50 puestos' });
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);
  protected err = (k: 'label' | 'seats') => fieldError(this.f[k](), this.apiError(), k);

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      const m = this.model();
      const t = this.data.table;
      const label = m.label.trim();
      const changes = {
        ...(label !== t.label ? { label } : {}),
        ...(m.seats !== t.seats ? { seats: m.seats } : {}),
        ...(m.zoneId !== t.zoneId ? { zoneId: m.zoneId } : {}),
      };
      if (Object.keys(changes).length === 0) {
        this.ref.close('');
        return undefined;
      }
      this.sending.set(true);
      this.apiError.set(null);
      try {
        await firstValueFrom(this.http.patch(`/api/floor/tables/${t.id}`, changes));
        this.ref.close(`${label} guardada.`);
      } catch (e) {
        this.apiError.set(toApiError(e));
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }
}
