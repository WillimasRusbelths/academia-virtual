import { afterAll, beforeAll, expect, test } from 'vitest';
import { classesChatFixture, type ClassesChatFixture } from '../support/classes-chat-fixture.js';
let fixture: ClassesChatFixture;
beforeAll(async () => { fixture = await classesChatFixture('socket'); }, 120000);
afterAll(async () => { await fixture?.cleanup(); });
const route = (id = fixture.f.live.id) => `/sessions/${id}/socket-tickets`;
const activity = async () => (await fixture.f.pool.query('SELECT "lastAcceptedAt"::text,"absoluteExpiresAt"::text FROM "Session" WHERE id=$1', [fixture.f.student.sessionId])).rows[0];
test('real authorized endpoint returns closed no-store ticket and never accepts session activity', async () => {
  const before = await activity(), response = await fixture.request('POST', route(), {});
  expect(response.status).toBe(200); expect(response.headers.get('cache-control')).toContain('no-store');
  const body = await response.json(); expect(Object.keys(body)).toEqual(['data']);
  expect(Object.keys(body.data).sort()).toEqual(['expiresAt', 'ticket']); expect(body.data.ticket).toMatch(/^[\w-]{43}$/);
  const expected = fixture.f.confirmedAt + 1n + 30_000_000n;
  const parts = /^(.*)\.(\d{6})Z$/.exec(body.data.expiresAt)!;
  expect(BigInt(Date.parse(parts[1] + 'Z')) * 1000n + BigInt(parts[2])).toBe(expected);
  expect(await activity()).toEqual(before);
});
test('closed body/query, current enrollment, teacher assignment, class state and request origin are enforced', async () => {
  const cases: Array<[string, unknown, string, number]> = [
    [route(), { role: 'ADMIN' }, fixture.f.student.secret, 400],
    [route() + '?ticket=client', {}, fixture.f.student.secret, 400],
    [route(), {}, fixture.f.unEnrolledStudent.secret, 404],
    [route(), {}, fixture.f.otherTeacher.secret, 404],
    [route(fixture.f.prepared.id), {}, fixture.f.admin.secret, 404],
  ];
  for (const [path, body, secret, status] of cases) {
    const response = await fixture.request('POST', path, body, secret); expect(response.status).toBe(status); await response.body?.cancel();
  }
  const denied = await fixture.request('POST', route(), {}, fixture.f.student.secret, { origin: 'https://foreign.example.invalid' });
  expect(denied.status).toBe(403); await denied.body?.cancel();
});
test('JSON remains bounded at 16 KiB; missing/revoked identity cannot issue', async () => {
  const oversized = await fixture.request('POST', route(), { text: 'x'.repeat(17000) });
  expect(oversized.status).toBe(413); await oversized.body?.cancel();
  for (const secret of ['', fixture.f.revokedStudent.secret]) {
    const response = await fixture.request('POST', route(), {}, secret); expect(response.status).toBe(401); await response.body?.cancel();
  }
});
test('per-session pending limit is shared across HTTP requests and returns bounded retry', async () => {
  for (let i = 0; i < 3; i++) { const r = await fixture.request('POST', route(), {}); expect(r.status).toBe(200); await r.body?.cancel(); }
  const limited = await fixture.request('POST', route(), {}); expect(limited.status).toBe(429);
  expect(limited.headers.get('retry-after')).toBe('30'); expect((await limited.json()).error.code).toBe('RATE_LIMITED');
});
test('finished history can issue; cancelled group cannot issue even for an administrator', async () => {
  const r = await fixture.request('POST', route(fixture.f.finished.id), {}, fixture.f.admin.secret);
  expect(r.status).toBe(200); await r.body?.cancel();
  const denied = await fixture.request('POST', route(fixture.f.cancelledGroupLive.id), {}, fixture.f.admin.secret); expect(denied.status).toBe(404); await denied.body?.cancel();
});
