import type { Pool, PoolClient } from 'pg';
import { randomInt } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { canUseSession, type AccountAccess, type SessionAccess } from '../domain/access.js';
import { accessSecrets } from './credentials.js';
import { AuthorizationFailure, SessionStoreUnavailable, permits, type Permission,
  type SessionActor, type SessionRepository } from '../../authorization/public/session.js';

interface Row {
  actor: SessionActor;
  account: AccountAccess;
  session: SessionAccess;
  now: Date;
}

class TransientSessionFailure extends SessionStoreUnavailable {
  constructor(){super(true);}
}
function transient(error: unknown): boolean {
  return error instanceof TransientSessionFailure || (typeof error === 'object' && error !== null
    && 'code' in error && ['40001', '40P01'].includes(String(error.code)));
}

const snapshot = `SELECT json_build_object('sessionId', s.id, 'userId', u.id,
  'authVersion', s."authVersion"::text, 'role', u.role) AS actor,
  json_build_object('status', u.status, 'emailCanonical', u."emailCanonical",
    'emailVerifiedAt', u."emailVerifiedAt", 'mustSetPassword', u."mustSetPassword",
    'passwordHash', u."passwordHash", 'authVersion', u."authVersion"::text,
    'createdAt', u."createdAt") AS account,
  json_build_object('authVersion', s."authVersion"::text, 'createdAt', s."createdAt",
    'lastAcceptedAt', s."lastAcceptedAt", 'absoluteExpiresAt', s."absoluteExpiresAt",
    'revokedAt', s."revokedAt") AS session, clock_timestamp() AS now
  FROM "Session" s JOIN "User" u ON u.id = s."userId"`;

function eligible(row: Row | undefined): SessionActor | null {
  if (!row) return null;
  const account = { ...row.account, authVersion: BigInt(row.account.authVersion),
    createdAt: new Date(row.account.createdAt),
    emailVerifiedAt: row.account.emailVerifiedAt === null ? null : new Date(row.account.emailVerifiedAt) };
  const session = { ...row.session, authVersion: BigInt(row.session.authVersion),
    createdAt: new Date(row.session.createdAt), lastAcceptedAt: new Date(row.session.lastAcceptedAt),
    absoluteExpiresAt: new Date(row.session.absoluteExpiresAt),
    revokedAt: row.session.revokedAt === null ? null : new Date(row.session.revokedAt) };
  return canUseSession(account, session, row.now)
    ? { ...row.actor, authVersion: BigInt(row.actor.authVersion) } : null;
}

function assertCurrent(row: Row | undefined, actor: SessionActor, permission: Permission): void {
  const current = eligible(row);
  if (!current || current.authVersion !== actor.authVersion) throw new AuthorizationFailure('AUTH_REQUIRED');
  if (current.role !== actor.role || !permits(current.role, permission)) throw new AuthorizationFailure('FORBIDDEN');
}

/** Bloqueo de cuenta/sesión de una revalidación. Nunca KEY SHARE. */
export type SessionLockMode = 'UPDATE' | 'SHARE';

export interface SessionStoreOptions {
  /** Ventana en ms durante la que una actividad reciente no se reescribe. 0 = renovar siempre. */
  readonly activityRefreshMs?: number;
}

