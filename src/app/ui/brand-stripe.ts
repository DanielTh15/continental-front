import { Component } from '@angular/core';

/** Franja con los seis colores de la marca: la firma visual de Continental. Solo decorativa. */
@Component({
  selector: 'app-brand-stripe',
  host: { class: 'flex h-1.5', 'aria-hidden': 'true' },
  template: `
    <span class="flex-1 bg-hue-red"></span>
    <span class="flex-1 bg-hue-orange"></span>
    <span class="flex-1 bg-hue-yellow"></span>
    <span class="flex-1 bg-hue-mint"></span>
    <span class="flex-1 bg-hue-blue"></span>
    <span class="flex-1 bg-hue-lavender"></span>
  `,
})
export class BrandStripe {}
