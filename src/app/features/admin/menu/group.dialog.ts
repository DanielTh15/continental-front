import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  form,
  FormField,
  max,
  maxLength,
  min,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../../core/api/api-error';
import type { MenuGroup } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { Field, INPUT_CLASS } from '../../../ui/field';

export interface GroupDialogData {
  group?: MenuGroup;
}

/** Grupo de adicionales: cuántos puede (o debe) elegir el cliente. */
@Component({
  selector: 'app-group-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        [title]="data.group ? 'Editar grupo' : 'Nuevo grupo de adicionales'"
        subtitle="Ej.: Adicionales (de 0 a 10), Término de la carne (exactamente 1)."
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="grupo-nombre" label="Nombre" [error]="err('name')">
            <input
              id="grupo-nombre"
              [formField]="f.name"
              [class]="inputClass"
              aria-describedby="grupo-nombre-ayuda"
              [attr.aria-invalid]="!!err('name')"
            />
          </app-field>
          <div class="grid grid-cols-2 gap-3">
            <app-field
              inputId="grupo-minimo"
              label="Mínimo"
              hint="0 = opcional"
              [error]="err('minSelect')"
            >
              <input
                id="grupo-minimo"
                type="number"
                [formField]="f.minSelect"
                [class]="inputClass"
                aria-describedby="grupo-minimo-ayuda"
                [attr.aria-invalid]="!!err('minSelect')"
              />
            </app-field>
            <app-field inputId="grupo-maximo" label="Máximo" [error]="err('maxSelect')">
              <input
                id="grupo-maximo"
                type="number"
                [formField]="f.maxSelect"
                [class]="inputClass"
                aria-describedby="grupo-maximo-ayuda"
                [attr.aria-invalid]="!!err('maxSelect')"
              />
            </app-field>
          </div>
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">
            {{ data.group ? 'Guardar cambios' : 'Crear grupo' }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class GroupDialog {
  protected readonly data = inject<GroupDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;

  protected readonly model = signal({
    name: this.data.group?.name ?? '',
    minSelect: this.data.group?.minSelect ?? 0,
    maxSelect: this.data.group?.maxSelect ?? 10,
  });
  protected readonly f = form(this.model, (p) => {
    required(p.name, { message: 'Escribe el nombre del grupo' });
    maxLength(p.name, 60, { message: 'El nombre admite hasta 60 letras' });
    required(p.minSelect, { message: 'Escribe el mínimo' });
    min(p.minSelect, 0, { message: 'El mínimo no puede ser negativo' });
    max(p.minSelect, 20, { message: 'El mínimo no puede pasar de 20' });
    required(p.maxSelect, { message: 'Escribe el máximo' });
    min(p.maxSelect, 1, { message: 'El máximo debe ser al menos 1' });
    max(p.maxSelect, 20, { message: 'El máximo no puede pasar de 20' });
    validate(p.maxSelect, ({ value, valueOf }) =>
      value() < valueOf(p.minSelect)
        ? { kind: 'rango', message: 'El máximo no puede ser menor que el mínimo' }
        : null,
    );
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);

  protected err(name: 'name' | 'minSelect' | 'maxSelect'): string | null {
    const s = this.f[name]();
    if (s.touched() && s.errors()[0]) return s.errors()[0]!.message ?? null;
    return this.apiError()?.fieldErrors[name] ?? null;
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      const m = this.model();
      const body = { name: m.name.trim(), minSelect: m.minSelect, maxSelect: m.maxSelect };
      this.sending.set(true);
      this.apiError.set(null);
      try {
        const g = this.data.group;
        if (g) {
          const changes = Object.fromEntries(
            Object.entries(body).filter(([k, v]) => g[k as keyof typeof body] !== v),
          );
          if (Object.keys(changes).length > 0)
            await firstValueFrom(this.http.patch(`/api/menu/modifier-groups/${g.id}`, changes));
          this.ref.close(Object.keys(changes).length > 0 ? `Grupo ${body.name} guardado.` : '');
        } else {
          await firstValueFrom(this.http.post('/api/menu/modifier-groups', body));
          this.ref.close(`Grupo ${body.name} creado. Agrégale sus opciones.`);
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
