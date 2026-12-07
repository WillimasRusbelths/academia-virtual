import type { ClassesTransactionContext } from '../../../infrastructure/database/classes-transaction.js';
import type { ClassChangesPage, ClassChangeView, ClassChatSnapshot, ClassHistoryQuery, ClassChangesQuery, ClassRestrictionView } from '../public/classes.js';
import { ClassError } from '../public/errors.js';
import { chatSequence } from '../application/chat.js';
import { createClassChatStore } from './chat-store.js';
import { createScopedClassQueries } from './class-queries.js';

/** The coordinator holds class SHARE (or stronger) throughout projections and H.
 * Neither a paginated message sequence nor filtered events replace the scanned
 * global interval. All payloads are current projections, never historical text. */
export function createClassChatQueries(c: ClassesTransactionContext) {
  async function session(id: string) {
    c.assertActive();
    if (c.classId !== id || c.groups.length !== 1 || c.groups[0].state === 'CANCELLED') throw new ClassError('NOT_FOUND');
    const view = await createScopedClassQueries(c).session(id);
    if (view.state === 'CANCELLED') throw new ClassError('NOT_FOUND');
    if (!['LIVE', 'FINISHED'].includes(view.state)) throw new ClassError('CLASS_STATE_CONFLICT');
    return view;
  }
  function validate(query: object, allowed: string[], size: number) {
    c.assertActive();
    if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).some(key => !allowed.includes(key))
      || !Number.isInteger(size) || size < 1 || size > 100) throw new ClassError('VALIDATION_ERROR', ['limit']);
  }
  const watermark = async (id: string) => c.use(async () => (await c.client.query<{ seq: string }>(
    'SELECT "lastEventSeq"::text AS seq FROM "ClassSession" WHERE id=$1', [id])).rows[0].seq);
  async function restrictions(id: string, studentId?: string): Promise<readonly ClassRestrictionView[]> {
    return c.use(async () => Object.freeze((await c.client.query<ClassRestrictionView>(`SELECT "studentId",muted,revision::text,
      "lastEventSeq"::text AS "viewVersion" FROM "ClassStudentRestriction" WHERE "classId"=$1
      AND ($2::uuid IS NULL OR "studentId"=$2) ORDER BY "studentId"`, [id, studentId ?? null])).rows.map(row => Object.freeze(row))));
  }
  return Object.freeze({
    async history(id: string, query: ClassHistoryQuery): Promise<ClassChatSnapshot> {
      validate(query, ['beforeSeq', 'limit'], query?.limit);
      if (query.beforeSeq !== undefined) chatSequence(query.beforeSeq, 'beforeSeq');
      const view = await session(id), highWatermark = await watermark(id);
      return c.use(async () => {
        const rows = (await c.client.query<{ id: string; messageSeq: string }>(`SELECT m.id,m."messageSeq"::text FROM "ClassMessage" m
          WHERE m."classId"=$1 AND ($2::bigint IS NULL OR m."messageSeq"<$2::bigint) ORDER BY m."messageSeq" DESC LIMIT $3`,
        [id, query.beforeSeq ?? null, query.limit + 1])).rows;
        const hasOlder = rows.length > query.limit, page = rows.slice(0, query.limit).reverse(), items = [];
        const loaded = await createClassChatStore(c).messages(id, page.map(row => row.id));
        for (const row of page) {
          const message = loaded.get(row.id);if (!message) throw new ClassError('NOT_FOUND');items.push(message);
        }
        const own = c.actor.role === 'STUDENT' ? await restrictions(id, c.actor.userId) : [];
        return Object.freeze({ items: Object.freeze(items), highWatermark, nextBeforeSeq: hasOlder ? page[0].messageSeq : null,
          hasOlder, session: view, ownRestriction: own[0] ?? null,
          ...(c.actor.role !== 'STUDENT' ? { restrictions: await restrictions(id) } : {}) });
      });
    },
    async changes(id: string, query: ClassChangesQuery): Promise<ClassChangesPage> {
      validate(query, ['after', 'limit'], query?.limit); chatSequence(query.after, 'after');
      const view = await session(id), highWatermark = await watermark(id);
      if (BigInt(query.after) > BigInt(highWatermark)) throw new ClassError('CHAT_SYNC_REQUIRED');
      return c.use(async () => {
        const rows = (await c.client.query<{ eventSeq: string; type: ClassChangeView['type']; occurredAt: string;
          messageId: string | null; targetStudentId: string | null; revision: string | null }>(`SELECT ch."eventSeq"::text,type,
          to_char("occurredAt" AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "occurredAt",
          "messageId","targetStudentId",revision::text FROM "ClassChange" ch WHERE "classId"=$1 AND ch."eventSeq">$2::bigint
          AND ch."eventSeq"<=$3::bigint ORDER BY ch."eventSeq" LIMIT $4`, [id, query.after, highWatermark, query.limit + 1])).rows;
        const hasMore = rows.length > query.limit, scanned = rows.slice(0, query.limit), items: ClassChangeView[] = [];
        // Mensajes de la página en lote; el resto de tipos conserva su lectura actual.
        const messages = await createClassChatStore(c).messages(id, scanned.flatMap(row =>
          (row.type === 'MESSAGE_SENT' || row.type === 'MESSAGE_HIDDEN') && row.messageId ? [row.messageId] : []));
        for (const row of scanned) {
          const identity = { eventSeq: row.eventSeq, occurredAt: row.occurredAt };
          switch (row.type) {
            case 'MESSAGE_SENT': case 'MESSAGE_HIDDEN':
              if (!row.messageId) throw new ClassError('TEMPORARILY_UNAVAILABLE');
              { const message = messages.get(row.messageId); if (!message) throw new ClassError('NOT_FOUND');
                items.push({ ...identity, type: row.type, message }); }
              break;
            case 'STUDENT_MUTED': case 'STUDENT_UNMUTED': {
              if (!row.targetStudentId) throw new ClassError('TEMPORARILY_UNAVAILABLE');
              if (c.actor.role === 'STUDENT' && row.targetStudentId !== c.actor.userId) break;
              const restriction = (await restrictions(id, row.targetStudentId))[0];
              if (!restriction) throw new ClassError('TEMPORARILY_UNAVAILABLE');
              items.push({ ...identity, type: row.type, restriction }); break;
            }
            case 'VIDEO_REFERENCE_CHANGED': {
              const current = (await c.client.query<{ revision: string }>(
                'SELECT revision::text FROM "ClassVideoReference" WHERE "classId"=$1', [id])).rows[0];
              if (!current) throw new ClassError('TEMPORARILY_UNAVAILABLE');
              items.push({ ...identity, type: row.type, revision: current.revision }); break;
            }
            case 'CREATED': case 'EDITED': case 'STARTED': case 'FINISHED': case 'CANCELLED':
              items.push({ ...identity, type: row.type, session: view }); break;
          }
        }
        const nextCursor = hasMore ? scanned[scanned.length - 1].eventSeq : highWatermark;
        return Object.freeze({ items: Object.freeze(items.map(item => Object.freeze(item))), nextCursor, highWatermark, hasMore });
      });
    },
  });
}
