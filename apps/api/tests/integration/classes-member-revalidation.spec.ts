import { afterAll, beforeAll, expect, test } from 'vitest';
import { classesTemporalFixture, type ClassesTemporalFixture } from '../support/classes-temporal.js';
import { classesFoundation } from '../support/classes-foundation.js';
import { financialFingerprint } from '../support/enrollment-maintenance.js';
import type { SessionActor } from '../../src/modules/authorization/public/session.js';
import type { ClassesPermission } from '../../src/modules/classes/application/ports.js';
import { createClassesMemberRevalidation } from '../../src/infrastructure/database/classes-transaction.js';
import { PostgresSessionStore } from '../../src/modules/identity/infrastructure/session-store.js';
import { PostgresTeachingDirectory } from '../../src/modules/users/infrastructure/teaching-directory.js';
import { createClassesGroupParticipant } from '../../src/modules/academic-offering/infrastructure/classes-participant.js';
import { createClassesEnrollmentParticipant } from '../../src/modules/enrollment/infrastructure/classes-participant.js';
import { ClassError } from '../../src/modules/classes/public/errors.js';

// La revalidación por aula (avisos y barrido de sockets) debe decidir exactamente
// lo mismo que la autorización individual del socket para cada actor de la matriz.
let f: ClassesTemporalFixture;
beforeAll(async () => { f = await classesTemporalFixture(); }, 120000);
afterAll(async () => { await f?.cleanup(); });
type Account = { userId: string; sessionId: string };
const actor = (account: Account, role: SessionActor['role'] = 'STUDENT'): SessionActor =>
  ({ userId: account.userId, sessionId: account.sessionId, role, authVersion: 0n });
const permission = (a: SessionActor): ClassesPermission =>
  a.role === 'ADMIN' ? 'classes:manage-all' : a.role === 'TEACHER' ? 'classes:manage-own' : 'classes:participate-enrolled';
function batch() {
  const sessions = new PostgresSessionStore(f.pool);
  return createClassesMemberRevalidation(f.pool, {
    revalidateManyInTransaction: sessions.revalidateManyInTransaction.bind(sessions),
    offering: client => createClassesGroupParticipant(client, new PostgresTeachingDirectory(client)),
    enrollment: createClassesEnrollmentParticipant,
  });
}
/** Igual que el callback `authorize` del socket en app.module. */
async function single(who: SessionActor, classId: string): Promise<boolean> {
  try {
    await classesFoundation(f.environment, f.pool).run(who, permission(who), { kind: 'CLASS', id: classId }, 'READ', async c => {
      const view = await c.queries.session(classId), group = await c.queries.group(view.groupId);
      if ('state' in group && group.state === 'CANCELLED' || !['LIVE', 'FINISHED'].includes(view.state)) throw new ClassError('NOT_FOUND');
    });
    return true;
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && ['NOT_FOUND', 'FORBIDDEN', 'AUTH_REQUIRED', 'CLASS_STATE_CONFLICT'].includes(String(error.code))) return false;
    throw error;
  }
}
const members = () => [
  actor(f.admin, 'ADMIN'), actor(f.teacher, 'TEACHER'), actor(f.previousTeacher, 'TEACHER'), actor(f.otherTeacher, 'TEACHER'),
  actor(f.disabledTeacher, 'TEACHER'), actor(f.student), actor(f.secondStudent), actor(f.otherStudent), actor(f.unEnrolledStudent),
  actor(f.reservationStudent), actor(f.pendingStudent), actor(f.incidentStudent), actor(f.historicalStudent), actor(f.disabledStudent),
  actor(f.revokedStudent), actor(f.withdrawnStudent), actor(f.cancelledStudent), actor(f.temporalStudent),
  // Rol que ya no coincide con la cuenta: el alumno presentado como ADMIN no gestiona.
  actor(f.student, 'ADMIN'),
];

test('la decisión por aula coincide con la individual para toda la matriz de actores y aulas', async () => {
  const revalidate = batch(), before = await financialFingerprint(f.pool);
  const classes = [f.live, f.finished, f.prepared, f.cancelled, f.otherLive, f.withdrawnLive, f.cancelledGroupLive, f.disabledTeacherLive];
  for (const target of classes) {
    const who = members(), expected: boolean[] = [];
    for (const a of who) expected.push(await single(a, target.id));
    expect(await revalidate(target.id, who.map(a => ({ actor: a, permission: permission(a) }))), target.id).toEqual(expected);
  }
  // La matriz no es trivial: hay accesos concedidos y denegados en el aula en vivo.
  const live = await revalidate(f.live.id, members().map(a => ({ actor: a, permission: permission(a) })));
  expect(live.filter(Boolean).length).toBeGreaterThanOrEqual(4); expect(live.some(ok => !ok)).toBe(true);
  expect(await financialFingerprint(f.pool)).toBe(before);
}, 120000);

test('revocar, cambiar authVersion o terminar la matrícula deniega solo a ese miembro del lote', async () => {
  const revalidate = batch(), who = [actor(f.student), actor(f.secondStudent), actor(f.temporalStudent), actor(f.teacher, 'TEACHER')];
  const ask = () => revalidate(f.live.id, who.map(a => ({ actor: a, permission: permission(a) })));
  await f.set(f.confirmedAt);
  expect(await ask()).toEqual([true, true, true, true]);
  await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1', [f.student.sessionId]);
  try {
    expect(await ask()).toEqual([false, true, true, true]);
    await f.pool.query('UPDATE "User" SET "authVersion"="authVersion"+1 WHERE id=$1', [f.secondStudent.userId]);
    try { expect(await ask()).toEqual([false, false, true, true]); }
    finally { await f.pool.query('UPDATE "User" SET "authVersion"="authVersion"-1 WHERE id=$1', [f.secondStudent.userId]); }
    // Al llegar al fin de la matrícula temporal pueden caducar también otras sesiones por
    // inactividad: se compara con la decisión individual, y el temporal debe quedar fuera.
    await f.set(f.validUntil);
    const expected: boolean[] = [];for (const a of who) expected.push(await single(a, f.live.id));
    const after = await ask(); expect(after).toEqual(expected); expect(after[2]).toBe(false); expect(after[3]).toBe(true);
  } finally { await f.pool.query('UPDATE "Session" SET "revokedAt"=NULL WHERE id=$1', [f.student.sessionId]); await f.set(f.base); }
}, 120000);

test('aula inexistente o identificadores inválidos deniegan sin consultar permisos ajenos', async () => {
  const revalidate = batch(), who = [{ actor: actor(f.student), permission: 'classes:participate-enrolled' as const }];
  expect(await revalidate('00000000-0000-4000-8000-000000000000', who)).toEqual([false]);
  expect(await revalidate('no-es-uuid', who)).toEqual([false]);
  expect(await revalidate(f.live.id, [{ actor: actor(f.student), permission: 'classes:manage-all' }])).toEqual([false]);
  expect(await revalidate(f.live.id, [])).toEqual([]);
});
