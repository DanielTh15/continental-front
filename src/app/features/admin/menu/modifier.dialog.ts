import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, maxLength, required, submit, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../../core/api/api-error';
import type { MenuGroup, MenuModifier } from '../../../core/api/types';
import { formatCop, parseCop } from '../../../core/format/money';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { Field, INPUT_CLASS } from '../../../ui/field';

export interface ModifierDialogData {
  group: MenuGroup;
  modifier?: MenuModifier;
}

const MAX_PRICE = 1_000_000;

/** Una opción de un grupo de adicionales ("Queso", "Sin cebolla") con lo que suma al precio. */
@Component({
  selector: 'app-modifier-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        [title]="data.modifier ? 'Editar ' + data.modifier.name : 'Nueva opción'"
        [subtitle]="'Grupo ' + data.group.name"
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="adicional-nombre" label="Nombre" [error]="err('name')">
            <input
              id="adicional-nombre"
              [formField]="f.name"
              [class]="inputClass"
              aria-describedby="adicional-nombre-ayuda"
              [attr.aria-invalid]="!!err('name')"
            />
          </app-field>
          <app-field
            inputId="adicional-precio"
            label="Suma al precio"
            hint="0 si no cuesta nada (ej.: Sin cebolla)."
            [error]="err('price')"
          >
            <input
              id="adicional-precio"
              [formField]="f.price"
              inputmode="numeric"
              [class]="inputClass + ' tabular-nums'"
              aria-describedby="adicional-precio-ayuda"
              [attr.aria-invalid]="!!err('price')"
            />
          </app-field>
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">
            {{ data.modifier ? 'Guardar cambios' : 'Agregar opción' }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class ModifierDialog {
  protected readonly data = inject<ModifierDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;

  protected readonly model = signal({
    name: this.data.modifier?.name ?? '',
    price: this.data.modifier ? formatCop(this.data.modifier.priceDeltaCop).replace('$ ', '') : '0',
  });
  protected readonly f = form(this.model, (p) => {
    required(p.name, { message: 'Escribe el nombre de la opción' });
    maxLength(p.name, 60, { message: 'El nombre admite hasta 60 letras' });
    validate(p.price, ({ value }) => {
      const n = parseCop(value());
      if (n === null) return { kind: 'precio', message: 'Solo pesos, sin centavos (ej.: 2.000)' };
      if (n > MAX_PRICE)
        return { kind: 'precio', message: `No puede pasar de ${formatCop(MAX_PRICE)}` };
      return null;
    });
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);

  protected err(name: 'name' | 'price'): string | null {
    const s = this.f[name]();
    if (s.touched() && s.errors()[0]) return s.errors()[0]!.message ?? null;
    return this.apiError()?.fieldErrors[name === 'price' ? 'priceDeltaCop' : name] ?? null;
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      const name = this.model().name.trim();
      const priceDeltaCop = parseCop(this.model().price)!;
      this.sending.set(true);
      this.apiError.set(null);
      try {
        const m = this.data.modifier;
        if (m) {
          const changes = {
            ...(name !== m.name ? { name } : {}),
            ...(priceDeltaCop !== m.priceDeltaCop ? { priceDeltaCop } : {}),
          };
          if (Object.keys(changes).length > 0)
            await firstValueFrom(this.http.patch(`/api/menu/modifiers/${m.id}`, changes));
          this.ref.close(Object.keys(changes).length > 0 ? `${name} guardado.` : '');
        } else {
          await firstValueFrom(
            this.http.post(`/api/menu/modifier-groups/${this.data.group.id}/modifiers`, {
              name,
              priceDeltaCop,
            }),
          );
          this.ref.close(`${name} agregado a ${this.data.group.name}.`);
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
