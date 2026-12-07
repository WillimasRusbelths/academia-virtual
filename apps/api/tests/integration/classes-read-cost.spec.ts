import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import pg from 'pg';
import { classesChatFixture, type ClassesChatFixture } from '../support/classes-chat-fixture.js';

// Cada aviso hace que todos los alumnos del aula lean `changes`: el costo de una
// lectura no puede crecer con consultas por mensaje. Cota fija por página completa.
let fixture: ClassesChatFixture, classId: string, before: string;
const seeded: { id: string; authorId: string; seq: string }[] = [];
beforeAll(async () => {
  fixture = await classesChatFixture('sync'); classId = fixture.f.live.id;
  before = (await fixture.f.pool.query<{ seq: string }>('SELECT "lastEventSeq"::text AS seq FROM "ClassSession" WHERE id=$1', [classId])).rows[0].seq;
  const authors = [fixture.f.student.userId, fixture.f.secondStudent.userId, fixture.f.teacher.userId];
  for (let i = 0; i < 45; i++) {
    const id = randomUUID(), authorId = authors[i % authors.length], client = await fixture.f.pool.connect();
    try {
      await client.query('BEGIN');
      const seq = (await client.query<{ seq: string }>(`UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"+1
        WHERE id=$1 RETURNING "lastEventSeq"::text AS seq`, [classId])).rows[0].seq;
      await client.query(`INSERT INTO "ClassMessage" (id,"classId","authorId","messageSeq",text,"acceptedAt")
        VALUES ($1,$2,$3,$4,$5,clock_timestamp())`, [id, classId, authorId, seq, `Mensaje sintético ${i}`]);
      await client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","messageId","occurredAt")
        VALUES ($1,$2,'MESSAGE_SENT',$3,$4,clock_timestamp())`, [classId, seq, authorId, id]);
      await client.query('COMMIT'); seeded.push({ id, authorId, seq });
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
}, 120000);
afterAll(async () => { await fixture?.cleanup(); });

async function counted(path: string) {
  const original = pg.Client.prototype.query; let queries = 0;
  pg.Client.prototype.query = function (this: unknown, ...args: unknown[]) {
    queries++; return (original as (...a: unknown[]) => unknown).apply(this, args);
  } as typeof original;
  try {
    const response = await fixture.request('GET', path); expect(response.status).toBe(200);
    return { body: (await response.json()).data, queries };
  } finally { pg.Client.prototype.query = original; }
}

test('una página de 45 mensajes nuevos en changes cuesta lo mismo que una pequeña y conserva orden y autores', async () => {
  const { body, queries } = await counted(`/sessions/${classId}/changes?after=${before}&limit=50`);
  const messages = body.items.filter((item: { type: string }) => item.type === 'MESSAGE_SENT');
  expect(messages.map((item: { message: { id: string } }) => item.message.id)).toEqual(seeded.map(m => m.id));
  expect(messages.map((item: { message: { author: { id: string } } }) => item.message.author.id)).toEqual(seeded.map(m => m.authorId));
  expect(messages.map((item: { eventSeq: string }) => item.eventSeq)).toEqual(seeded.map(m => m.seq));
  expect(messages.every((item: { message: { hidden: boolean; text?: string } }) => !item.message.hidden && item.message.text?.startsWith('Mensaje sintético'))).toBe(true);
  // Antes: ~31 fijas + 4 por mensaje (~211 aquí). Ahora no depende del número de mensajes.
  expect(queries).toBeLessThanOrEqual(40);
});

test('el historial de hasta 50 mensajes también se carga en lote', async () => {
  const { body, queries } = await counted(`/sessions/${classId}/messages?limit=50`);
  expect(body.items.length).toBeGreaterThanOrEqual(45);
  const ids = body.items.map((item: { id: string }) => item.id);
  expect(ids.slice(-45)).toEqual(seeded.map(m => m.id));
  const seqs = body.items.map((item: { messageSeq: string }) => BigInt(item.messageSeq));
  expect(seqs.every((seq: bigint, i: number) => i === 0 || seq > seqs[i - 1])).toBe(true);
  expect(queries).toBeLessThanOrEqual(45);
});
