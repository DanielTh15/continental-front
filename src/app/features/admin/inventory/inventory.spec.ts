import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { a11yViolations } from '../../../../testing/a11y';
import { button, settle, text, type } from '../../../../testing/dom';
import type { InventoryView, RecipeView } from '../../../core/api/types';
import { AuthStore } from '../../../core/auth/auth.store';
import { fakeSession } from '../../../core/auth/testing';
import { InventoryPage, qtyLabel, unitCostLabel } from './inventory.page';

const tick = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }
};

const VIEW: InventoryView = {
  ingredients: [
    {
      id: 'i1',
      name: 'Pan perro',
      unit: 'und',
      minQty: 10,
      unitCostMilli: 500_000,
      stockQty: 4,
      valueCop: 2_000,
      low: true,
      isActive: true,
    },
    {
      id: 'i2',
      name: 'Salchicha',
      unit: 'g',
      minQty: 500,
      unitCostMilli: 12_500,
      stockQty: 1_200,
      valueCop: 15_000,
      low: false,
      isActive: true,
    },
  ],
  soldWithoutRecipe: [{ variantId: 'v9', name: 'SALCHIPAPA', qty: 6 }],
};

const RECIPE: RecipeView = {
  variantId: 'v1',
  productName: 'PERRO',
  variantName: 'Único',
  priceCop: 3_700,
  costCop: 1_500,
  marginBp: 5946,
  items: [{ ingredientId: 'i1', name: 'Pan perro', unit: 'und', qty: 1, costCop: 500 }],
};

describe('inventario (Fase 5)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthStore).session.set(fakeSession('ADMIN'));
  });

  it('etiquetas de cantidad y costo por unidad', () => {
    expect(qtyLabel(1250, 'g')).toBe('1.250 g');
    expect(unitCostLabel(12_500, 'g')).toBe('$ 12,5 / g');
    expect(unitCostLabel(500_000, 'und')).toMatch(/500 \/ und$/);
  });

  it('avisa qué comprar y lo vendido sin receta; registra una compra en pesos', async () => {
    const fixture = TestBed.createComponent(InventoryPage);
    TestBed.tick();
    http.expectOne('/api/inventory').flush(VIEW);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Hay que comprar: Pan perro (4 und)');
    expect(text(el)).toContain('SALCHIPAPA ×6');
    expect(await a11yViolations(el)).toEqual([]);
    const sel = el.querySelector<HTMLSelectElement>('#mov-insumo')!;
    sel.value = 'i1';
    sel.dispatchEvent(new Event('change'));
    type(el, '#mov-cantidad', '50');
    type(el, '#mov-costo', '25.000');
    button(el, 'Registrar').click();
    const req = http.expectOne('/api/inventory/purchases');
    expect(req.request.body).toEqual({ ingredientId: 'i1', qty: 50, totalCop: 25_000 });
    req.flush(VIEW.ingredients[0]!);
    await tick();
    http.expectOne('/api/inventory').flush(VIEW);
  }, 20_000);

  it('receta: muestra costo y margen y guarda los insumos', async () => {
    const fixture = TestBed.createComponent(InventoryPage);
    TestBed.tick();
    http.expectOne('/api/inventory').flush(VIEW);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    button(el, 'Recetas').click();
    await tick();
    http.expectOne('/api/inventory/recipes').flush({ recipes: [RECIPE] });
    await settle(fixture);
    const sel = el.querySelector<HTMLSelectElement>('#rec-plato')!;
    sel.value = 'v1';
    sel.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(text(el)).toContain('Costo del plato: $ 1.500 · margen 59,5 %');
    expect(await a11yViolations(el)).toEqual([]);
    button(el, '+ Insumo').click();
    await settle(fixture);
    const s2 = el.querySelector<HTMLSelectElement>('#rec-insumo-1')!;
    s2.value = 'i2';
    s2.dispatchEvent(new Event('change'));
    type(el, '#rec-cant-1', '80');
    button(el, 'Guardar receta').click();
    const req = http.expectOne('/api/inventory/recipes/v1');
    expect(req.request.body).toEqual({
      items: [
        { ingredientId: 'i1', qty: 1 },
        { ingredientId: 'i2', qty: 80 },
      ],
    });
  }, 20_000);

  it('conteo: manda lo contado y muestra la diferencia', async () => {
    const fixture = TestBed.createComponent(InventoryPage);
    TestBed.tick();
    http.expectOne('/api/inventory').flush(VIEW);
    await settle(fixture);
    const el = fixture.nativeElement as HTMLElement;
    button(el, 'Conteo').click();
    await settle(fixture);
    type(el, '#conteo-i1', '3');
    await settle(fixture);
    button(el, 'Guardar conteo (1)').click();
    const req = http.expectOne('/api/inventory/counts');
    expect(req.request.body).toEqual({ items: [{ ingredientId: 'i1', countedQty: 3 }] });
    req.flush({
      variance: [
        {
          ingredientId: 'i1',
          name: 'Pan perro',
          unit: 'und',
          expectedQty: 4,
          countedQty: 3,
          diffQty: -1,
          diffCop: -500,
        },
      ],
    });
    await tick();
    http.expectOne('/api/inventory').flush(VIEW);
    await settle(fixture);
    expect(text(el)).toContain('Resultado del conteo');
    expect(text(el)).toContain('-1 und');
    expect(await a11yViolations(el)).toEqual([]);
  }, 20_000);
});
