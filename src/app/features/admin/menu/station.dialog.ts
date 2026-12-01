import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, maxLength, required, submit } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../../core/api/api-error';
import type { MenuStation } from '../../../core/api/types';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { Field, INPUT_CLASS } from '../../../ui/field';

export interface StationDialogData {
  station?: MenuStation;
}

/** Estación de cocina: cada una tiene su pantalla de comandas (Plancha, Fritos, Bebidas…). */
@Component({
  selector: 'app-station-dialog',
  imports: [DialogFrame, Field, FormField, Button],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        [title]="data.station ? 'Renombrar estación' : 'Nueva estación de cocina'"
        subtitle="Cada estación ve solo las comandas de sus categorías."
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <app-field inputId="estacion-nombre" label="Nombre" [error]="err()">
          <input
            id="estacion-nombre"
            [formField]="f.name"
            [class]="inputClass"
            aria-describedby="estacion-nombre-ayuda"
            [attr.aria-invalid]="!!err()"
          />
        </app-field>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="ref.close()">
            Cancelar
          </button>
          <button appButton type="submit" [loading]="sending()">
            {{ data.station ? 'Guardar' : 'Crear estación' }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class StationDialog {
  protected readonly data = inject<StationDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;

  protected readonly model = signal({ name: this.data.station?.name ?? '' });
  protected readonly f = form(this.model, (p) => {
    required(p.name, { message: 'Escribe el nombre de la estación' });
    maxLength(p.name, 40, { message: 'El nombre admite hasta 40 letras' });
  });
  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);

  protected err(): string | null {
    const s = this.f.name();
    if (s.touched() && s.errors()[0]) return s.errors()[0]!.message ?? null;
    return this.apiError()?.fieldErrors['name'] ?? null;
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      const name = this.model().name.trim();
      this.sending.set(true);
      this.apiError.set(null);
      try {
        const s = this.data.station;
        if (s) {
          if (name !== s.name)
            await firstValueFrom(this.http.patch(`/api/menu/stations/${s.id}`, { name }));
          this.ref.close(name !== s.name ? `Estación ${name} guardada.` : '');
        } else {
          await firstValueFrom(this.http.post('/api/menu/stations', { name }));
          this.ref.close(`Estación ${name} creada.`);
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
