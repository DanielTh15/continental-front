import { HttpClient } from '@angular/common/http';
import {
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChildren,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import type { ThemeView } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';
import {
  paletteVars,
  PRESET_IDS,
  PRESETS,
  type Preset,
  type PresetId,
} from '../../core/theme/presets';
import { contrastRatio } from '../../core/theme/contrast';
import { customPalette, HEX } from '../../core/theme/custom-color';
import { type ThemeMode, ThemeService } from '../../core/theme/theme.service';
import { Button } from '../../ui/button';
import { PageHeader } from '../../ui/page-header';
import { ToastService } from '../../ui/toast';
import { CartaAppearance } from './appearance/carta-appearance';

type Tab = 'personal' | 'carta';
const TABS: { id: Tab; label: string }[] = [
  { id: 'personal', label: 'Personal' },
  { id: 'carta', label: 'Carta del cliente' },
];

const MODES: { value: ThemeMode; label: string; text: string }[] = [
  {
    value: 'system',
    label: 'Según el dispositivo',
    text: 'Claro u oscuro según cómo tenga configurado cada equipo.',
  },
  { value: 'light', label: 'Claro', text: 'Fondo claro. Ideal con mucha luz.' },
  { value: 'dark', label: 'Oscuro', text: 'Fondo oscuro. Cansa menos de noche.' },
];

@Component({
  selector: 'app-appearance-page',
  imports: [PageHeader, Button, CartaAppearance],
  template: `
    <div class="flex flex-col gap-8">
      <app-page-header
        title="Apariencia"
        description="Los colores de tu restaurante: los de las pantallas de tu personal y los de la carta que ven tus clientes."
      />

      @if (readOnly()) {
        <p class="rounded-xl border border-warning bg-warning-soft px-4 py-3" role="note">
          <span aria-hidden="true">👁 </span>Modo soporte: puedes ver, pero no cambiar nada.
        </p>
      }

      <div
        role="tablist"
        aria-label="Qué apariencia editar"
        class="flex gap-1 overflow-x-auto border-b border-line"
      >
        @for (t of tabs; track t.id; let i = $index) {
          <button
            #tabButton
            type="button"
            role="tab"
            [id]="'apariencia-pestana-' + t.id"
            [attr.aria-selected]="tab() === t.id"
            [attr.aria-controls]="'apariencia-panel'"
            [tabIndex]="tab() === t.id ? 0 : -1"
            class="min-h-12 shrink-0 border-b-4 px-4 font-semibold"
            [class.border-primary]="tab() === t.id"
            [class.border-transparent]="tab() !== t.id"
            [class.text-muted]="tab() !== t.id"
            (click)="tab.set(t.id)"
            (keydown)="onTabKey($event, i)"
          >
            {{ t.label }}
          </button>
        }
      </div>

      <div
        role="tabpanel"
        id="apariencia-panel"
        [attr.aria-labelledby]="'apariencia-pestana-' + tab()"
        class="flex flex-col gap-8"
      >
        @if (tab() === 'carta') {
          <app-carta-appearance />
        } @else {
          <p class="text-muted">Se aplican en todos los equipos de tu personal.</p>
          <section aria-labelledby="temas" class="flex flex-col gap-3">
            <h2 id="temas" class="text-xl font-bold">Tema</h2>
            <div
              class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              role="radiogroup"
              aria-labelledby="temas"
            >
              @for (p of presets; track p.id) {
                <label
                  class="flex cursor-pointer flex-col gap-3 rounded-2xl border-4 p-1"
                  [class.border-primary]="preset() === p.id"
                  [class.border-transparent]="preset() !== p.id"
                >
                  <input
                    type="radio"
                    name="tema"
                    class="sr-only"
                    [value]="p.id"
                    [checked]="preset() === p.id"
                    [disabled]="readOnly()"
                    (change)="preset.set(p.id)"
                  />
                  <!-- Vista previa: las variables del tema solo dentro de esta tarjeta. -->
                  <div
                    class="flex flex-col gap-3 rounded-xl border border-line bg-background p-4 text-text"
                    [style]="previewVars(p)"
                  >
                    <div class="flex items-center justify-between">
                      <span class="font-bold">{{ p.name }}</span>
                      @if (preset() === p.id) {
                        <span
                          class="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-on-primary"
                          >Elegido ✓</span
                        >
                      }
                    </div>
                    <div class="rounded-lg bg-surface p-3">
                      <p class="text-sm text-muted">{{ p.description }}</p>
                      <div class="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                        <span class="rounded-lg bg-primary px-3 py-2 text-on-primary">Enviar</span>
                        <span class="rounded-lg border border-success bg-success-soft px-2 py-2"
                          >✓ Enviado</span
                        >
                        <span class="rounded-lg border border-warning bg-warning-soft px-2 py-2"
                          >⟳ Enviando</span
                        >
                        <span class="rounded-lg border border-danger bg-danger-soft px-2 py-2"
                          >! Error</span
                        >
                      </div>
                    </div>
                  </div>
                </label>
              }
            </div>
          </section>

          <section aria-labelledby="modo" class="flex flex-col gap-3">
            <h2 id="modo" class="text-xl font-bold">Modo por defecto del restaurante</h2>
            <div class="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-labelledby="modo">
              @for (m of modes; track m.value) {
                <label
                  class="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border-2 bg-surface px-4 py-3"
                  [class.border-primary]="mode() === m.value"
                  [class.border-line]="mode() !== m.value"
                >
                  <input
                    type="radio"
                    name="modo"
                    class="mt-1 size-5 accent-primary"
                    [value]="m.value"
                    [checked]="mode() === m.value"
                    [disabled]="readOnly()"
                    (change)="mode.set(m.value)"
                  />
                  <span
                    ><span class="block font-semibold">{{ m.label }}</span
                    ><span class="text-sm text-muted">{{ m.text }}</span></span
                  >
                </label>
              }
            </div>
          </section>

          <section aria-labelledby="color-propio" class="flex flex-col gap-3">
            <h2 id="color-propio" class="text-xl font-bold">Color propio</h2>
            <p class="text-muted">
              Elige el color de tu marca. Con él se generan los botones y los acentos, en claro y en
              oscuro. Si no se lee bien, lo ajustamos solos para que cumpla el contraste.
            </p>
            <div class="flex flex-wrap items-end gap-3">
              <label class="flex flex-col gap-1 font-semibold" for="color-base">
                Color base
                <input
                  id="color-base"
                  type="color"
                  class="h-12 w-20 cursor-pointer rounded-lg border border-line bg-surface"
                  [value]="customColor() ?? suggestedBase()"
                  [disabled]="readOnly()"
                  (input)="setColor($any($event.target).value)"
                />
              </label>
              <label class="flex flex-col gap-1 font-semibold" for="color-hex">
                En código
                <input
                  id="color-hex"
                  class="min-h-12 w-32 rounded-lg border border-line bg-surface px-3 font-mono"
                  placeholder="#rrggbb"
                  maxlength="7"
                  [value]="customColor() ?? ''"
                  [disabled]="readOnly()"
                  (change)="setColor($any($event.target).value)"
                />
              </label>
              @if (customColor() && !readOnly()) {
                <button appButton variant="ghost" type="button" (click)="customColor.set(null)">
                  Restaurar colores del tema
                </button>
              }
            </div>
            @if (hexError()) {
              <p class="text-danger" role="alert">{{ hexError() }}</p>
            }
            @if (customPreview(); as cp) {
              @if (cp.corrected) {
                <p class="rounded-xl border border-warning bg-warning-soft px-4 py-3" role="status">
                  <span aria-hidden="true">⚠ </span>Tu color no se leía bien sobre el fondo; lo
                  ajustamos a {{ cp.palette.primary }} (contraste {{ cp.ratio }}:1, mínimo 4,5:1).
                </p>
              } @else {
                <p class="text-sm text-muted" role="status">
                  ✓ Se lee bien: contraste {{ cp.ratio }}:1 (mínimo 4,5:1).
                </p>
              }
              <div
                class="flex flex-col gap-3 rounded-xl border border-line bg-background p-4 text-text"
                [style]="cp.vars"
                aria-label="Vista previa del color propio"
              >
                <div class="rounded-lg bg-surface p-3">
                  <p class="font-bold text-primary">Mesa 7 · $ 45.000</p>
                  <div class="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
                    <span class="rounded-lg bg-primary px-3 py-2 text-on-primary"
                      >Enviar a cocina</span
                    >
                    <span class="rounded-lg bg-accent px-3 py-2 text-on-accent">Cobrar</span>
                    <span class="rounded-lg border border-line px-3 py-2">Cancelar</span>
                  </div>
                </div>
              </div>
            }
          </section>

          @if (!readOnly()) {
            <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                appButton
                type="button"
                size="lg"
                [loading]="saving()"
                [disabled]="!dirty()"
                (click)="save()"
              >
                Guardar para todo el restaurante
              </button>
              @if (dirty()) {
                <button appButton variant="ghost" type="button" (click)="discard()">
                  Descartar cambios
                </button>
              }
            </div>
            @if (error()) {
              <p class="rounded-2xl border-2 border-danger bg-danger-soft px-4 py-3" role="alert">
                <span aria-hidden="true" class="font-bold">! </span>{{ error() }}
              </p>
            }
          }

          <p class="text-sm text-muted">
            Cada persona también puede elegir claro u oscuro solo para su equipo con el botón ☀/☾ de
            arriba.
          </p>
        }
      </div>
    </div>
  `,
})
export class AppearancePage {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStore);
  private readonly theme = inject(ThemeService);
  private readonly toasts = inject(ToastService);

  protected readonly tabs = TABS;
  /** Se puede abrir directo en una pestaña: /admin/apariencia?pestana=carta. */
  protected readonly tab = signal<Tab>(
    new URLSearchParams(globalThis.location?.search ?? '').get('pestana') === 'carta'
      ? 'carta'
      : 'personal',
  );
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  /** Flechas, Inicio y Fin entre pestañas (patrón de pestañas de WAI-ARIA). */
  protected onTabKey(event: KeyboardEvent, i: number) {
    const n = TABS.length;
    const moves: Record<string, number> = {
      ArrowRight: (i + 1) % n,
      ArrowLeft: (i - 1 + n) % n,
      Home: 0,
      End: n - 1,
    };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    this.tab.set(TABS[to]!.id);
    this.tabButtons()[to]?.nativeElement.focus();
  }

  protected readonly presets: Preset[] = PRESET_IDS.map((id) => PRESETS[id]);
  protected readonly modes = MODES;
  protected readonly readOnly = this.auth.readOnly;

  private readonly saved = computed(() => this.auth.session()?.theme);
  protected readonly preset = linkedSignal<PresetId>(
    () => (this.saved()?.preset as PresetId) ?? 'continental',
  );
  protected readonly mode = linkedSignal<ThemeMode>(() => this.saved()?.defaultMode ?? 'dark');
  protected readonly customColor = linkedSignal<string | null>(
    () => this.saved()?.customColor ?? null,
  );
  protected readonly hexError = signal<string | null>(null);
  protected readonly dirty = computed(
    () =>
      this.preset() !== this.saved()?.preset ||
      this.mode() !== this.saved()?.defaultMode ||
      this.customColor() !== (this.saved()?.customColor ?? null),
  );
  /** El color principal del tema elegido: punto de partida del selector. */
  protected readonly suggestedBase = computed(() => PRESETS[this.preset()].dark.primary);
  /** Vista previa del color propio sobre el tema elegido, en el modo de este equipo. */
  protected readonly customPreview = computed(() => {
    const c = this.customColor();
    if (!c) return null;
    const theme = PRESETS[this.preset()][this.theme.resolved()];
    const r = customPalette(c, theme, this.theme.resolved() === 'dark');
    return {
      ...r,
      vars: paletteVars(r.palette),
      ratio: contrastRatio(r.palette.primary, r.palette.surface).toFixed(1).replace('.', ','),
    };
  });

  protected setColor(value: string) {
    const v = value.trim().toLowerCase();
    const hex = v.startsWith('#') ? v : `#${v}`;
    if (!HEX.test(hex)) {
      this.hexError.set('Escribe el color en código, por ejemplo c9a227.');
      return;
    }
    this.hexError.set(null);
    this.customColor.set(hex);
  }
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Las variables del tema para la vista previa (oscuro si el equipo está en modo oscuro). */
  protected previewVars(p: Preset): Record<string, string> {
    return paletteVars(this.theme.resolved() === 'dark' ? p.dark : p.light);
  }

  protected discard() {
    this.preset.set((this.saved()?.preset as PresetId) ?? 'continental');
    this.mode.set(this.saved()?.defaultMode ?? 'dark');
    this.customColor.set(this.saved()?.customColor ?? null);
    this.hexError.set(null);
  }

  protected async save() {
    this.saving.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(
        this.http.put<ThemeView>('/api/theme', {
          preset: this.preset(),
          defaultMode: this.mode(),
          customColor: this.customColor(),
        }),
      );
      this.theme.setTenantTheme(saved);
      await this.auth.reload();
      this.toasts.show(`Tema "${PRESETS[this.preset()].name}" guardado para todo el restaurante.`);
    } catch (e) {
      this.error.set(toApiError(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
