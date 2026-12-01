import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth/auth.store';
import { PageHeader } from '../../ui/page-header';

interface Card {
  title: string;
  text: string;
  link: string | null;
  phase: string | null;
}

@Component({
  selector: 'app-admin-home-page',
  imports: [PageHeader, RouterLink],
  template: `
    <div class="flex flex-col gap-6">
      <app-page-header
        [title]="'Hola, ' + firstName()"
        description="Desde aquí administras tu restaurante."
      />
      <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        @for (c of cards; track c.title) {
          <li class="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5">
            <h2 class="text-lg font-bold">{{ c.title }}</h2>
            <p class="flex-1 text-muted">{{ c.text }}</p>
            @if (c.link) {
              <a [routerLink]="c.link" class="font-semibold text-primary underline"
                >Abrir {{ c.title.toLowerCase() }}</a
              >
            } @else {
              <p class="text-sm font-semibold text-muted">Llega en la {{ c.phase }}</p>
            }
          </li>
        }
      </ul>
    </div>
  `,
})
export class AdminHomePage {
  private readonly auth = inject(AuthStore);
  protected readonly firstName = () => this.auth.user()?.fullName.split(' ')[0] ?? '';

  protected readonly cards: Card[] = [
    {
      title: 'Usuarios',
      text: 'Crea cajeros, meseros y cocina; cambia roles y asigna claves nuevas.',
      link: '/admin/usuarios',
      phase: null,
    },
    {
      title: 'Apariencia',
      text: 'Elige los colores de tu restaurante y el modo claro u oscuro.',
      link: '/admin/apariencia',
      phase: null,
    },
    {
      title: 'Pedidos por QR',
      text: 'Que el cliente pida desde su mesa; imprime el código de cada mesa.',
      link: '/admin/pedidos-qr',
      phase: null,
    },
    {
      title: 'Puntos Continental',
      text: 'Cuánto vale cada punto, cuándo vencen y el mínimo para canjear.',
      link: '/admin/puntos',
      phase: null,
    },
    {
      title: 'Caja',
      text: 'Turnos, cobros, gastos y cierre a ciegas.',
      link: null,
      phase: 'Fase 4',
    },
    {
      title: 'Inventario',
      text: 'Insumos, recetas, compras, conteos y varianza.',
      link: null,
      phase: 'Fase 5',
    },
    {
      title: 'Resumen del negocio',
      text: 'Ventas, gastos, nómina, alertas y auditoría.',
      link: null,
      phase: 'Fase 6',
    },
  ];
}
