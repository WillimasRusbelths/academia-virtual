import type { Role } from '../../users/public/account.js';
import type { Permission } from '../domain/permissions.js';
export { permits, type Permission } from '../domain/permissions.js';
export const ACCESS_POLICY='academia.access-policy';
/** Closed alternative for shared manager routes; resource authority is checked again in the transaction. */
export const MATERIALS_MANAGEMENT_POLICY = Object.freeze(['materials:manage-all', 'materials:manage-own'] as const);
export const MATERIALS_READ_POLICY = Object.freeze([...MATERIALS_MANAGEMENT_POLICY, 'materials:read-enrolled'] as const);
export const CLASSES_MANAGEMENT_POLICY = Object.freeze(['classes:manage-all', 'classes:manage-own'] as const);
export const CLASSES_PARTICIPATION_POLICY = Object.freeze([...CLASSES_MANAGEMENT_POLICY, 'classes:participate-enrolled'] as const);
export type SessionPermission = Permission | typeof MATERIALS_MANAGEMENT_POLICY | typeof MATERIALS_READ_POLICY
  | typeof CLASSES_MANAGEMENT_POLICY | typeof CLASSES_PARTICIPATION_POLICY;

/** Only server route metadata may select passive activity. Never URL, headers,
 * query flags or a socket heartbeat. This does not waive authorization. */
export function passiveClassesRequest(method: string, routeTemplate: unknown): boolean {
  if (typeof routeTemplate !== 'string') return false;
  const route = routeTemplate.replace(/^\/api\/v1(?=\/)/, '');
  return method === 'GET' && ['/classes/sessions/:classId/changes', '/classes/sessions/:classId/video'].includes(route)
    || method === 'POST' && route === '/classes/sessions/:classId/socket-tickets';
}

/** Datos internos de autorización, nunca una vista pública ni una credencial del cliente. */
export interface SessionActor {
  readonly sessionId: string;
  readonly userId: string;
  readonly authVersion: bigint;
  readonly role: Role;
}

export interface SessionRepository {
  lookup(secret: string): Promise<SessionActor | null>;
  accept(actor: SessionActor): Promise<boolean>;
  revoke(secret: string): Promise<void>;
}

export class AuthorizationFailure extends Error {
  readonly #deniedActorId?: string;
  constructor(readonly code: 'AUTH_REQUIRED' | 'FORBIDDEN', deniedActorId?: string) {
    super(code === 'AUTH_REQUIRED' ? 'Debes iniciar sesión.' : 'Acceso no permitido.');
    // Verified identity for private denial attribution, never an authorized
    // request actor or a serializable session/credential on the error.
    if (code === 'FORBIDDEN' && typeof deniedActorId === 'string'
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deniedActorId)) this.#deniedActorId = deniedActorId.toLowerCase();
  }
  get deniedActorId(): string | undefined { return this.#deniedActorId; }
}

export class SessionStoreUnavailable extends Error {
  readonly code = 'TEMPORARILY_UNAVAILABLE';
  constructor(readonly transactionAborted=false) { super('Servicio temporalmente no disponible.'); }
}
