import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { classesTemporalFixture, type ClassesTemporalFixture } from '../support/classes-temporal.js';
import { financialFingerprint } from '../support/enrollment-maintenance.js';
import { createClassesFoundation } from '../../src/app.module.js';
import { PostgresSessionStore } from '../../src/modules/identity/infrastructure/session-store.js';
import type { SessionActor } from '../../src/modules/authorization/public/session.js';
import type { ClassSendInput } from '../../src/modules/classes/public/classes.js';

let f: ClassesTemporalFixture, api: ReturnType<typeof createClassesFoundation>, classId: string, financial: string;
let student: SessionActor, teacher: SessionActor, admin: SessionActor;
const input = (text = 'Pregunta ficticia'): ClassSendInput => ({ commandId: randomUUID(), text });
const permission = (actor: SessionActor) => actor.role === 'ADMIN' ? 'classes:manage-all' as const
  : actor.role === 'TEACHER' ? 'classes:manage-own' as const : 'classes:participate-enrolled' as const;
const send = (value = input(), actor = student, id = classId) => api.run(actor, permission(actor), { kind: 'CLASS', id }, 'CLASS_WRITE', c => c.chat.send(id, value));
const lookup = (id: string, actor = student) => api.run(actor, permission(actor), { kind: 'COMMAND', id }, 'READ', c => c.queries.command(id));
beforeAll(async () => {
  f = await classesTemporalFixture(); await f.set(f.confirmedAt + 1n);
  const sessions = new PostgresSessionStore(f.pool);
  student = (await sessions.lookup(f.student.secret))!; teacher = (await sessions.lookup(f.teacher.secret))!; admin = (await sessions.lookup(f.admin.secret))!;
  api = createClassesFoundation(f.environment, f.pool); financial = await financialFingerprint(f.pool);
}, 120000);
beforeEach(async () => {
  await f.set(f.confirmedAt + 1n);
  await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE "groupId"=$1 AND state='LIVE'`, [f.groupId]);
  classId = (await f.seedClass('LIVE', f.groupId)).id;
});
afterEach(async () => {
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1', [f.groupId, f.teacher.userId]);
  await f.pool.query('UPDATE "Session" SET "revokedAt"=NULL WHERE id=$1', [f.student.sessionId]);
});
afterAll(async () => {
  try { if (f) expect(await financialFingerprint(f.pool)).toBe(financial); } finally { await f?.cleanup(); }
});
async function effects() {
  const counts: number[] = [];
  for (const table of ['ClassMessage', 'ClassChange', 'ClassCommand', 'ClassAuditEvent'])
    counts.push(Number((await f.pool.query(`SELECT count(*)::text AS n FROM "${table}" WHERE "classId"=$1`, [classId])).rows[0].n));
  return counts;
}
async function finish() {
  await f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE id=$1`, [classId]);
}

