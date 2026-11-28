/** Escribe en un campo como lo haría una persona (input + blur). */
export function type(el: HTMLElement, selector: string, value: string) {
  const input = el.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error(`No hay campo ${selector}`);
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

/** Deja terminar las promesas del envío (HTTP → acción del formulario) y vuelve a pintar. */
export async function settle(fixture: { whenStable: () => Promise<unknown> }) {
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  }
}

/** El botón cuyo texto o aria-label coincide. */
export function button(el: HTMLElement, name: string): HTMLButtonElement {
  const b = [...el.querySelectorAll<HTMLButtonElement>('button')].find(
    (x) => x.getAttribute('aria-label') === name || x.textContent?.trim() === name,
  );
  if (!b) throw new Error(`No hay botón "${name}"`);
  return b;
}

export const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
