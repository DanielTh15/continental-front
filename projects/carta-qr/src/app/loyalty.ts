import { computed, signal } from '@angular/core';

/** Reglas de Puntos Continental, como las configuró el restaurante. */
export interface LoyaltyProgram {
  enabled: boolean;
  copPerPoint: number;
  pointValueCop: number;
  expiryMonths: number;
  minRedeemPoints: number;
}

export interface LoyaltyEntry {
  kind: 'ACUMULA' | 'CANJE' | 'AJUSTE';
  points: number;
  amountCop: number;
  note: string | null;
  createdAt: string;
}

/** El panel del cliente: sus datos, sus puntos y lo que ha pasado con ellos. */
export interface CustomerMe {
  customer: { name: string; phone: string; address: string | null };
  balance: number;
  valueCop: number;
  nextExpiry: { points: number; at: string } | null;
  program: LoyaltyProgram;
  entries: LoyaltyEntry[];
}

export interface LoyaltyCode {
  code: string;
  expiresAt: string;
}

export interface RegisterForm {
  name: string;
  phone: string;
  address: string;
  pin: string;
}

const OFFLINE = 'No hay conexión. Revisa el internet e inténtalo de nuevo.';

class CallError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** 3001234567 → «300 123 4567». */
export function formatPhone(p: string): string {
  return /^\d{10}$/.test(p) ? `${p.slice(0, 3)} ${p.slice(3, 6)} ${p.slice(6)}` : p;
}

/** ABCD2345 → «ABCD 2345», más fácil de leer en voz alta. */
export function formatCode(c: string): string {
  return c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c;
}

/** Las reglas en una frase: «1 punto por cada $1.000 · cada punto vale $10». */
export function programRule(p: LoyaltyProgram, cop: (n: number) => string): string {
  return `1 punto por cada ${cop(p.copPerPoint)} · cada punto vale ${cop(p.pointValueCop)}`;
}

/** Validación en el teléfono (el servidor vuelve a validar): devuelve el primer problema. */
export function registerProblem(f: RegisterForm): string | null {
  if (f.name.trim().length < 2) return 'Escribe tu nombre.';
  if (!/^3\d{9}$/.test(cleanPhone(f.phone)))
    return 'Escribe tu celular de 10 dígitos (empieza por 3).';
  if (f.address.trim().length > 160) return 'La dirección admite hasta 160 letras.';
  if (!/^\d{4}$/.test(f.pin)) return 'El PIN son 4 números.';
  return null;
}

export const cleanPhone = (v: string) =>
  v.replace(/[\s().-]/g, '').replace(/^\+?57(?=3\d{9}$)/, '');

/**
 * Puntos Continental en la carta. La sesión del cliente es un token que se guarda en el teléfono y
 * viaja en la cabecera X-Cliente; no se pide verificación por mensaje.
 */
export class Loyalty {
  readonly program = signal<LoyaltyProgram | null>(null);
  readonly me = signal<CustomerMe | null>(null);
  readonly code = signal<LoyaltyCode | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly enabled = computed(() => !!this.program()?.enabled);
  /** Cada toque en «Puntos» lo sube: la pantalla (que se carga aparte) se abre al verlo cambiar. */
  readonly openRequests = signal(0);
  private token: string | null = null;

  constructor(
    private readonly cartaCode: string,
    private readonly fetchFn: typeof fetch = (...a) => fetch(...a),
    private readonly storage: Storage | undefined = globalThis.localStorage,
  ) {}

  private get base() {
    return `/api/public/carta/${encodeURIComponent(this.cartaCode)}/clientes`;
  }
  private get storageKey() {
    return `carta:${this.cartaCode}:puntos`;
  }

  /** ¿Tiene puntos este restaurante? Si el cliente ya había entrado, carga su panel. */
  async init() {
    try {
      this.program.set(await this.call<LoyaltyProgram>('/programa'));
    } catch {
      this.program.set(null);
      return;
    }
    if (!this.enabled()) return;
    try {
      this.token = this.storage?.getItem(this.storageKey) ?? null;
    } catch {
      this.token = null;
    }
    if (this.token) await this.refresh();
  }

  async refresh() {
    if (!this.token) return;
    try {
      this.me.set(await this.call<CustomerMe>('/yo'));
    } catch (e) {
      if (e instanceof CallError && e.status === 401) this.forget();
    }
  }

  register(f: RegisterForm) {
    const problem = registerProblem(f);
    if (problem) {
      this.error.set(problem);
      return Promise.resolve(false);
    }
    return this.enter('/registro', {
      name: f.name.trim(),
      phone: cleanPhone(f.phone),
      address: f.address.trim() || null,
      pin: f.pin,
    });
  }

  login(phone: string, pin: string) {
    if (!/^3\d{9}$/.test(cleanPhone(phone)) || !/^\d{4}$/.test(pin)) {
      this.error.set('Escribe tu celular de 10 dígitos y tu PIN de 4 números.');
      return Promise.resolve(false);
    }
    return this.enter('/ingreso', { phone: cleanPhone(phone), pin });
  }

  /** Un código nuevo para mostrar en la caja (dura unos minutos y sirve para un canje). */
  async newCode() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      this.code.set(await this.call<LoyaltyCode>('/yo/codigo', { method: 'POST' }));
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy.set(false);
    }
  }

  async logout() {
    const had = this.token;
    this.forget();
    if (had)
      await this.fetchFn(`${this.base}/salir`, {
        method: 'POST',
        headers: { 'x-cliente': had },
      }).catch(() => undefined);
  }

  clearCode() {
    this.code.set(null);
  }

  private async enter(path: string, body: unknown): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set(null);
    try {
      const r = await this.call<{ token: string; me: CustomerMe }>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      this.token = r.token;
      this.me.set(r.me);
      try {
        this.storage?.setItem(this.storageKey, r.token);
      } catch {
        /* sin almacenamiento: dura mientras la página esté abierta */
      }
      return true;
    } catch (e) {
      this.error.set((e as Error).message);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private fail(e: unknown) {
    if (e instanceof CallError && e.status === 401) this.forget();
    this.error.set((e as Error).message);
  }

  private forget() {
    this.token = null;
    this.me.set(null);
    this.code.set(null);
    try {
      this.storage?.removeItem(this.storageKey);
    } catch {
      /* nada que borrar */
    }
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(this.base + path, {
        ...init,
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(this.token ? { 'x-cliente': this.token } : {}),
        },
      });
    } catch {
      throw new CallError(OFFLINE, 0);
    }
    const body = (await res.json().catch(() => null)) as (T & { message?: string }) | null;
    if (!res.ok)
      throw new CallError(
        typeof body?.message === 'string' ? body.message : 'Algo salió mal. Inténtalo de nuevo.',
        res.status,
      );
    return body as T;
  }
}
