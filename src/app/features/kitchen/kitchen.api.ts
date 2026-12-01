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

/** Minutos de espera que cambian el color de la comanda: a tiempo, se demora, atrasada. */
export const LATE_AFTER_MIN = { warn: 10, late: 20 } as const;

export function waitTone(minutes: number): 'ok' | 'warn' | 'late' {
  if (minutes >= LATE_AFTER_MIN.late) return 'late';
  if (minutes >= LATE_AFTER_MIN.warn) return 'warn';
  return 'ok';
}
