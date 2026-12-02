/** Una tabla de un formato en hoja carta: encabezados, filas con datos y filas en blanco para escribir. */
export interface SheetTable {
  heading?: string;
  columns: string[];
  /** Ancho relativo de cada columna (por defecto, iguales). */
  widths?: number[];
  rows?: string[][];
  blankRows?: number;
}

/** Un formato para llenar a mano (hoja carta): título, campos de encabezado, tablas y firmas. */
export interface Sheet {
  title: string;
  subtitle?: string;
  /** Campos con línea para escribir: «Fecha ______». */
  fields?: string[];
  tables: SheetTable[];
  footer?: string[];
}

/**
 * Imprime uno o varios formatos en hoja carta (o «Guardar como PDF»), cada uno en su página. Igual
 * que printLines: arma el papel con texto (nunca HTML de los datos) en #pos-print.
 */
export function printSheets(
  restaurant: string,
  sheets: Sheet[],
  doc: Document = document,
): HTMLElement {
  doc.getElementById('pos-print')?.remove();
  const root = doc.createElement('div');
  root.id = 'pos-print';
  root.className = 'sheet';
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) => {
    const e = doc.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  for (const s of sheets) {
    const page = el('section', undefined, 'page');
    const head = el('header');
    head.append(el('p', restaurant, 'brand'), el('h1', s.title));
    if (s.subtitle) head.append(el('p', s.subtitle, 'sub'));
    page.append(head);
    if (s.fields?.length) {
      const f = el('div', undefined, 'fields');
      for (const label of s.fields) f.append(el('span', `${label} ________________`));
      page.append(f);
    }
    for (const t of s.tables) {
      if (t.heading) page.append(el('h2', t.heading));
      const table = el('table');
      const total = (t.widths ?? t.columns.map(() => 1)).reduce((a, b) => a + b, 0);
      const cols = el('colgroup');
      t.columns.forEach((_, i) => {
        const c = el('col');
        c.style.width = `${(((t.widths?.[i] ?? 1) / total) * 100).toFixed(1)}%`;
        cols.append(c);
      });
      table.append(cols);
      const tr = el('tr');
      for (const c of t.columns) tr.append(el('th', c));
      table.append(el('thead'));
      table.tHead!.append(tr);
      const body = el('tbody');
      for (const r of t.rows ?? []) {
        const row = el('tr');
        t.columns.forEach((_, i) => row.append(el('td', r[i] ?? '')));
        body.append(row);
      }
      for (let i = 0; i < (t.blankRows ?? 0); i++) {
        const row = el('tr', undefined, 'blank');
        t.columns.forEach(() => row.append(el('td', '')));
        body.append(row);
      }
      table.append(body);
      page.append(table);
    }
    if (s.footer?.length) {
      const f = el('div', undefined, 'fields foot');
      for (const label of s.footer) f.append(el('span', `${label} ________________`));
      page.append(f);
    }
    root.append(page);
  }
  doc.body.append(root);
  try {
    doc.defaultView?.print();
  } catch {
    /* sin diálogo de impresión (pruebas): el papel queda armado */
  }
  return root;
}
