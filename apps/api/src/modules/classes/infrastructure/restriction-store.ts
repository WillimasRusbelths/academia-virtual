import type { ClassesTransactionContext } from '../../../infrastructure/database/classes-transaction.js';
import type { ClassCommandInput, ClassCommandResponse, ClassRestrictionView, ClassState } from '../public/classes.js';
import { ClassError } from '../public/errors.js';
import { isAccountId } from '../../users/public/account.js';
import { classRestrictionRevision, transitionClassRestriction } from '../domain/moderation.js';
import type { ClassRestrictionSnapshot } from '../domain/moderation.js';
import { classCommandDigest, createClassCommandStore } from './command-store.js';
import { createClassChangeStore } from './change-store.js';

/** A CLASS capability alone is insufficient: STUDENT/COMMAND discovery must
 * lock and revalidate this exact account and enrollment before issuing context. */
export function createClassRestrictionStore(c: ClassesTransactionContext) {
  function bound(id: string, studentId: string, write = false) {
    c.assertActive();
    if (c.actor.role === 'STUDENT' || write && c.mode !== 'WRITE') throw new ClassError('FORBIDDEN');
    if (id !== c.classId || studentId !== c.targetStudentId || c.groups.length !== 1 || c.groups[0].state === 'CANCELLED')
      throw new ClassError('NOT_FOUND');
  }
  async function state(id: string): Promise<ClassState> {
    const row = await c.use(async () => (await c.client.query<{ state: ClassState }>('SELECT state FROM "ClassSession" WHERE id=$1', [id])).rows[0]);
    if (!row || row.state === 'CANCELLED') throw new ClassError('NOT_FOUND');
    if (!['LIVE', 'FINISHED'].includes(row.state)) throw new ClassError('CLASS_STATE_CONFLICT');
    return row.state;
  }
  async function current(id: string, studentId: string): Promise<ClassRestrictionSnapshot | null> {
    const row = await c.use(async () => (await c.client.query<Omit<ClassRestrictionSnapshot, 'updatedAt'> & { updatedAt: string }>(`SELECT "classId","studentId",muted,revision::text,
      "updatedBy",(extract(epoch FROM "updatedAt")*1000000)::numeric(30,0)::text AS "updatedAt","lastEventSeq"::text
      FROM "ClassStudentRestriction" WHERE "classId"=$1 AND "studentId"=$2`, [id, studentId])).rows[0]);
    return row ? Object.freeze({ ...row, updatedAt: BigInt(row.updatedAt) }) : null;
  }
  const project = (studentId: string, row: ClassRestrictionSnapshot | null): ClassRestrictionView => Object.freeze({ studentId,
    muted: row?.muted ?? false, revision: row?.revision ?? '0', viewVersion: row?.lastEventSeq ?? '0' });
  async function view(id: string, studentId: string): Promise<ClassRestrictionView> {
    bound(id, studentId); await state(id); return project(studentId, await current(id, studentId));
  }
  const change = (operation: 'MUTE' | 'UNMUTE') => async (id: string, studentId: string, input: ClassCommandInput): Promise<ClassCommandResponse<ClassRestrictionView>> => {
    bound(id, studentId, true);
    if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).some(k => !['commandId', 'expectedRevision'].includes(k))) throw new ClassError('VALIDATION_ERROR');
    if (!isAccountId(input.commandId)) throw new ClassError('VALIDATION_ERROR', ['commandId']);
    const expectedRevision = classRestrictionRevision(input.expectedRevision), commandId = input.commandId.toLowerCase();
    const ledger = createClassCommandStore(c), payloadDigest = classCommandDigest({ operation, groupId: c.groups[0].groupId,
      classId: id, targetStudentId: studentId, expectedRevision });
    const replay = await ledger.lookup(commandId, { operation, payloadDigest });
    if (replay) return Object.freeze({ resource: await view(id, studentId), command: replay.command });
    if (await state(id) !== 'LIVE') throw new ClassError('CLASS_STATE_CONFLICT');
    const previous = await current(id, studentId), changes = createClassChangeStore(c);
    if (expectedRevision !== (previous?.revision ?? '0')) throw new ClassError('CLASS_VERSION_CONFLICT');
    const modifies = (operation === 'MUTE') !== (previous?.muted ?? false);
    const eventSeq = modifies ? await changes.nextSequence() : previous?.lastEventSeq ?? '0';
    const decision = transitionClassRestriction(previous, { operation, expectedRevision }, { classId: id, studentId,
      state: 'LIVE', targetRole: 'STUDENT', actorId: c.actor.userId, at: c.decision.at, eventSeq });
    return c.use(async () => {
      if (decision.result === 'APPLIED') {
        const row = decision.resource!;
        if (previous) await c.client.query(`UPDATE "ClassStudentRestriction" SET muted=$3,revision=$4,"updatedBy"=$5,
          "updatedAt"=TIMESTAMPTZ 'epoch'+($6::text||' microseconds')::interval,"lastEventSeq"=$7 WHERE "classId"=$1 AND "studentId"=$2`,
        [id, studentId, row.muted, row.revision, row.updatedBy, row.updatedAt.toString(), row.lastEventSeq]);
        else await c.client.query(`INSERT INTO "ClassStudentRestriction" ("classId","studentId",muted,revision,"updatedBy","updatedAt","lastEventSeq")
          VALUES ($1,$2,$3,$4,$5,TIMESTAMPTZ 'epoch'+($6::text||' microseconds')::interval,$7)`,
        [id, studentId, row.muted, row.revision, row.updatedBy, row.updatedAt.toString(), row.lastEventSeq]);
        await c.client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","targetStudentId",revision,"occurredAt")
          VALUES ($1,$2,$3,$4,$5,$6,TIMESTAMPTZ 'epoch'+($7::text||' microseconds')::interval)`,
        [id, eventSeq, operation === 'MUTE' ? 'STUDENT_MUTED' : 'STUDENT_UNMUTED', c.actor.userId, studentId, row.revision, c.decision.at.toString()]);
      }
      const command = await ledger.append({ commandId, operation, payloadDigest, targetStudentId: studentId,
        result: decision.result, appliedRevision: decision.resource?.revision ?? null, appliedEventSeq: decision.result === 'APPLIED' ? eventSeq : null });
      return Object.freeze({ resource: project(studentId, decision.resource), command });
    });
  };
  return Object.freeze({ view, mute: change('MUTE'), unmute: change('UNMUTE') });
}
