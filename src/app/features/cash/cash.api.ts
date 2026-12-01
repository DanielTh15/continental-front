import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  CashMethod,
  CashMovement,
  CashShift,
  CloseResult,
  Delivery,
  Order,
  Payment,
  PayPart,
  ShiftReport,
  ShiftSummary,
} from '../../core/api/types';

/** Caja contra la API: turno, cobros, cierre a ciegas, informes y domicilios. */
@Service()
export class CashApi {
  private readonly http = inject(HttpClient);
  private get<T>(url: string) {
    return firstValueFrom(this.http.get<T>(url));
  }
  private post<T>(url: string, body: unknown = {}, headers?: Record<string, string>) {
    return firstValueFrom(this.http.post<T>(url, body, headers ? { headers } : {}));
  }

  order(id: string) {
    return this.get<Order>(`/api/orders/${id}`);
  }
  shift() {
    return this.get<{ shift: CashShift | null }>('/api/cash/shift');
  }
  methods() {
    return this.get<{ methods: CashMethod[] }>('/api/cash/methods');
  }
  open(openingFloatCop: number) {
    return this.post<{ shift: CashShift | null }>('/api/cash/shift/open', { openingFloatCop });
  }
  close(counts: { denominationCop: number; qty: number }[], notes: string | null) {
    return this.post<CloseResult>('/api/cash/shift/close', { counts, notes });
  }
  movements() {
    return this.get<{ movements: CashMovement[] }>('/api/cash/movements');
  }
  addMovement(direction: 'IN' | 'OUT', amountCop: number, reason: string) {
    return this.post<{ movements: CashMovement[] }>('/api/cash/movements', {
      direction,
      amountCop,
      reason,
    });
  }
  discount(orderId: string, amountCop: number, reason: string | null) {
    return this.post<Order>(`/api/cash/orders/${orderId}/discount`, { amountCop, reason });
  }
  pay(orderId: string, key: string, payments: PayPart[]) {
    return this.post<{ changeCop: number; order: Order }>(
      `/api/cash/orders/${orderId}/pay`,
      { payments },
      { 'Idempotency-Key': key },
    );
  }
  payments(orderId: string) {
    return this.get<{ payments: Payment[] }>(`/api/cash/orders/${orderId}/payments`);
  }
  voidPayment(paymentId: string, reason: string, pin: string | null) {
    return this.post<Order>(`/api/cash/payments/${paymentId}/void`, { reason, pin });
  }

  // Domicilios
  deliveries() {
    return this.get<{ deliveries: Delivery[] }>('/api/cash/deliveries');
  }
  customer(phone: string) {
    return firstValueFrom(
      this.http.get<{
        found: boolean;
        name: string | null;
        address: string | null;
        reference: string | null;
      }>('/api/cash/deliveries/customer', { params: { phone } }),
    );
  }
  dispatch(orderId: string, riderName: string) {
    return this.post(`/api/cash/deliveries/${orderId}/dispatch`, { riderName });
  }
  delivered(orderId: string) {
    return this.post(`/api/cash/deliveries/${orderId}/delivered`);
  }

  // Administración
  shifts() {
    return this.get<{ shifts: ShiftSummary[] }>('/api/cash-admin/shifts');
  }
  report(shiftId: string) {
    return this.get<ShiftReport>(`/api/cash-admin/shifts/${shiftId}/report`);
  }
  approve(shiftId: string, notes: string | null) {
    return this.post(`/api/cash-admin/shifts/${shiftId}/approve`, { notes });
  }
  setPin(pin: string) {
    return firstValueFrom(this.http.put('/api/cash-admin/pin', { pin }));
  }
}

/** Billetes y monedas de Colombia, del más alto al más bajo (conteo del cierre). */
export const DENOMINATIONS = [
  100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000, 500, 200, 100, 50,
] as const;

/** Billetes rápidos para «con cuánto paga»: el exacto y los siguientes billetes redondos. */
export function quickBills(amount: number): number[] {
  const out = new Set<number>([amount]);
  for (const step of [5_000, 10_000, 20_000, 50_000, 100_000]) {
    const up = Math.ceil(amount / step) * step;
    if (up > amount) out.add(up);
  }
  return [...out].sort((a, b) => a - b).slice(0, 5);
}

/** Divide un total en partes enteras que suman exacto (los pesos sobrantes van primero). */
export function splitEqual(total: number, parts: number): number[] {
  const base = Math.floor(total / parts);
  const rest = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < rest ? 1 : 0));
}

/** Propina sugerida en pesos, redondeada a $100. */
export function suggestedTip(amount: number, bp: number): number {
  return Math.round((amount * bp) / 10_000 / 100) * 100;
}
