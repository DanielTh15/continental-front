import { computed, Directive, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors select-none ' +
  'disabled:cursor-not-allowed disabled:opacity-60';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary shadow-lg shadow-primary/25 hover:opacity-90',
  secondary: 'border-2 border-line bg-surface text-text hover:border-primary',
  ghost: 'text-text hover:bg-surface-muted',
  danger: 'bg-danger text-on-danger shadow-lg shadow-danger/25 hover:opacity-90',
};

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-11 px-4 text-base',
  lg: 'min-h-14 px-6 text-lg',
};

/**
 * Botón con objetivos táctiles de 44-56 px. `loading` lo deshabilita y lo anuncia.
 * `disabled` es una entrada de la directiva (y no la propiedad nativa) para combinarla con `loading`
 * sin que una pise a la otra.
 */
@Directive({
  selector: 'button[appButton], a[appButton]',
  host: {
    '[class]': 'classes()',
    '[attr.aria-busy]': 'loading() || null',
    '[attr.disabled]': '(disabled() || loading()) || null',
  },
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly block = input(false);

  protected readonly classes = computed(
    () =>
      `${BASE} ${VARIANTS[this.variant()]} ${SIZES[this.size()]}${this.block() ? ' w-full' : ''}`,
  );
}
