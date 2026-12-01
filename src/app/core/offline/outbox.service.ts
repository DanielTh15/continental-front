import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom, Subject } from 'rxjs';
import { toApiError } from '../api/api-error';

/**
 * Cola de envíos sin conexión. Si la red se cae al enviar un pedido, el envío queda guardado en el
 * equipo (IndexedDB; si no hay, localStorage) con su clave de idempotencia FIJA y se reintenta solo
 * al volver la red. La API reconoce la clave: aunque el primer intento sí hubiera llegado, no se
 * duplica el pedido.
 */
export interface OutboxItem {
  id: string;
  url: string;
  body: unknown;
  /** Idempotency-Key: la misma en todos los intentos. */
  key: string;
  /** Lo que ve el mesero: «Mesa 7 · 3 platos». */
  label: string;
  createdAt: string;
  attempts: number;
  /** Si la API lo rechazó (no es la red): ya no se reintenta y se muestra el motivo. */
  error: string | null;
}

export interface OutboxStore {
  load(): Promise<OutboxItem[]>;
  save(items: OutboxItem[]): Promise<void>;
}

const DB = 'pos-offline';
const STORE = 'outbox';
const LS_KEY = 'pos:outbox';

/** Reintentos: 5 s, 15 s, 30 s y luego cada minuto. */
export const RETRY_MS = [5_000, 15_000, 30_000, 60_000];

/** ¿Falló la red (o el servidor está caído) y vale la pena reintentar? */
export function isTransient(e: unknown): boolean {
  if (!(e instanceof HttpErrorResponse)) return true;
  return e.status === 0 || e.status === 408 || e.status === 429 || e.status >= 500;
}

function idbStore(): OutboxStore | null {
  const idb = globalThis.indexedDB;
  if (!idb) return null;
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const req = idb.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  };
  return {
    load: async () => ((await run('readonly', (s) => s.get('items'))) as OutboxItem[]) ?? [],
    save: async (items) => {
      await run('readwrite', (s) => s.put(items, 'items'));
    },
  };
}

const localStore: OutboxStore = {
  load: async () => {
    try {
      return JSON.parse(localStorage.getItem(LS_KEY) ?? '[]') as OutboxItem[];
    } catch {
      return [];
    }
  },
  save: async (items) => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(items));
    } catch {
      // Sin almacenamiento: la cola vive mientras la pestaña esté abierta.
    }
  },
};

@Service()
export class OutboxService {
  private readonly http = inject(HttpClient);
  private store: OutboxStore = idbStore() ?? localStore;
  readonly items = signal<OutboxItem[]>([]);
  readonly pending = computed(() => this.items().filter((i) => !i.error).length);
  readonly sending = signal(false);
  /** Cada envío que salió de la cola (para avisar y refrescar pantallas). */
  readonly sent = new Subject<{ item: OutboxItem; response: unknown }>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retry = 0;
  private readonly ready: Promise<void>;

  constructor() {
    this.ready = this.store
      .load()
      .catch(() => [])
      .then((items) => {
        this.items.set(items);
        if (this.pending()) this.schedule(1_000);
      });
    globalThis.addEventListener?.('online', () => void this.flush());
  }

  /** Para pruebas: otro almacenamiento. */
  useStore(store: OutboxStore) {
    this.store = store;
  }

  async enqueue(item: Pick<OutboxItem, 'url' | 'body' | 'key' | 'label'>) {
    await this.ready;
    if (this.items().some((i) => i.key === item.key)) return;
    this.items.update((all) => [
      ...all,
      {
        ...item,
        id: item.key,
        createdAt: new Date().toISOString(),
        attempts: 0,
        error: null,
      },
    ]);
    await this.persist();
    this.retry = 0;
    this.schedule(RETRY_MS[0]!);
  }

  /** Envía en orden lo pendiente. Se detiene en el primer fallo de red. */
  async flush(): Promise<void> {
    await this.ready;
    if (this.sending()) return;
    this.sending.set(true);
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      for (const item of this.items().filter((i) => !i.error)) {
        try {
          const response = await firstValueFrom(
            this.http.post(item.url, item.body, { headers: { 'Idempotency-Key': item.key } }),
          );
          this.items.update((all) => all.filter((i) => i.id !== item.id));
          await this.persist();
          this.sent.next({ item, response });
        } catch (e) {
          if (isTransient(e)) {
            this.bump(item.id, null);
            await this.persist();
            this.schedule(RETRY_MS[Math.min(this.retry++, RETRY_MS.length - 1)]!);
            return;
          }
          this.bump(item.id, toApiError(e).message);
          await this.persist();
        }
      }
      this.retry = 0;
    } finally {
      this.sending.set(false);
    }
  }

  /** Quita un envío rechazado (o uno que el mesero ya no quiere mandar). */
  async discard(id: string) {
    this.items.update((all) => all.filter((i) => i.id !== id));
    await this.persist();
  }

  private bump(id: string, error: string | null) {
    this.items.update((all) =>
      all.map((i) => (i.id === id ? { ...i, attempts: i.attempts + 1, error } : i)),
    );
  }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private persist() {
    return this.store.save(this.items()).catch(() => undefined);
  }
}
