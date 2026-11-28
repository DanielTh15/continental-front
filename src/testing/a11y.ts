import axe from 'axe-core';

/**
 * Revisa la accesibilidad con axe-core. El contraste de color no se puede medir en jsdom (no pinta):
 * lo cubren las pruebas de contraste de los temas (core/theme/contrast.spec.ts).
 */
export async function a11yViolations(el: Element): Promise<string[]> {
  const result = await axe.run(el, {
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map(
    (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
  );
}
