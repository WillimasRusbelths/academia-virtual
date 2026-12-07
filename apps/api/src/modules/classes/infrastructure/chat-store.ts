import { randomUUID } from 'node:crypto';
import type { ClassesTransactionContext } from '../../../infrastructure/database/classes-transaction.js';
import type { ClassCommandResponse, ClassMessageView, ClassSendInput } from '../public/classes.js';
import { ClassError } from '../public/errors.js';
import { isAccountId } from '../../users/public/account.js';
import { normalizeClassMessageText, prepareClassMessage } from '../domain/message.js';
import { checkClassMessageQuota } from '../domain/message-limits.js';
import { classCommandDigest, createClassCommandStore } from './command-store.js';
import { createClassChangeStore } from './change-store.js';

export function createClassChatStore(c: ClassesTransactionContext) {
  function bound(id: string) {
    c.assertActive();
    if (id !== c.classId || c.groups.length !== 1 || c.groups[0].state === 'CANCELLED') throw new ClassError('NOT_FOUND');
  }
  async function state(id: string): Promise<string> {
    bound(id);
    const row = await c.use(async () => (await c.client.query<{ state: string }>(
      'SELECT state FROM "ClassSession" WHERE id=$1', [id])).rows[0]);
    if (!row || row.state === 'CANCELLED') throw new ClassError('NOT_FOUND');
    return row.state;
  }
  /** Proyección de varios mensajes de la clase con las mismas comprobaciones que uno
   * solo: estado LIVE/FINISHED una vez, filas en una consulta y autores en otra.
   * Falta una fila → NOT_FOUND; falta un autor → TEMPORARILY_UNAVAILABLE. */
  async function messages(id: string, messageIds: readonly string[]): Promise<ReadonlyMap<string, ClassMessageView>> {
    const ids = [...new Set(messageIds)];
    if (!ids.length) { bound(id); return new Map(); }
    const current = await state(id);
    if (!['LIVE', 'FINISHED'].includes(current)) throw new ClassError('CLASS_STATE_CONFLICT');
    return c.use(async () => {
      // Do not even select original text for a tombstone.
      const rows = (await c.client.query<{ id: string; messageSeq: string; authorId: string; acceptedAt: string;
        hidden: boolean; text: string | null; viewVersion: string }>(`SELECT id,"messageSeq"::text,"authorId",
        to_char("acceptedAt" AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "acceptedAt",
        ("hiddenAt" IS NOT NULL) AS hidden,CASE WHEN "hiddenAt" IS NULL THEN text ELSE NULL END AS text,
        COALESCE("hiddenEventSeq","messageSeq")::text AS "viewVersion" FROM "ClassMessage" WHERE id=ANY($1::uuid[]) AND "classId"=$2`,
      [ids, id])).rows;
      if (rows.length !== ids.length) throw new ClassError('NOT_FOUND');
      const authorIds = [...new Set(rows.map(row => row.authorId))];
      const byId = new Map((await c.messageAuthors(authorIds)).map(author => [author.id, author]));
      return new Map(rows.map(row => {
        const author = byId.get(row.authorId);
        if (!author) throw new ClassError('TEMPORARILY_UNAVAILABLE');
        const identity = { id: row.id, messageSeq: row.messageSeq, author, acceptedAt: row.acceptedAt, viewVersion: row.viewVersion };
        return [row.id, Object.freeze(row.hidden ? { ...identity, hidden: true as const } : { ...identity, hidden: false as const, text: row.text! })];
      }));
    });
  }
  async function message(id: string, messageId: string): Promise<ClassMessageView> {
    const view = (await messages(id, [messageId])).get(messageId);
    if (!view) throw new ClassError('NOT_FOUND');
    return view;
  }
  return Object.freeze({
    message, messages,
    async send(id: string, input: ClassSendInput): Promise<ClassCommandResponse<ClassMessageView>> {
      bound(id);
      if (c.mode !== 'WRITE') throw new ClassError('FORBIDDEN');
      if (!input || typeof input !== 'object' || Array.isArray(input)
        || Object.keys(input).some(key => !['commandId', 'text'].includes(key))) throw new ClassError('VALIDATION_ERROR');
      if (!isAccountId(input.commandId)) throw new ClassError('VALIDATION_ERROR', ['commandId']);
      const commandId = input.commandId.toLowerCase(), text = normalizeClassMessageText(input.text);
      const ledger = createClassCommandStore(c), payloadDigest = classCommandDigest({ operation: 'SEND',
        groupId: c.groups[0].groupId, classId: id, text });
      // Authority is current before this point. Replay precedes state, mute and
      // quota checks for a new intention and always projects current visibility.
      const replay = await ledger.lookup(commandId, { operation: 'SEND', payloadDigest });
      if (replay) {
        if (!replay.record.messageId) throw new ClassError('TEMPORARILY_UNAVAILABLE');
        return Object.freeze({ resource: await message(id, replay.record.messageId), command: replay.command });
      }
      if (await state(id) !== 'LIVE') throw new ClassError('CLASS_STATE_CONFLICT');
      return c.use(async () => {
        if (c.actor.role === 'STUDENT' && (await c.client.query<{ muted: boolean }>(
          'SELECT muted FROM "ClassStudentRestriction" WHERE "classId"=$1 AND "studentId"=$2', [id, c.actor.userId])).rows[0]?.muted)
          throw new ClassError('CHAT_MUTED');
        const history = (await c.client.query<{ at: string }>(`SELECT (extract(epoch FROM "acceptedAt")*1000000)::numeric(30,0)::text AS at
          FROM "ClassMessage" WHERE "classId"=$1 AND "authorId"=$2
          AND "acceptedAt">TIMESTAMPTZ 'epoch'+($3::text||' microseconds')::interval`,
        [id, c.actor.userId, (c.decision.at - 10000000n).toString()])).rows;
        checkClassMessageQuota(history.map(row => ({ classId: id, authorId: c.actor.userId, acceptedAt: BigInt(row.at) })),
          { classId: id, authorId: c.actor.userId, at: c.decision.at });
        const changes = createClassChangeStore(c), seq = await changes.nextSequence();
        const value = prepareClassMessage(text, { id: randomUUID(), classId: id, authorId: c.actor.userId, messageSeq: seq, at: c.decision.at });
        await c.client.query(`INSERT INTO "ClassMessage" (id,"classId","authorId","messageSeq",text,"acceptedAt")
          VALUES ($1,$2,$3,$4,$5,TIMESTAMPTZ 'epoch'+($6::text||' microseconds')::interval)`,
        [value.id, id, value.authorId, seq, value.text, value.acceptedAt.toString()]);
        await changes.messageSent(seq, value.id);
        const command = await ledger.append({ commandId, operation: 'SEND', payloadDigest, messageId: value.id,
          result: 'APPLIED', appliedRevision: null, appliedEventSeq: seq });
        return Object.freeze({ resource: await message(id, value.id), command });
      });
    },
  });
}