/** Sin caché: cada operación consulta la base primaria y la cuenta vigente. */
export class PostgresSessionStore implements SessionRepository {
  private readonly activityRefreshMs: number;
  constructor(private readonly pool: Pool, options: SessionStoreOptions = {}) {
    const refresh = options.activityRefreshMs ?? 0;
    if (!Number.isInteger(refresh) || refresh < 0) throw new Error('activityRefreshMs inválido.');
    this.activityRefreshMs = refresh;
  }

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      let client: PoolClient | undefined;
      try {
        client = await this.pool.connect();
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        if (client) await client.query('ROLLBACK').catch(() => undefined);
        if (error instanceof AuthorizationFailure) throw error;
        if (attempt >= 2 || !transient(error)) throw new SessionStoreUnavailable();
      } finally { client?.release(); }
      await pause(randomInt(5, 26));
    }
  }

  async lookup(secret: string): Promise<SessionActor | null> {
    const digest = accessSecrets.digest(secret);
    if (!digest) return null;
    try {
      const result = await this.pool.query<Row>(`${snapshot} WHERE s."tokenHash" = $1`, [Buffer.from(digest)]);
      return eligible(result.rows[0]);
    } catch { throw new SessionStoreUnavailable(); }
  }

  /** Usar dentro de la transacción de la mutación, tras gobierno/usuarios en orden UUID.
   * Mantiene bloqueados actor y sesión hasta commit; no renueva actividad por sí mismo. */
  async revalidateInTransaction(client: PoolClient, actor: SessionActor, permission: Permission): Promise<void> {
    try {
      // SAVEPOINT falla fuera de BEGIN: los bloqueos no pueden liberarse antes de la escritura.
      await client.query('SAVEPOINT identity_authorization');
      await this.lockedSnapshot(client, actor, permission);
      await client.query('RELEASE SAVEPOINT identity_authorization');
    } catch (error) {
      if (error instanceof AuthorizationFailure) throw error;
      if (transient(error)) throw new TransientSessionFailure();
      throw new SessionStoreUnavailable();
    }
  }

  /** Apertura para quien, dentro de su propio BEGIN, YA bloqueó FOR UPDATE la cuenta del
   * actor (lockAccounts, orden UUID): bloquea la sesión y lee la instantánea en una sola
   * sentencia. Mismo orden cuenta → sesión y mismas reglas que revalidateInTransaction;
   * en READ COMMITTED, si la sesión cambió mientras se esperaba el bloqueo, PostgreSQL
   * reevalúa la fila vigente antes de devolverla. `lock` debe ser el mismo modo con el
   * que se bloqueó la cuenta: SHARE solo si la transacción no escribe cuenta ni sesión
   * (la revocación y la renovación de actividad, UPDATE "Session", siguen esperándola). */
  async revalidateLockedAccount(client: PoolClient, actor: SessionActor, permission: Permission,
    lock: SessionLockMode = 'UPDATE'): Promise<void> {
    if (lock !== 'UPDATE' && lock !== 'SHARE') throw new SessionStoreUnavailable();
    try {
      const result = await client.query<Row>(`${snapshot} WHERE s.id = $1 AND u.id = $2 FOR ${lock} OF s`,
        [actor.sessionId, actor.userId]);
      assertCurrent(result.rows[0], actor, permission);
    } catch (error) {
      if (error instanceof AuthorizationFailure) throw error;
      if (transient(error)) throw new TransientSessionFailure();
      throw new SessionStoreUnavailable();
    }
  }

  /** Reconfirmación al cierre de una transacción que YA revalidó (y bloqueó) a este
   * actor con revalidateInTransaction o revalidateLockedAccount: cuenta y sesión siguen bloqueadas FOR UPDATE hasta commit, así que
   * nadie pudo cambiarlas; solo el tiempo (inactividad, vencimiento absoluto) pudo
   * invalidarlas. Basta releer la instantánea, sin SAVEPOINT ni volver a bloquear. */
  async reconfirmInTransaction(client: PoolClient, actor: SessionActor, permission: Permission): Promise<void> {
    try {
      const result = await client.query<Row>(`${snapshot} WHERE s.id = $1 AND u.id = $2`, [actor.sessionId, actor.userId]);
      assertCurrent(result.rows[0], actor, permission);
    } catch (error) {
      if (error instanceof AuthorizationFailure) throw error;
      if (transient(error)) throw new TransientSessionFailure();
      throw new SessionStoreUnavailable();
    }
  }

  /** Igual que revalidateInTransaction para varios actores en la misma transacción:
   * bloquea cuentas y sesiones en orden UUID (cuenta antes que sesión, como el camino
   * individual) y evalúa cada actor con las mismas reglas. Devuelve un booleano por
   * actor en el mismo orden; una denegación no aborta a los demás. `lock` como en
   * revalidateLockedAccount: SHARE solo si la transacción no escribe cuentas ni sesiones. */
  async revalidateManyInTransaction(client: PoolClient, actors: readonly SessionActor[],
    permissions: readonly Permission[], lock: SessionLockMode = 'UPDATE'): Promise<readonly boolean[]> {
    if (actors.length !== permissions.length || lock !== 'UPDATE' && lock !== 'SHARE') throw new SessionStoreUnavailable();
    if (!actors.length) return [];
    try {
      await client.query('SAVEPOINT identity_authorization_many');
      const users = [...new Set(actors.map(a => a.userId))].sort(), sessions = [...new Set(actors.map(a => a.sessionId))].sort();
      await client.query(`SELECT id FROM "User" WHERE id=ANY($1::uuid[]) ORDER BY id FOR ${lock}`, [users]);
      await client.query(`SELECT id FROM "Session" WHERE id=ANY($1::uuid[]) ORDER BY id FOR ${lock}`, [sessions]);
      const rows = new Map((await client.query<Row>(`${snapshot} WHERE s.id=ANY($1::uuid[])`, [sessions])).rows
        .map(row => [row.actor.sessionId, row]));
      await client.query('RELEASE SAVEPOINT identity_authorization_many');
      return actors.map((actor, i) => {
        const row = rows.get(actor.sessionId), current = eligible(row);
        return !!current && current.userId === actor.userId && current.authVersion === actor.authVersion
          && current.role === actor.role && permits(current.role, permissions[i]);
      });
    } catch (error) {
      if (transient(error)) throw new TransientSessionFailure();
      throw new SessionStoreUnavailable();
    }
  }

  /** Solo desde BEGIN propio o la guarda transaccional pública. El snapshot se toma
   * después de ambos bloqueos: ninguna mutación puede cambiarlo antes del commit. */
  private async lockedSnapshot(client: PoolClient, actor: SessionActor, permission: Permission): Promise<Row> {
    await client.query('SELECT id FROM "User" WHERE id = $1 FOR UPDATE', [actor.userId]);
    await client.query('SELECT id FROM "Session" WHERE id = $1 AND "userId" = $2 FOR UPDATE',
      [actor.sessionId, actor.userId]);
    const result = await client.query<Row>(`${snapshot} WHERE s.id = $1 AND u.id = $2`,
      [actor.sessionId, actor.userId]);
    const row = result.rows[0];
    assertCurrent(row, actor, permission);
    return row!;
  }

  /** Vía rápida sin bloqueos ni escritura: la sesión sigue válida con la misma versión y
   * rol, y su actividad es más reciente que la ventana. La lectura es una sola sentencia
   * confirmada; una revocación posterior equivale a una revocación tras aceptar.
   * La inactividad puede vencer como mucho `activityRefreshMs` antes, nunca después. */
  private async recentlyAccepted(actor: SessionActor): Promise<boolean | undefined> {
    const result = await this.pool.query<Row>(`${snapshot} WHERE s.id = $1 AND u.id = $2`,
      [actor.sessionId, actor.userId]);
    const row = result.rows[0], current = eligible(row);
    if (!current || current.authVersion !== actor.authVersion
      || current.role !== actor.role || !permits(current.role, 'profile:read')) return false;
    const age = new Date(row!.now).getTime() - new Date(row!.session.lastAcceptedAt).getTime();
    return age >= 0 && age < this.activityRefreshMs ? true : undefined;
  }

  async accept(actor: SessionActor): Promise<boolean> {
    if (this.activityRefreshMs > 0) {
      let recent: boolean | undefined;
      try { recent = await this.recentlyAccepted(actor); } catch { throw new SessionStoreUnavailable(); }
      if (recent !== undefined) return recent;
    }
    try {
      await this.transaction(async (client) => {
        const row = await this.lockedSnapshot(client, actor, 'profile:read');
        // El instante validado bajo bloqueo evita cruzar la caducidad entre dos sentencias.
        await client.query(`UPDATE "Session" SET "lastAcceptedAt" = GREATEST("lastAcceptedAt", $2)
          WHERE id = $1 AND "revokedAt" IS NULL`, [actor.sessionId, row.now]);
      });
      return true;
    } catch (error) {
      if (error instanceof AuthorizationFailure) return false;
      throw new SessionStoreUnavailable();
    }
  }

  async revoke(secret: string): Promise<void> {
    const digest = accessSecrets.digest(secret);
    if (!digest) return;
    await this.transaction(async (client) => {
      const result = await client.query<{ userId: string }>(
        'SELECT "userId" FROM "Session" WHERE "tokenHash" = $1', [Buffer.from(digest)]);
      if (result.rows[0]) {
        await client.query('SELECT id FROM "User" WHERE id = $1 FOR UPDATE', [result.rows[0].userId]);
        await client.query(`UPDATE "Session" SET "revokedAt" = clock_timestamp()
          WHERE "tokenHash" = $1 AND "revokedAt" IS NULL`, [Buffer.from(digest)]);
      }
    });
  }
}