test('SEND atomically stores message, sequence, reference receipt and audit without changing metadata revision', async () => {
  const value = input('  Pregunta 🎓  '), result = await send(value);
  expect(result.command).toEqual({ id: value.commandId, replayed: false, result: 'APPLIED', appliedRevision: null, appliedEventSeq: '1' });
  expect(result.resource).toMatchObject({ text: 'Pregunta 🎓', hidden: false, messageSeq: '1', viewVersion: '1', author: { id: student.userId, role: 'STUDENT' } });
  expect(Object.keys(result.resource.author).sort()).toEqual(['id', 'name', 'role']);
  expect(result.resource.acceptedAt).toMatch(/\.\d{6}Z$/);
  expect(await effects()).toEqual([1, 1, 1, 1]);
  const row = (await f.pool.query('SELECT revision::text,"lastEventSeq"::text FROM "ClassSession" WHERE id=$1', [classId])).rows[0];
  expect(row).toEqual({ revision: '2', lastEventSeq: '1' });
  for (const table of ['ClassCommand', 'ClassChange', 'ClassAuditEvent']) {
    const json = (await f.pool.query(`SELECT row_to_json(t)::text AS json FROM "${table}" t WHERE "classId"=$1`, [classId])).rows[0].json;
    expect(json).not.toContain('Pregunta'); expect(json).not.toContain('"resource"');
  }
});
test('teacher and administrator use the same scoped SEND and independent author budgets', async () => {
  expect((await send(input(), teacher)).resource.author.role).toBe('TEACHER');
  expect((await send(input(), admin)).resource.author.role).toBe('ADMIN'); expect(await effects()).toEqual([2, 2, 2, 2]);
});
test('same intent replays once and own lookup returns the current projection; another actor cannot recover it', async () => {
  const value = input(), first = await send(value), replay = await send({ ...value, text: '  '+value.text+'  ' });
  expect(replay.resource).toEqual(first.resource); expect(replay.command.replayed).toBe(true);
  expect(await lookup(value.commandId)).toEqual({ result: 'APPLIED', response: replay });
  expect(await lookup(value.commandId, teacher)).toEqual({ result: 'NOT_CONFIRMED' }); expect(await effects()).toEqual([1, 1, 1, 1]);
});
test('same command with changed text or another operation conflicts before new state rules', async () => {
  const value = input(); await send(value); await finish();
  await expect(send({ ...value, text: 'Otra intención' })).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  // Command keys are per actor; a genuine same-actor cross-operation conflicts.
  const managerValue = input();
  const other = (await f.seedClass('PREPARED', f.groupId)).id;
  await api.management.start(teacher, other, { commandId: managerValue.commandId, expectedRevision: '1' });
  await expect(send(managerValue, teacher, other)).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
});
test('concurrent identical SEND commits one effect; distinct intentions receive distinct ordered sequences', async () => {
  const value = input(), results = await Promise.all([send(value), send(value)]);
  expect(results.map(r => r.command.replayed).sort()).toEqual([false, true]); expect(await effects()).toEqual([1, 1, 1, 1]);
  const next = await Promise.all([send(input('A')), send(input('B'))]); expect(next.map(r => r.resource.messageSeq).sort()).toEqual(['2', '3']);
});
test('different actors serialize on the class and retain exact sequences above Number.MAX_SAFE_INTEGER', async () => {
  await f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"=9007199254741000 WHERE id=$1', [classId]);
  const results = await Promise.all([send(input(), student), send(input(), teacher), send(input(), admin)]);
  expect(results.map(r => r.resource.messageSeq).sort()).toEqual(['9007199254741001', '9007199254741002', '9007199254741003']);
  for (const result of results) expect(result.command.appliedEventSeq).toBe(result.resource.messageSeq);
  expect(await effects()).toEqual([3, 3, 3, 3]);
});
test('FINISHED accepts authorized replay but rejects new SEND', async () => {
  const value = input(); await send(value); await finish(); expect((await send(value)).command.replayed).toBe(true);
  await expect(send()).rejects.toMatchObject({ code: 'CLASS_STATE_CONFLICT' }); expect(await effects()).toEqual([1, 1, 1, 1]);
});
test('replay and lookup project a current tombstone for every role without original text', async () => {
  const value = input('Original privado ficticio'), first = await send(value);
  await f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"=2 WHERE id=$1', [classId]);
  await f.pool.query(`UPDATE "ClassMessage" SET "hiddenAt"=clock_timestamp(),"hiddenBy"=$2,"hiddenEventSeq"=2 WHERE id=$1`, [first.resource.id, teacher.userId]);
  await f.pool.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","messageId","occurredAt") VALUES ($1,2,'MESSAGE_HIDDEN',$2,$3,clock_timestamp())`, [classId, teacher.userId, first.resource.id]);
  const replay = await send(value); expect(replay.resource).toMatchObject({ hidden: true, viewVersion: '2' }); expect(replay.resource).not.toHaveProperty('text');
  expect(JSON.stringify(await lookup(value.commandId))).not.toContain('Original');
  for (const actor of [teacher, admin]) await api.transaction(actor, permission(actor), { kind: 'CLASS', id: classId }, 'READ', async c => {
    const { createClassChatStore } = await import('../../src/modules/classes/infrastructure/chat-store.js');
    expect(await createClassChatStore(c).message(classId, first.resource.id)).not.toHaveProperty('text');
  });
});
test('muting blocks new student messages but does not block a confirmed replay or a teacher', async () => {
  const value = input(); await send(value);
  await f.pool.query(`INSERT INTO "ClassStudentRestriction" ("classId","studentId",muted,revision,"updatedBy","updatedAt","lastEventSeq") VALUES ($1,$2,true,1,$3,clock_timestamp(),1)`, [classId, student.userId, teacher.userId]);
  await expect(send()).rejects.toMatchObject({ code: 'CHAT_MUTED' }); expect((await send(value)).command.replayed).toBe(true); await send(input(), teacher);
});
test('ten confirmed messages exhaust quota, replay is free, rejection is reusable at the exact open boundary', async () => {
  const first = input(); await send(first); for (let i = 1; i < 10; i++) await send();
  const rejected = input(); await expect(send(rejected)).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: 10 });
  expect((await send(first)).command.replayed).toBe(true); expect(await effects()).toEqual([10, 10, 10, 10]);
  await f.set(f.confirmedAt + 1n + 10000000n); await send(rejected); expect(await effects()).toEqual([11, 11, 11, 11]);
});
test('concurrent writers cannot both consume the tenth admission', async () => {
  for (let i = 0; i < 9; i++) await send(); const results = await Promise.allSettled([send(), send()]);
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.find(r => r.status === 'rejected')).toMatchObject({ reason: { code: 'RATE_LIMITED' } }); expect(await effects()).toEqual([10, 10, 10, 10]);
});
test('audit failure rolls back counter, message, change and receipt together', async () => {
  await f.isolated.ownerQuery(`CREATE FUNCTION reject_send_store_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW."classId"='${classId}'::uuid THEN RAISE EXCEPTION 'Synthetic audit failure' USING ERRCODE='XX000'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER send_store_audit_failure BEFORE INSERT ON "ClassAuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_send_store_audit();`);
  try {
    await expect(send()).rejects.toMatchObject({ code: 'TEMPORARILY_UNAVAILABLE' }); expect(await effects()).toEqual([0, 0, 0, 0]);
    expect((await f.pool.query('SELECT "lastEventSeq"::text AS seq FROM "ClassSession" WHERE id=$1', [classId])).rows[0].seq).toBe('0');
  } finally { await f.isolated.ownerQuery('DROP TRIGGER send_store_audit_failure ON "ClassAuditEvent"; DROP FUNCTION reject_send_store_audit();'); }
});
test('lost COMMIT acknowledgement does not rerun SEND and lookup recovers the durable receipt', async () => {
  const value = input(), client = await f.pool.connect(), original = client.query.bind(client);
  let commits = 0, callbacks = 0;
  const connect = vi.spyOn(f.pool, 'connect').mockImplementation((async () => client) as typeof f.pool.connect);
  const release = vi.spyOn(client, 'release').mockImplementation(() => {});
  const query = vi.spyOn(client, 'query').mockImplementation((async (...args: unknown[]) => {
    const result = await Reflect.apply(original, client, args);
    if (args[0] === 'COMMIT') { commits++; throw Object.assign(new Error('Synthetic lost acknowledgement'), { code: 'ECONNRESET' }); } return result;
  }) as typeof client.query);
  try {
    await expect(api.run(student, permission(student), { kind: 'CLASS', id: classId }, 'CLASS_WRITE', c => { callbacks++; return c.chat.send(classId, value); })).rejects.toMatchObject({ code: 'TEMPORARILY_UNAVAILABLE' });
    expect(commits).toBe(1); expect(callbacks).toBe(1);
  } finally { query.mockRestore(); release.mockRestore(); connect.mockRestore(); client.release(); }
  expect(await lookup(value.commandId)).toMatchObject({ result: 'APPLIED', response: { resource: { text: value.text } } }); expect(await effects()).toEqual([1, 1, 1, 1]);
});
test('current authority denies expiry, revocation and reassigned teacher before replay', async () => {
  const sessions = new PostgresSessionStore(f.pool), temporal = (await sessions.lookup(f.temporalStudent.secret))!, value = input();
  await send(value, temporal); await f.set(f.validUntil); await expect(send(value, temporal)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await f.set(f.confirmedAt + 1n);
  const own = input(); await send(own); await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1', [student.sessionId]);
  await expect(send(own)).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
  const managed = input(); await send(managed, teacher); await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1', [f.groupId, f.otherTeacher.userId]);
  await expect(send(managed, teacher)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
test('read-only and foreign scoped capabilities cannot send or enumerate unrelated authors', async () => {
  await api.run(student, permission(student), { kind: 'CLASS', id: classId }, 'READ', async c => {
    await expect(c.chat.send(classId, input())).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(c.chat.send(f.otherLive.id, input())).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  await api.transaction(student, permission(student), { kind: 'CLASS', id: classId }, 'READ', async c => {
    await expect(c.messageAuthors([f.otherStudent.userId])).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  expect(await effects()).toEqual([0, 0, 0, 0]);
});
test('counter overflow and clock regression fail safely without new effects', async () => {
  await f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"=9223372036854775807 WHERE id=$1', [classId]);
  await expect(send()).rejects.toMatchObject({ code: 'CLASS_STATE_CONFLICT' }); expect(await effects()).toEqual([0, 0, 0, 0]);
  await f.set(f.confirmedAt); await expect(send()).rejects.toMatchObject({ code: 'TEMPORARILY_UNAVAILABLE' });
});
