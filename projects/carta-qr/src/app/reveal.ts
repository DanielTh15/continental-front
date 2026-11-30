import { DestroyRef, Directive, ElementRef, inject, input, type OnInit } from '@angular/core';

/** Ya aparecieron una vez (por producto): al buscar o volver no se animan de nuevo. */
const seen = new Set<string>();
const STEP_MS = 50;
const MAX_STEPS = 6;

let observer: IntersectionObserver | null = null;
const keys = new WeakMap<Element, string>();

function show(el: HTMLElement, delay = 0) {
  el.style.setProperty('--reveal-delay', `${delay}ms`);
  el.classList.add('is-in');
}

function observe(el: HTMLElement, key: string) {
  observer ??= new IntersectionObserver(
    (entries) => {
      const shown = entries.filter((e) => e.isIntersecting);
      // Cascada por fila: las tarjetas que entran juntas y a la misma altura, de izquierda a derecha.
      const rows = new Map<number, IntersectionObserverEntry[]>();
      for (const e of shown) {
        const top = Math.round(e.boundingClientRect.top / 8);
        rows.set(top, [...(rows.get(top) ?? []), e]);
      }
      for (const row of rows.values()) {
        row
          .sort((a, b) => a.boundingClientRect.left - b.boundingClientRect.left)
          .forEach((e, i) => {
            const target = e.target as HTMLElement;
            show(target, Math.min(i, MAX_STEPS) * STEP_MS);
            seen.add(keys.get(target) ?? '');
            observer?.unobserve(target);
          });
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  keys.set(el, key);
  observer.observe(el);
}

/**
 * Aparición suave de una tarjeta la primera vez que entra en pantalla: opacidad 0 → 1 y sube 12 px
 * (~300 ms), en cascada de 50 ms por fila. Todo el movimiento está en CSS (`.reveal` en
 * styles.css) y no ocupa espacio distinto: la tarjeta ya está en su lugar, solo invisible.
 * Con "reducir movimiento" o sin IntersectionObserver aparece de una.
 */
@Directive({ selector: '[cartaReveal]', host: { class: 'reveal' } })
export class Reveal implements OnInit {
  /** Identifica la tarjeta (el id del producto). */
  readonly cartaReveal = input.required<string>();
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit() {
    const key = this.cartaReveal();
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
    if (seen.has(key) || reduced || typeof IntersectionObserver === 'undefined') {
      show(this.el);
      return;
    }
    observe(this.el, key);
    this.destroyRef.onDestroy(() => observer?.unobserve(this.el));
  }
}
