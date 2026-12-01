import { createHash, randomBytes } from 'node:crypto';
import type { SessionActor } from '../../authorization/public/session.js';
import { ClassError } from '../public/errors.js';

const TTL = 30_000_000n;
type Entry = { userId: string; sessionId: string; authVersion: bigint; classId: string;
  issuedAt: bigint; expiresAt: bigint; monotonicExpiry: bigint };
const digest = (secret: string) => createHash('sha256').update(secret).digest('hex');
const utc = (at: bigint) => new Date(Number(at / 1_000_000n) * 1000).toISOString()
  .replace(/\.\d{3}Z$/, `.${(at % 1_000_000n).toString().padStart(6, '0')}Z`);

/** Process-local, hash-only, bounded. Consumption has no await between lookup
 * and deletion. The gateway must revalidate current authority independently.
 * A monotonic deadline also expires entries when the database clock stalls. */
export function createClassSocketTickets(monotonic = () => process.hrtime.bigint()) {
  const entries = new Map<string, Entry>();
  function prune(at: bigint) {
    const now = monotonic();
    for (const [hash, entry] of entries) if (at >= entry.expiresAt || now >= entry.monotonicExpiry) entries.delete(hash);
    return now;
  }
  return Object.freeze({
    issue(actor: SessionActor, classId: string, at: bigint) {
      const now = prune(at);
      if (entries.size >= 3000 || [...entries.values()].filter(e => e.sessionId === actor.sessionId).length >= 4)
        throw new ClassError('RATE_LIMITED', undefined, 30);
      const ticket = randomBytes(32).toString('base64url'), expiresAt = at + TTL;
      entries.set(digest(ticket), { userId: actor.userId, sessionId: actor.sessionId, authVersion: actor.authVersion,
        classId, issuedAt: at, expiresAt, monotonicExpiry: now + TTL * 1000n });
      return Object.freeze({ ticket, expiresAt: utc(expiresAt) });
    },
    consume(ticket: unknown, actor: SessionActor, classId: string, at: bigint): boolean {
      prune(at);
      if (typeof ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(ticket)) return false;
      const hash = digest(ticket), entry = entries.get(hash);
      entries.delete(hash);
      // Decisions from independent transactions may complete out of order.
      // Check regression against this ticket, never against another actor.
      if (entry && at < entry.issuedAt) throw new ClassError('TEMPORARILY_UNAVAILABLE');
      return !!entry && at >= entry.issuedAt && entry.userId === actor.userId && entry.sessionId === actor.sessionId
        && entry.authVersion === actor.authVersion && entry.classId === classId;
    },
  });
}
