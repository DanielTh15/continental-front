/**
 * Domicilios por link (experimental), lo mínimo que carga la carta: cómo entró el cliente y los
 * ajustes del restaurante. Las pantallas y el envío están en `delivery.ts` (se cargan aparte).
 */

export type Modo = 'mesa' | 'domicilio';
export interface DeliveryZone {
  name: string;
  feeCop: number;
}

/** Lo que responde GET /api/public/carta/:code/domicilios. */
export interface DeliveryInfo {
  enabled: boolean;
  whatsapp: string | null;
  feeCop: number;
  minOrderCop: number;
  zones: DeliveryZone[];
}

/**
 * Cómo entró el cliente: «?mesa=código» o «?modo=mesa» es el QR del restaurante; «?domicilio» o
 * «?modo=domicilio» es el link de domicilios. Sin nada, se le pregunta (null).
 */
export function modoFromSearch(search: string): Modo | null {
  const q = new URLSearchParams(search);
  const modo = q.get('modo')?.trim().toLowerCase();
  if (modo === 'domicilio' || q.has('domicilio') || q.has('domicilios')) return 'domicilio';
  if (modo === 'mesa' || q.has('mesa')) return 'mesa';
  return null;
}

/** GET /api/public/carta/:code/domicilios (null si no responde: la carta sigue como siempre). */
export async function loadDeliveryInfo(
  code: string,
  fetchFn: typeof fetch = (...a) => fetch(...a),
): Promise<DeliveryInfo | null> {
  try {
    const res = await fetchFn(`/api/public/carta/${encodeURIComponent(code)}/domicilios`, {
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    const info = (await res.json()) as DeliveryInfo;
    return info && typeof info.enabled === 'boolean' ? info : null;
  } catch {
    return null;
  }
}

/** Encendido y con WhatsApp configurado. */
export const deliveryOn = (info: DeliveryInfo | null) => !!info?.enabled && !!info.whatsapp;

// ---- Reservas (experimental) ------------------------------------------------------------------

/** «?reserva» o «?modo=reserva»: el link abre directo la pantalla de reservas. */
export function wantsReserva(search: string): boolean {
  const q = new URLSearchParams(search);
  return q.has('reserva') || q.has('reservas') || q.get('modo')?.trim().toLowerCase() === 'reserva';
}

/** GET /api/public/carta/:code/reservas: si el restaurante recibe reservas desde la carta. */
export async function loadReservationsOn(
  code: string,
  fetchFn: typeof fetch = (...a) => fetch(...a),
): Promise<boolean> {
  try {
    const res = await fetchFn(`/api/public/carta/${encodeURIComponent(code)}/reservas`, {
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return false;
    const info = (await res.json()) as { enabled?: unknown } | null;
    return info?.enabled === true;
  } catch {
    return false;
  }
}
