import { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorBody } from './types';

export interface ApiError {
  status: number;
  code: string;
  message: string;
  /** Mensajes por campo cuando la API rechazó los datos (400). */
  fieldErrors: Record<string, string>;
}

const OFFLINE =
  'No hay conexión con el servidor. Revisa el WiFi o que la API esté encendida, e intenta de nuevo.';
const UNKNOWN = 'Algo salió mal. Intenta de nuevo; si sigue pasando, avisa al administrador.';

/** Cualquier error de una llamada a la API, en un mensaje para la persona (español sencillo). */
export function toApiError(error: unknown): ApiError {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0)
      return { status: 0, code: 'SIN_CONEXION', message: OFFLINE, fieldErrors: {} };
    const body = error.error as Partial<ApiErrorBody> | null;
    if (body && typeof body.message === 'string' && typeof body.code === 'string') {
      return {
        status: error.status,
        code: body.code,
        message: body.message,
        fieldErrors: fieldErrorsOf(body.details),
      };
    }
    return { status: error.status, code: 'ERROR', message: UNKNOWN, fieldErrors: {} };
  }
  return { status: -1, code: 'ERROR', message: UNKNOWN, fieldErrors: {} };
}

/** Los 400 de validación traen "campo: mensaje" (o issues con `path` y `message`); se agrupan por campo. */
export function fieldErrorsOf(details: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const list = Array.isArray(details) ? details : [];
  for (const d of list) {
    if (typeof d === 'string') {
      const m = /^([\w.]+): (.+)$/.exec(d);
      if (m) out[m[1]!] ??= m[2]!;
      else out[''] ??= d;
    } else if (d && typeof d === 'object' && 'message' in d) {
      const path = (d as { path?: unknown }).path;
      const key = Array.isArray(path)
        ? path
            .map((p) =>
              typeof p === 'object' && p !== null && 'key' in p
                ? String((p as { key: unknown }).key)
                : String(p),
            )
            .join('.')
        : '';
      out[key] ??= String((d as { message: unknown }).message);
    }
  }
  return out;
}
