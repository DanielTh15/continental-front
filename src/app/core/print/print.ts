/** Una línea del papel: texto a la izquierda y, si hay, un valor a la derecha. */
export type PrintLine = { text: string; value?: string; bold?: boolean; center?: boolean } | 'hr';

/**
 * Imprime en 80 mm (o «Guardar como PDF») desde el navegador: arma el papel con texto (nunca HTML
 * de los datos), lo pone en #pos-print y abre el diálogo de impresión. Los estilos están en
 * styles.css (@media print).
 */
export function printLines(lines: PrintLine[], doc: Document = document): HTMLElement {
  doc.getElementById('pos-print')?.remove();
  const root = doc.createElement('div');
  root.id = 'pos-print';
  for (const l of lines) {
    if (l === 'hr') {
      root.append(doc.createElement('hr'));
      continue;
    }
    const row = doc.createElement('div');
    row.className = [l.value !== undefined ? 'row' : '', l.bold ? 'b' : '', l.center ? 'c' : '']
      .filter(Boolean)
      .join(' ');
    const left = doc.createElement('span');
    left.textContent = l.text;
    row.append(left);
    if (l.value !== undefined) {
      const right = doc.createElement('span');
      right.textContent = l.value;
      row.append(right);
    }
    root.append(row);
  }
  doc.body.append(root);
  try {
    doc.defaultView?.print();
  } catch {
    /* sin diálogo de impresión (pruebas): el papel queda armado */
  }
  return root;
}
