/**
 * El único momento animado de la carta: al agregar un plato, su etiqueta de precio salta hasta el
 * pedido y el pedido da un pequeño latido. Con "reducir movimiento" activado no se anima nada (el
 * total del pedido igual se actualiza y se anuncia).
 */
export function reducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
}

/** El destino visible: la barra del pedido (teléfono) o el panel (pantalla grande). */
function visibleTarget(): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>('[data-cart-target]');
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

export function flyToCart(from: DOMRect, label: string): void {
  const target = visibleTarget();
  if (!target || reducedMotion() || typeof document.body.animate !== 'function') return;
  const to = target.getBoundingClientRect();

  const tag = document.createElement('span');
  tag.className = 'price-tag text-xl';
  tag.textContent = label;
  tag.setAttribute('aria-hidden', 'true');
  Object.assign(tag.style, {
    position: 'fixed',
    left: `${from.left + from.width / 2}px`,
    top: `${from.top + from.height / 2}px`,
    zIndex: '50',
    pointerEvents: 'none',
    translate: '-50% -50%',
  });
  document.body.append(tag);

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const flight = tag.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
      {
        transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 90}px) scale(1.15) rotate(-6deg)`,
        opacity: 1,
        offset: 0.45,
      },
      { transform: `translate(${dx}px, ${dy}px) scale(0.4) rotate(0deg)`, opacity: 0.2 },
    ],
    { duration: 620, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' },
  );
  flight.onfinish = () => {
    tag.remove();
    target.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }],
      { duration: 280, easing: 'ease-out' },
    );
  };
  flight.oncancel = () => tag.remove();
}
