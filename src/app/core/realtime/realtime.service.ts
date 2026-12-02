import { inject, Service, signal } from '@angular/core';
import { filter, Observable, share, Subject } from 'rxjs';
import { AuthStore } from '../auth/auth.store';

/** Qué cambió en el restaurante (la pantalla vuelve a pedir lo suyo a la API). */
export type Topic = 'pedidos' | 'qr' | 'caja' | 'ajustes' | 'reservas';

const TOPICS: readonly string[] = ['pedidos', 'qr', 'caja', 'ajustes', 'reservas'];

/** Esperas entre reintentos de conexión (ms): crece hasta 30 s. */
export const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;

/**
 * Avisos en tiempo real (GET /api/events, Server-Sent Events). Se lee con fetch y no con
 * EventSource porque necesita el token en la cabecera. Una sola conexión para toda la app, que
 * se abre con el primer interesado y se cierra con el último; si se corta, reintenta sola.
 */
@Service()
export class RealtimeService {
  private readonly auth = inject(AuthStore);
  private readonly events = new Subject<Topic>();
  /** true mientras la conexión está abierta (las pantallas pueden mostrar «En vivo»). */
  readonly live = signal(false);
  private abort: AbortController | null = null;
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private readonly shared = new Observable<Topic>((sub) => {
    const s = this.events.subscribe(sub);
    this.connect();
    return () => {
      s.unsubscribe();
      this.disconnect();
    };
  }).pipe(share());

  /** Avisos de esos temas. Al reconectar también avisa (pudo perderse algo mientras tanto). */
  on(...topics: Topic[]): Observable<Topic> {
    return this.shared.pipe(filter((t) => topics.includes(t)));
  }

  private connect() {
    if (this.abort) return;
    const abort = new AbortController();
    this.abort = abort;
    void this.read(abort).finally(() => {
      if (this.abort !== abort) return;
      this.abort = null;
      this.live.set(false);
      const wait = RETRY_MS[Math.min(this.retry++, RETRY_MS.length - 1)];
      this.timer = setTimeout(() => this.connect(), wait);
    });
  }

  private disconnect() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const a = this.abort;
    this.abort = null;
    a?.abort();
    this.live.set(false);
  }

  private async read(abort: AbortController) {
    try {
      let res = await this.open(abort);
      if (res.status === 401 && (await this.auth.refresh())) res = await this.open(abort);
      if (!res.ok || !res.body) return;
      this.live.set(true);
      // Recién conectada: todos vuelven a leer por si algo cambió mientras no había conexión.
      if (this.retry > 0) for (const t of TOPICS) this.events.next(t as Topic);
      this.retry = 0;
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        buffer += value;
        let cut: number;
        while ((cut = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const topic = parseEvent(block);
          if (topic) this.events.next(topic);
        }
      }
    } catch {
      /* red caída o conexión cerrada: se reintenta */
    }
  }

  private open(abort: AbortController) {
    const token = this.auth.token();
    return fetch('/api/events', {
      headers: {
        Accept: 'text/event-stream',
        // El service worker no debe meterse en una conexión que no termina.
        'ngsw-bypass': 'true',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: abort.signal,
      cache: 'no-store',
    });
  }
}

/** «event: pedidos\ndata: pedidos» → 'pedidos'. Los latidos y lo desconocido se ignoran. */
export function parseEvent(block: string): Topic | null {
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) {
      const t = line.slice(6).trim();
      return TOPICS.includes(t) ? (t as Topic) : null;
    }
  }
  return null;
}
