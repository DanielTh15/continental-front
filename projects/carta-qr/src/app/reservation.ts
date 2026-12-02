/**
 * Reservas desde la carta (experimental): lo que responde la API y cálculos sin pantalla. Se
 * carga aparte, solo cuando el cliente abre «Reservar una mesa».
 */

export interface ReservationSettings {
  enabled: boolean;
  minAdvanceMin: number;
  durationMin: number;
  maxDays: number;
  openTime: string;
  closeTime: string;
  /** Días con reservas: 0 (domingo) a 6 (sábado). */
  days: string;
  slotMin: number;
  maxParty: number;
  arriveBeforeMin: number;
}

export interface Slot {
  time: string;
  tables: number;
}

export interface SlotsResponse {
  date: string;
  closedReason: string | null;
  slots: Slot[];
}

export interface FreeTable {
  id: string;
  label: string;
  seats: number;
  zone: string;
}

export type ReservationStatus =
  'PENDIENTE' | 'CONFIRMADA' | 'LLEGO' | 'CANCELADA' | 'NO_VINO' | 'LIBERADA';

export interface Reservation {
  id: string;
  number: number;
  status: ReservationStatus;
  customerName: string;
  people: number;
  table: string;
  date: string;
  time: string;
  startsAt: string;
  endsAt: string;
  arriveBy: string;
}

export interface DayChip {
  date: string;
  /** «Hoy», «Mañana» o «Vie 26». */
  label: string;
  /** «dic» (mes corto) para leer la fecha completa. */
  month: string;
  open: boolean;
}

const WEEK = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Fecha de hoy en Colombia (UTC-5, sin cambio de hora). */
export function bogotaToday(now: number): string {
  return new Date(now - 5 * 3_600_000).toISOString().slice(0, 10);
}

/** Los próximos días para elegir (hasta `count`, sin pasar del máximo de anticipación). */
export function dayChips(now: number, s: ReservationSettings, count = 14): DayChip[] {
  const today = bogotaToday(now);
  const out: DayChip[] = [];
  const n = Math.min(count, s.maxDays + 1);
  for (let i = 0; i < n; i++) {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const date = d.toISOString().slice(0, 10);
    out.push({
      date,
      label: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : `${WEEK[d.getUTCDay()]} ${d.getUTCDate()}`,
      month: MONTHS[d.getUTCMonth()]!,
      open: s.days.includes(String(d.getUTCDay())),
    });
  }
  return out;
}

/** «19:30» → «7:30 p. m.» como se dice en Colombia. */
export function hour12(time: string): string {
  const [h, m] = time.split(':').map(Number) as [number, number];
  const suffix = h < 12 ? 'a. m.' : 'p. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** La hora de Colombia de un instante ISO: «18:45». */
export function bogotaTime(iso: string): string {
  return new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(11, 16);
}

/** «2026-12-24» → «jueves 24 de diciembre». */
export function longDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const months = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} de ${months[d.getUTCMonth()]}`;
}

export const STATUS_TEXT: Record<ReservationStatus, string> = {
  PENDIENTE: 'Recibida: el restaurante la confirma pronto',
  CONFIRMADA: 'Confirmada',
  LLEGO: 'Ya llegaste',
  CANCELADA: 'Cancelada',
  NO_VINO: 'No llegaste',
  LIBERADA: 'Liberada: no llegaste a tiempo',
};

export async function call<T>(fetchFn: typeof fetch, url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(url, {
      ...init,
      headers: { accept: 'application/json', 'content-type': 'application/json' },
    });
  } catch {
    throw new Error('No hay conexión. Revisa el internet e inténtalo de nuevo.');
  }
  const body = (await res.json().catch(() => null)) as (T & { message?: unknown }) | null;
  if (!res.ok) {
    const m = body?.message;
    throw new Error(
      typeof m === 'string'
        ? m
        : Array.isArray(m) && typeof m[0] === 'string'
          ? m[0]
          : 'Algo salió mal. Inténtalo de nuevo o escríbenos por WhatsApp.',
    );
  }
  return body as T;
}
