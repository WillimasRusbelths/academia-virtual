import { expect, test } from 'vitest';
import { createClassSocketTickets } from './socket-tickets.js';
import type { SessionActor } from '../../authorization/public/session.js';

const actor: SessionActor = { userId: 'user', sessionId: 'session', authVersion: 1n, role: 'STUDENT' };
const at = 1_800_000_000_123456n;
test('256-bit random URL-safe secrets, microsecond thirty-second expiry, atomic single consumption', async () => {
  const store = createClassSocketTickets(), one = store.issue(actor, 'class', at), two = store.issue(actor, 'class', at);
  expect(one.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/); expect(two.ticket).not.toBe(one.ticket);
  expect(one.expiresAt).toBe('2027-01-15T08:00:30.123456Z');
  const results = await Promise.all([Promise.resolve().then(() => store.consume(one.ticket, actor, 'class', at)),
    Promise.resolve().then(() => store.consume(one.ticket, actor, 'class', at))]);
  expect(results).toEqual([true, false]);
});
test.each(['userId','sessionId','authVersion','classId'])('binding rejects changed %s and burns the attempt', field => {
  const store = createClassSocketTickets(), issued = store.issue(actor, 'class', at);
  const changed = { ...actor, ...(field === 'authVersion' ? { authVersion: 2n } : field === 'classId' ? {} : { [field]: 'other' }) };
  expect(store.consume(issued.ticket, changed, field === 'classId' ? 'other' : 'class', at)).toBe(false);
  expect(store.consume(issued.ticket, actor, 'class', at)).toBe(false);
});
test('exact expiry, monotonic expiry and restart invalidate tickets', () => {
  let monotonic = 0n; const store = createClassSocketTickets(() => monotonic);
  const one = store.issue(actor, 'class', at);
  expect(store.consume(one.ticket, actor, 'class', at + 30_000_000n)).toBe(false);
  const two = store.issue(actor, 'class', at + 30_000_000n); monotonic = 30_000_000_000n;
  expect(store.consume(two.ticket, actor, 'class', at + 30_000_000n)).toBe(false);
  const three = store.issue(actor, 'class', at + 30_000_000n);
  expect(createClassSocketTickets().consume(three.ticket, actor, 'class', at + 30_000_000n)).toBe(false);
});
test('four pending per session; consumption/expiry release space; other sessions have separate pending limits', () => {
  const store = createClassSocketTickets(); const tickets = Array.from({ length: 4 }, () => store.issue(actor, 'class', at));
  expect(() => store.issue(actor, 'other-class', at)).toThrow(expect.objectContaining({ code: 'RATE_LIMITED', retryAfterSeconds: 30 }));
  expect(store.issue({ ...actor, sessionId: 'sibling' }, 'class', at)).toBeDefined();
  expect(store.consume(tickets[0].ticket, actor, 'class', at)).toBe(true); store.issue(actor, 'class', at);
  expect(store.issue(actor, 'class', at + 30_000_000n)).toBeDefined();
});
test('3000 process entries is a hard admission limit; expiry frees them', () => {
  const store = createClassSocketTickets();
  for (let i = 0; i < 3000; i++) store.issue({ ...actor, sessionId: String(i) }, 'class', at);
  expect(() => store.issue(actor, 'class', at)).toThrow(expect.objectContaining({ code: 'RATE_LIMITED' }));
  expect(store.issue(actor, 'class', at + 30_000_000n)).toBeDefined();
});
test('clock regression burns the affected ticket and fails closed; malformed secrets cannot consume another entry', () => {
  const store = createClassSocketTickets(), one = store.issue(actor, 'class', at);
  for (const secret of [null, {}, '', 'a'.repeat(10000), one.ticket + '=']) expect(store.consume(secret, actor, 'class', at)).toBe(false);
  expect(() => store.consume(one.ticket, actor, 'class', at - 1n)).toThrow(expect.objectContaining({ code: 'TEMPORARILY_UNAVAILABLE' }));
  expect(store.consume(one.ticket, actor, 'class', at)).toBe(false);
});
test('independent transaction decisions can finish out of order without invalidating other sessions', () => {
  const store = createClassSocketTickets(), newer = store.issue(actor, 'class', at + 1n);
  const older = store.issue({ ...actor, sessionId: 'other-session' }, 'class', at);
  expect(store.consume(newer.ticket, actor, 'class', at + 1n)).toBe(true);
  expect(store.consume(older.ticket, { ...actor, sessionId: 'other-session' }, 'class', at + 1n)).toBe(true);
});
