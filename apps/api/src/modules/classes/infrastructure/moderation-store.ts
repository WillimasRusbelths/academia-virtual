import type { ClassesTransactionContext } from '../../../infrastructure/database/classes-transaction.js';
import type { ClassCommandResponse, ClassHideInput, ClassMessageView, ClassState } from '../public/classes.js';
import { ClassError } from '../public/errors.js';
import { isAccountId } from '../../users/public/account.js';
import { hideClassMessage } from '../domain/moderation.js';
import { createClassChatStore } from './chat-store.js';
import { classCommandDigest, createClassCommandStore } from './command-store.js';
import { createClassChangeStore } from './change-store.js';

/** Scoped persistence only: no transaction/commit/retry/network of its own.
 * The coordinator holds current manager authority and the class UPDATE lock.
 * Composition, command lookup routing and post-commit notices follow in T068. */
export function createClassModerationStore(c: ClassesTransactionContext) {
  return Object.freeze({
    async hide(id: string, messageId: string, input: ClassHideInput): Promise<ClassCommandResponse<ClassMessageView>> {
      c.assertActive();
      if (id !== c.classId || c.groups.length !== 1 || c.groups[0].state === 'CANCELLED') throw new ClassError('NOT_FOUND');
      if (c.mode !== 'WRITE' || !['ADMIN', 'TEACHER'].includes(c.actor.role)) throw new ClassError('FORBIDDEN');
      if (!isAccountId(messageId)) throw new ClassError('NOT_FOUND');
      if (!input || typeof input !== 'object' || Array.isArray(input)
        || Object.keys(input).some(key => key !== 'commandId')) throw new ClassError('VALIDATION_ERROR');
      if (!isAccountId(input.commandId)) throw new ClassError('VALIDATION_ERROR', ['commandId']);
      const commandId = input.commandId.toLowerCase(), target = messageId.toLowerCase();
      const ledger = createClassCommandStore(c), messages = createClassChatStore(c);
      const payloadDigest = classCommandDigest({ operation: 'HIDE', groupId: c.groups[0].groupId, classId: id, messageId: target });
      const replay = await ledger.lookup(commandId, { operation: 'HIDE', payloadDigest });
      if (replay) {
        if (replay.record.messageId !== target) throw new ClassError('TEMPORARILY_UNAVAILABLE');
        return Object.freeze({ resource: await messages.message(id, target), command: replay.command });
      }
      return c.use(async () => {
        const session = (await c.client.query<{ state: ClassState }>('SELECT state FROM "ClassSession" WHERE id=$1', [id])).rows[0];
        if (!session || session.state === 'CANCELLED') throw new ClassError('NOT_FOUND');
        if (!['LIVE', 'FINISHED'].includes(session.state)) throw new ClassError('CLASS_STATE_CONFLICT');
        // The original is unnecessary for this decision and is never selected.
        const row = (await c.client.query<{ id: string; classId: string; messageSeq: string; acceptedAt: string;
          hiddenAt: string | null; hiddenBy: string | null; hiddenEventSeq: string | null }>(`SELECT id,"classId","messageSeq"::text,
          (extract(epoch FROM "acceptedAt")*1000000)::numeric(30,0)::text AS "acceptedAt",
          (extract(epoch FROM "hiddenAt")*1000000)::numeric(30,0)::text AS "hiddenAt","hiddenBy","hiddenEventSeq"::text
          FROM "ClassMessage" WHERE id=$1 AND "classId"=$2 FOR UPDATE`, [target, id])).rows[0];
        if (!row) throw new ClassError('NOT_FOUND');
        const current = { ...row, acceptedAt: BigInt(row.acceptedAt), hiddenAt: row.hiddenAt === null ? null : BigInt(row.hiddenAt) };
        const changes = createClassChangeStore(c);
        // NO_CHANGE never allocates another sequence, including at int64 max.
        const eventSeq = row.hiddenAt === null ? await changes.nextSequence() : row.hiddenEventSeq!;
        const decision = hideClassMessage(current, { classId: id, state: session.state, actorId: c.actor.userId, at: c.decision.at, eventSeq });
        if (decision.result === 'APPLIED') {
          await c.client.query(`UPDATE "ClassMessage" SET "hiddenAt"=TIMESTAMPTZ 'epoch'+($3::text||' microseconds')::interval,
            "hiddenBy"=$4,"hiddenEventSeq"=$5 WHERE id=$1 AND "classId"=$2`,
          [target, id, decision.resource.hiddenAt!.toString(), decision.resource.hiddenBy, eventSeq]);
          await c.client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","messageId","occurredAt")
            VALUES ($1,$2,'MESSAGE_HIDDEN',$3,$4,TIMESTAMPTZ 'epoch'+($5::text||' microseconds')::interval)`,
          [id, eventSeq, c.actor.userId, target, c.decision.at.toString()]);
        }
        const command = await ledger.append({ commandId, operation: 'HIDE', payloadDigest, messageId: target,
          result: decision.result, appliedRevision: null, appliedEventSeq: decision.result === 'APPLIED' ? eventSeq : null });
        return Object.freeze({ resource: await messages.message(id, target), command });
      });
    },
  });
}
