/** Respuestas de la API que usa la página de estado (Fase 0). */
export interface HealthResponse {
  status: 'ok';
}

export interface ReadyResponse {
  status: 'ok' | 'error' | 'shutting_down';
  info?: Record<string, { status: 'up' | 'down' }>;
  error?: Record<string, { status: 'up' | 'down' }>;
}

/** Todas las llamadas van a /api/...; en desarrollo el proxy de `ng serve` las lleva a la API (puerto 3000). */
export const API_BASE = '/api';
