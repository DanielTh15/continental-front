import type { DisplayRole, SessionResponse, SessionView } from '../api/types';

/** Sesión de prueba para las pruebas de la web. */
export function fakeSession(
  role: DisplayRole = 'ADMIN',
  overrides: Partial<SessionView> = {},
): SessionView {
  return {
    user: { id: 'u1', username: 'ana', fullName: 'Ana Admin', role, mustChangePassword: false },
    tenant: role === 'SUPER_ADMIN' ? null : { id: 't1', name: 'FAST FOOD DEMO', active: true },
    support: null,
    theme: { preset: 'indigo', defaultMode: 'system', customColor: null, version: 1 },
    ...overrides,
  };
}

export function fakeSessionResponse(
  role: DisplayRole = 'ADMIN',
  overrides: Partial<SessionView> = {},
  token = 'tok-1',
): SessionResponse {
  return { accessToken: token, expiresIn: 900, session: fakeSession(role, overrides) };
}
