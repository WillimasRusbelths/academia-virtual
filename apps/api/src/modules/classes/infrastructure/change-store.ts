import type { ClassesTransactionContext } from '../../../infrastructure/database/classes-transaction.js';
import { ClassError } from '../public/errors.js';

/** The coordinator already holds class UPDATE from the beginning. Neither this
 * store nor its caller commits or publishes a notification. */
export function createClassChangeStore(c: ClassesTransactionContext) {
  const bound = () => {
    c.assertActive();
    if (c.mode !== 'WRITE') throw new ClassError('FORBIDDEN');
    if (!c.classId || c.groups.length !== 1) throw new ClassError('NOT_FOUND');
    return c.classId;
  };
  return Object.freeze({
    async nextSequence(): Promise<string> {
      const id = bound();
      return c.use(async () => {
        const seq = (await c.client.query<{ seq: string }>(`UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"+1
          WHERE id=$1 AND "lastEventSeq"<9223372036854775807 RETURNING "lastEventSeq"::text AS seq`, [id])).rows[0]?.seq;
        if (!seq) throw new ClassError('CLASS_STATE_CONFLICT');
        return seq;
      });
    },
    async messageSent(eventSeq: string, messageId: string): Promise<void> {
      const id = bound();
      await c.use(async () => {
        await c.client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","messageId","occurredAt")
          VALUES ($1,$2,'MESSAGE_SENT',$3,$4,TIMESTAMPTZ 'epoch'+($5::text||' microseconds')::interval)`,
        [id, eventSeq, c.actor.userId, messageId, c.decision.at.toString()]);
      });
    },
  });
}
