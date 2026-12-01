import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { KitchenBoard } from '../../core/api/types';

/** Comandas de cocina: sin precios; la cocina solo marca Preparando y Listo. */
@Service()
export class KitchenApi {
  private readonly http = inject(HttpClient);

  board(station?: string | null) {
    return firstValueFrom(
      this.http.get<KitchenBoard>('/api/kitchen', { params: station ? { station } : {} }),
    );
  }
  setStatus(lineId: string, status: 'PREPARANDO' | 'LISTO') {
    return firstValueFrom(this.http.post(`/api/kitchen/lines/${lineId}/status`, { status }));
  }
}

/** Minutos de espera por defecto (Administración → Ajustes los cambia): se demora, atrasada. */
export const DEFAULT_WAIT = { delayedMin: 8, lateMin: 15 } as const;

export function waitTone(
  minutes: number,
  limits: { delayedMin: number; lateMin: number } = DEFAULT_WAIT,
): 'ok' | 'warn' | 'late' {
  if (minutes >= limits.lateMin) return 'late';
  if (minutes >= limits.delayedMin) return 'warn';
  return 'ok';
}
