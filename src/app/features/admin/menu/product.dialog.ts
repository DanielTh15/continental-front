import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import {
  applyEach,
  form,
  FormField,
  maxLength,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { type ApiError, toApiError } from '../../../core/api/api-error';
import type { MenuCategory, MenuGroup, MenuProduct } from '../../../core/api/types';
import { formatCop, parseCop } from '../../../core/format/money';
import { Button } from '../../../ui/button';
import { DialogFrame } from '../../../ui/dialog-frame';
import { Field, INPUT_CLASS } from '../../../ui/field';
import { type PhotoChange, ProductPhoto } from './product-photo';

export interface ProductDialogData {
  product?: MenuProduct;
  categoryId: string;
  categories: MenuCategory[];
  groups: MenuGroup[];
}

interface VariantRow {
  key: string;
  id: string | null;
  name: string;
  price: string;
  isActive: boolean;
}

const MAX_PRICE = 10_000_000;
let rowKey = 0;
const newRow = (name = ''): VariantRow => ({
  key: `n${++rowKey}`,
  id: null,
  name,
  price: '',
  isActive: true,
});
/** "12500" → "12.500" (lo que se ve en el campo). */
const priceText = (n: number) => formatCop(n).replace('$ ', '');

/**
 * Crear o editar un producto con sus precios (variantes) y sus grupos de adicionales.
 * Un precio guardado no se borra: se desactiva. Un producto activo necesita al menos un precio activo.
 */
@Component({
  selector: 'app-product-dialog',
  imports: [DialogFrame, Field, FormField, Button, ProductPhoto],
  template: `
    <form (submit)="onSubmit($event)" novalidate>
      <app-dialog-frame
        [title]="data.product ? 'Editar ' + data.product.name : 'Nuevo producto'"
        subtitle="El precio de cada variante es el que cobra la caja; el celular nunca lo envía."
      >
        @if (apiError(); as e) {
          <p class="mb-4 rounded-xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
            <span aria-hidden="true" class="font-bold">! </span>{{ e.message }}
          </p>
        }
        <div class="flex flex-col gap-4">
          <app-field inputId="producto-nombre" label="Nombre" [error]="err(f.name, 'name')">
            <input
              id="producto-nombre"
              [formField]="f.name"
              [class]="inputClass"
              aria-describedby="producto-nombre-ayuda"
              [attr.aria-invalid]="!!err(f.name, 'name')"
            />
          </app-field>

          <app-field inputId="producto-categoria" label="Categoría">
            <select
              id="producto-categoria"
              [formField]="f.categoryId"
              [class]="inputClass"
              aria-describedby="producto-categoria-ayuda"
            >
              @for (c of data.categories; track c.id) {
                <option [value]="c.id">{{ c.name }}{{ c.isActive ? '' : ' (desactivada)' }}</option>
              }
            </select>
          </app-field>

          <app-field
            inputId="producto-descripcion"
            label="Descripción (opcional)"
            hint="Se ve en la carta. Ej.: salchicha, queso y papa ripio."
            [error]="err(f.description, 'description')"
          >
            <input
              id="producto-descripcion"
              [formField]="f.description"
              [class]="inputClass"
              aria-describedby="producto-descripcion-ayuda"
              [attr.aria-invalid]="!!err(f.description, 'description')"
            />
          </app-field>

          <app-product-photo [current]="data.product?.photo ?? null" [(change)]="photo" />

          <section aria-labelledby="producto-precios" class="flex flex-col gap-3">
            <h3 id="producto-precios" class="text-sm font-semibold">Precios</h3>
            <p class="-mt-2 text-sm text-muted">
              Uno solo ("Único") o varios, como "En agua" y "En leche". En pesos, sin centavos.
            </p>
            @for (v of model().variants; track v.key; let i = $index) {
              @let vf = f.variants[i]!;
              <fieldset
                class="grid grid-cols-1 gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_10rem_auto] sm:items-start"
                [class.opacity-70]="!v.isActive"
              >
                <legend class="sr-only">Precio {{ i + 1 }}</legend>
                <app-field
                  [inputId]="'variante-nombre-' + v.key"
                  label="Nombre"
                  [error]="err(vf.name)"
                >
                  <input
                    [id]="'variante-nombre-' + v.key"
                    [formField]="vf.name"
                    [class]="inputClass"
                    [attr.aria-describedby]="'variante-nombre-' + v.key + '-ayuda'"
                    [attr.aria-invalid]="!!err(vf.name)"
                  />
                </app-field>
                <app-field
                  [inputId]="'variante-precio-' + v.key"
                  label="Precio"
                  [error]="err(vf.price)"
                >
                  <input
                    [id]="'variante-precio-' + v.key"
                    [formField]="vf.price"
                    [class]="inputClass + ' tabular-nums'"
                    inputmode="numeric"
                    placeholder="12.500"
                    [attr.aria-describedby]="'variante-precio-' + v.key + '-ayuda'"
                    [attr.aria-invalid]="!!err(vf.price)"
                    (blur)="tidyPrice(i)"
                  />
                </app-field>
                <div class="flex min-h-12 items-center sm:mt-7">
                  @if (v.id) {
                    <label class="flex min-h-11 cursor-pointer items-center gap-2 px-1">
                      <input
                        type="checkbox"
                        class="size-5 accent-primary"
                        [checked]="v.isActive"
                        (change)="setActive(i, $any($event.target).checked)"
                      />
                      Activo
                    </label>
                  } @else if (model().variants.length > 1) {
                    <button
                      appButton
                      variant="ghost"
                      type="button"
                      (click)="removeRow(i)"
                      [attr.aria-label]="'Quitar el precio ' + (v.name || i + 1)"
                    >
                      Quitar
                    </button>
                  }
                </div>
              </fieldset>
            }
            @if (variantsProblem(); as problem) {
              <p class="text-sm text-danger" role="alert">
                <span aria-hidden="true">! </span>{{ problem }}
              </p>
            }
            <div>
              <button appButton variant="secondary" type="button" (click)="addRow()">
                + Otro precio
              </button>
            </div>
          </section>

          @if (groupOptions.length > 0) {
            <fieldset class="flex flex-col gap-2">
              <legend class="mb-1 text-sm font-semibold">Adicionales que ofrece</legend>
              @for (g of groupOptions; track g.id) {
                <label
                  class="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-4"
                >
                  <input
                    type="checkbox"
                    class="size-5 accent-primary"
                    [checked]="model().groupIds.includes(g.id)"
                    (change)="toggleGroup(g.id, $any($event.target).checked)"
                  />
                  <span>
                    <span class="font-semibold">{{ g.name }}</span>
                    <span class="text-sm text-muted">
                      · {{ g.modifiers.length }} opciones · elige de {{ g.minSelect }} a
                      {{ g.maxSelect }}{{ g.isActive ? '' : ' · desactivado' }}</span
                    >
                  </span>
                </label>
              }
            </fieldset>
          }
        </div>
        <div actions class="contents">
          <button appButton variant="secondary" type="button" (click)="cancel()">Cancelar</button>
          <button appButton type="submit" [loading]="sending()">
            {{ data.product ? 'Guardar cambios' : 'Crear producto' }}
          </button>
        </div>
      </app-dialog-frame>
    </form>
  `,
})
export class ProductDialog {
  protected readonly data = inject<ProductDialogData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef<string>);
  private readonly http = inject(HttpClient);
  protected readonly inputClass = INPUT_CLASS;
  /** Grupos activos, y los inactivos que ya tiene el producto (para poder quitarlos). */
  protected readonly groupOptions = this.data.groups.filter(
    (g) => g.isActive || this.data.product?.modifierGroupIds.includes(g.id),
  );

  protected readonly model = signal({
    name: this.data.product?.name ?? '',
    categoryId: this.data.product?.categoryId ?? this.data.categoryId,
    description: this.data.product?.description ?? '',
    groupIds: [...(this.data.product?.modifierGroupIds ?? [])],
    variants: this.data.product
      ? this.data.product.variants.map<VariantRow>((v) => ({
          key: v.id,
          id: v.id,
          name: v.name,
          price: priceText(v.priceCop),
          isActive: v.isActive,
        }))
      : [newRow('Único')],
  });
  protected readonly f = form(this.model, (p) => {
    required(p.name, { message: 'Escribe el nombre del producto' });
    maxLength(p.name, 80, { message: 'El nombre admite hasta 80 letras' });
    maxLength(p.description, 300, { message: 'La descripción admite hasta 300 letras' });
    applyEach(p.variants, (v) => {
      required(v.name, { message: 'Escribe el nombre (ej.: Único)' });
      validate(v.price, ({ value }) => {
        if (value().trim() === '') return { kind: 'required', message: 'Escribe el precio' };
        const n = parseCop(value());
        if (n === null)
          return { kind: 'precio', message: 'Solo pesos, sin centavos (ej.: 12.500)' };
        if (n > MAX_PRICE)
          return { kind: 'precio', message: `No puede pasar de ${formatCop(MAX_PRICE)}` };
        return null;
      });
    });
  });

  /** Reglas entre filas: al menos un precio activo y sin nombres repetidos. */
  protected readonly variantsProblem = computed(() => {
    const vs = this.model().variants;
    const productActive = this.data.product?.isActive ?? true;
    if (productActive && !vs.some((v) => v.isActive)) return 'Deja al menos un precio activo.';
    const names = vs.map((v) => v.name.trim().toLowerCase()).filter(Boolean);
    if (new Set(names).size !== names.length) return 'Hay dos precios con el mismo nombre.';
    return null;
  });

  /** Foto elegida, quitada o sin cambios: se aplica al guardar, después de lo demás. */
  protected readonly photo = signal<PhotoChange>({ kind: 'keep' });

  protected readonly sending = signal(false);
  protected readonly apiError = signal<ApiError | null>(null);
  /** Si una parte ya se guardó y otra falló, al cerrar se recarga la carta igual. */
  private saved = false;

  protected err(
    field: () => { touched(): boolean; errors(): readonly { message?: string }[] },
    apiName?: string,
  ): string | null {
    const s = field();
    if (s.touched() && s.errors()[0]) return s.errors()[0]!.message ?? null;
    return apiName ? (this.apiError()?.fieldErrors[apiName] ?? null) : null;
  }

  private updateRow(i: number, change: Partial<VariantRow>) {
    this.model.update((m) => ({
      ...m,
      variants: m.variants.map((v, j) => (j === i ? { ...v, ...change } : v)),
    }));
  }

  protected tidyPrice(i: number) {
    const n = parseCop(this.model().variants[i]?.price ?? '');
    if (n !== null) this.updateRow(i, { price: priceText(n) });
  }

  protected setActive(i: number, isActive: boolean) {
    this.updateRow(i, { isActive });
  }

  protected addRow() {
    this.model.update((m) => ({ ...m, variants: [...m.variants, newRow()] }));
  }

  protected removeRow(i: number) {
    this.model.update((m) => ({ ...m, variants: m.variants.filter((_, j) => j !== i) }));
  }

  protected toggleGroup(id: string, on: boolean) {
    this.model.update((m) => ({
      ...m,
      groupIds: on ? [...m.groupIds, id] : m.groupIds.filter((g) => g !== id),
    }));
  }

  protected cancel() {
    this.ref.close(this.saved ? '' : undefined);
  }

  protected async onSubmit(event: Event) {
    event.preventDefault();
    await submit(this.f, async () => {
      if (this.variantsProblem()) return undefined;
      this.sending.set(true);
      this.apiError.set(null);
      try {
        const message = this.data.product
          ? await this.saveChanges(this.data.product)
          : await this.create();
        this.ref.close(message);
      } catch (e) {
        this.apiError.set(toApiError(e));
      } finally {
        this.sending.set(false);
      }
      return undefined;
    });
  }

  private async create(): Promise<string> {
    const m = this.model();
    const name = m.name.trim();
    const created = await firstValueFrom(
      this.http.post<MenuProduct>('/api/menu/products', {
        categoryId: m.categoryId,
        name,
        description: m.description.trim(),
        variants: m.variants.map((v) => ({ name: v.name.trim(), priceCop: parseCop(v.price)! })),
        modifierGroupIds: m.groupIds,
      }),
    );
    this.saved = true;
    const photo = this.photoCall(created.id);
    if (photo) await photo();
    return `${name} creado.`;
  }

  /** Subir (multipart, campo "foto") o quitar la foto; null si no cambió. */
  private photoCall(productId: string): (() => Promise<unknown>) | null {
    const change = this.photo();
    const url = `/api/menu/products/${productId}/photo`;
    if (change.kind === 'set') {
      const body = new FormData();
      body.append('foto', change.file);
      return () => firstValueFrom(this.http.put(url, body));
    }
    if (change.kind === 'remove') return () => firstValueFrom(this.http.delete(url));
    return null;
  }

  /**
   * Guarda solo lo que cambió. Orden: producto, precios nuevos, cambios y activaciones, y al final
   * las desactivaciones (así nunca se queda un instante sin precio activo).
   */
  private async saveChanges(p: MenuProduct): Promise<string> {
    const m = this.model();
    const name = m.name.trim();
    const description = m.description.trim();
    const changes = {
      ...(name !== p.name ? { name } : {}),
      ...(m.categoryId !== p.categoryId ? { categoryId: m.categoryId } : {}),
      ...(description !== (p.description ?? '') ? { description } : {}),
      ...(m.groupIds.join() !== p.modifierGroupIds.join() ? { modifierGroupIds: m.groupIds } : {}),
    };
    const calls: (() => Promise<unknown>)[] = [];
    if (Object.keys(changes).length > 0)
      calls.push(() => firstValueFrom(this.http.patch(`/api/menu/products/${p.id}`, changes)));
    for (const v of m.variants.filter((x) => !x.id))
      calls.push(() =>
        firstValueFrom(
          this.http.post(`/api/menu/products/${p.id}/variants`, {
            name: v.name.trim(),
            priceCop: parseCop(v.price)!,
          }),
        ),
      );
    const deactivations: (() => Promise<unknown>)[] = [];
    for (const v of m.variants) {
      const before = v.id ? p.variants.find((x) => x.id === v.id) : undefined;
      if (!before) continue;
      const vName = v.name.trim();
      const price = parseCop(v.price)!;
      const diff = {
        ...(vName !== before.name ? { name: vName } : {}),
        ...(price !== before.priceCop ? { priceCop: price } : {}),
        ...(v.isActive !== before.isActive ? { isActive: v.isActive } : {}),
      };
      if (Object.keys(diff).length === 0) continue;
      const call = () => firstValueFrom(this.http.patch(`/api/menu/variants/${before.id}`, diff));
      (v.isActive === false && before.isActive ? deactivations : calls).push(call);
    }
    calls.push(...deactivations);
    const photo = this.photoCall(p.id);
    if (photo) calls.push(photo);
    for (const call of calls) {
      await call();
      this.saved = true;
    }
    return calls.length > 0 ? `${name} guardado.` : '';
  }
}
