import { Component, computed, input } from '@angular/core';
import qrcode from 'qrcode-generator';

/** Las celdas oscuras de un QR como un solo trazo SVG (nítido al imprimir y en cualquier tamaño). */
export function qrPath(text: string): { size: number; d: string } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  // 4 celdas de margen blanco alrededor: lo exige la norma para que se lea bien.
  return { size: n + 8, d };
}

/** Código QR dibujado en negro sobre blanco (siempre: el lector lo necesita así, en ambos temas). */
@Component({
  selector: 'app-qr-code',
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + qr().size + ' ' + qr().size"
      class="block h-auto w-full"
      role="img"
      [attr.aria-label]="label()"
      shape-rendering="crispEdges"
    >
      <rect [attr.width]="qr().size" [attr.height]="qr().size" fill="white" />
      <path [attr.d]="qr().d" fill="black" />
    </svg>
  `,
})
export class QrCode {
  readonly text = input.required<string>();
  readonly label = input.required<string>();
  protected readonly qr = computed(() => qrPath(this.text()));
}
