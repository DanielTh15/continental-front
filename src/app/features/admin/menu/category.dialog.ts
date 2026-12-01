import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, maxLength, required, submit } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../../core/api/api-error';
import type { MenuCategory, MenuStation } from '../../../core/api/types';
import { CATEGORY_COLORS, DEFAULT_CATEGORY_COLOR } from '../../../core/theme/category-colors';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { Field, INPUT_CLASS } from '../../../ui/field';

export interface CategoryDialogData {
  category?: MenuCategory;
  stations: MenuStation[];
}

/** Crear o editar una categoría: nombre, color y a qué estación de cocina van sus comandas. */
@Component({
  selector: 'app-category-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        [title]="data.category ? 'Editar categoría' : 'Nueva categoría'"
        subtitle="Agrupa los productos en la carta y decide a qué estación llegan."
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="categoria-nombre" label="Nombre" [error]="nameError()">
            <input
              id="categoria-nombre"
              [formField]="f.name"
              [class]="inputClass"
              aria-describedby="categoria-nombre-ayuda"
              [attr.aria-invalid]="!!nameError()"
            />
          </app-field>

          <fieldset>
            <legend class="mb-2 text-sm font-semibold">Color</legend>
            <div class="flex flex-wrap gap-2">
              @for (c of colors; track c.value) {
                <label
                  class="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
                  [class.border-primary]="model().color === c.value"
                  [class.border-line]="model().color !== c.value"
                >
                  <input
                    type="radio"
                    name="color"
                    class="sr-only"
                    [value]="c.value"
                    [checked]="model().color === c.value"
                    (change)="setColor(c.value)"
                  />
                  <span
                    aria-hidden="true"
                    class="size-5 rounded-full border border-line"
                    [style.background-color]="c.value"
                  ></span>
                  <span class="text-sm">{{ c.label }}</span>
                </label>
              }
            </div>
          </fieldset>

          <app-field
            inputId="categoria-estacion"
            label="Estación de cocina"
            hint="Las comandas de esta categoría llegan a esa pantalla."
          >
            <select
              id="categoria-estacion"
              [formField]="f.stationId"
              [class]="inputClass"
              aria-describedby="categoria-estacion-ayuda"
            >
              <option value="">Sin estación</option>
              @for (s of activeStations; track s.id) {
                <option [value]="s.id">{{ s.name }}</option>
              }
            </select>
          </app-field>
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">
            {{ data.category ? 'Guardar cambios' : 'Crear categoría' }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class CategoryDialog {
  protected readonly data = inject<CategoryDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  protected readonly colors = CATEGORY_COLORS;
  /** Solo estaciones activas; si la categoría usa una inactiva, también se muestra para no perderla. */
  protected readonly activeStations = this.data.stations.filter(
    (s) => s.isActive || s.id === this.data.category?.stationId,
  );

  protected readonly model = signal({
    name: this.data.category?.name ?? '',
    color: this.data.category?.color ?? DEFAULT_CATEGORY_COLOR,
    stationId:
      this.data.category?.stationId ?? this.data.stations.find((s) => s.isActive)?.id ?? '',
  });
  protected readonly f = form(this.model, (p) => {
    required(p.name, { message: 'Escribe el nombre de la categoría' });
    maxLength(p.name, 60, { message: 'El nombre admite hasta 60 letras' });
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);

  protected nameError(): string | null {
    const s = this.f.name();
    if (s.touched() && s.errors()[0]) return s.errors()[0]!.message ?? null;
    return this.apiError()?.fieldErrors['name'] ?? null;
  }

  protected setColor(color: string) {
    this.model.update((m) => ({ ...m, color }));
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      const m = this.model();
      const body = { name: m.name.trim(), color: m.color, stationId: m.stationId || null };
      this.sending.set(true);
      this.apiError.set(null);
      try {
        const c = this.data.category;
        if (c) {
          const changes = Object.fromEntries(
            Object.entries(body).filter(([k, v]) => c[k as keyof typeof body] !== v),
          );
          if (Object.keys(changes).length > 0)
            await firstValueFrom(this.http.patch(`/api/menu/categories/${c.id}`, changes));
          this.ref.close(Object.keys(changes).length > 0 ? `Categoría ${body.name} guardada.` : '');
        } else {
          await firstValueFrom(this.http.post('/api/menu/categories', body));
          this.ref.close(`Categoría ${body.name} creada.`);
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
