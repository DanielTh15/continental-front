import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { WaiterBootstrap } from '../../core/api/types';
import { AuthStore } from '../../core/auth/auth.store';

export type SyncState = 'loading' | 'fresh' | 'offline' | 'error';

const keyFor = (tenantId: string) => `pos:bootstrap:${tenantId}`;

function readCache(tenantId: string): WaiterBootstrap | null {
  try {
    const raw = localStorage.getItem(keyFor(tenantId));
    const data = raw ? (JSON.parse(raw) as WaiterBootstrap) : null;
    return data && typeof data.version === 'string' && Array.isArray(data.zones) ? data : null;
  } catch {
    return null;
  }
}

function writeCache(tenantId: string, data: WaiterBootstrap) {
  try {
    localStorage.setItem(keyFor(tenantId), JSON.stringify(data));
  } catch {
    // Sin espacio o almacenamiento bloqueado: se sigue con la copia en memoria.
  }
}

/**
 * Carta, mesas y tema del celular del mesero. Pinta al instante la copia guardada en el equipo y
 * pregunta a la API con su versión (ETag): si no cambió, la API responde 304 sin cuerpo.
 * Sin red, sigue con la copia (la cola de envío offline llega en la Fase 3; el resto, en la 7).
 */
@Service()
export class WaiterData {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStore);

  private readonly loaded = signal<{ tenantId: string; data: WaiterBootstrap } | null>(null);
  readonly state = signal<SyncState>('loading');

  private readonly tenantId = computed(() => this.auth.session()?.tenant?.id ?? null);
  /** Solo la del restaurante de la sesión (nunca la de otro restaurante que usó el equipo). */
  readonly data = computed(() => {
    const l = this.loaded();
    return l && l.tenantId === this.tenantId() ? l.data : null;
  });

  async refresh(): Promise<void> {
    const tenantId = this.tenantId();
    if (!tenantId) return;
    if (!this.data()) {
      const cached = readCache(tenantId);
      if (cached) this.loaded.set({ tenantId, data: cached });
    }
    this.state.set('loading');
    const current = this.data();
    try {
      const body = await firstValueFrom(
        this.http.get<WaiterBootstrap>('/api/bootstrap/mesero', {
          headers: current ? { 'If-None-Match': `W/"${current.version}"` } : {},
        }),
      );
      this.loaded.set({ tenantId, data: body });
      writeCache(tenantId, body);
      this.state.set('fresh');
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 304) this.state.set('fresh');
      else if (e instanceof HttpErrorResponse && e.status === 0) this.state.set('offline');
      else this.state.set('error');
    }
  }
}
