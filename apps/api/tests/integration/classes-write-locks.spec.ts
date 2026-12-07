import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { classesTemporalFixture, type ClassesTemporalFixture } from '../support/classes-temporal.js';
import { classesFoundation } from '../support/classes-foundation.js';
import { financialFingerprint } from '../support/enrollment-maintenance.js';
import type { SessionActor } from '../../src/modules/authorization/public/session.js';
import type { ClassesMode, ClassesPermission, ClassesTarget } from '../../src/modules/classes/application/ports.js';
import { createClassesMemberRevalidation } from '../../src/infrastructure/database/classes-transaction.js';
import { PostgresSessionStore } from '../../src/modules/identity/infrastructure/session-store.js';
import { PostgresTeachingDirectory } from '../../src/modules/users/infrastructure/teaching-directory.js';
import { createClassesGroupParticipant } from '../../src/modules/academic-offering/infrastructure/classes-participant.js';
import { createClassesEnrollmentParticipant } from '../../src/modules/enrollment/infrastructure/classes-participant.js';

// Contrato de integración, paso 2: mensajes/eventos/restricciones toman clase UPDATE y
// curso/grupo SHARE (CLASS_WRITE); gestión y transiciones conservan grupo UPDATE (WRITE).
// Bloqueos reales de PostgreSQL retenidos por otra conexión; sin temporizaciones.
let f: ClassesTemporalFixture, financial: string;
beforeAll(async () => { f = await classesTemporalFixture(); financial = await financialFingerprint(f.pool); }, 120000);
afterAll(async () => { try { if (f) expect(await financialFingerprint(f.pool)).toBe(financial); } finally { await f?.cleanup(); } });
type Account = { userId: string; sessionId: string };
const actor = (account: Account, role: SessionActor['role'] = 'STUDENT'): SessionActor =>
  ({ userId: account.userId, sessionId: account.sessionId, role, authVersion: 0n });
const permission = (a: SessionActor): ClassesPermission =>
  a.role === 'ADMIN' ? 'classes:manage-all' : a.role === 'TEACHER' ? 'classes:manage-own' : 'classes:participate-enrolled';
const latch = () => { let open!: () => void; const wait = new Promise<void>(resolve => { open = resolve; }); return { open, wait }; };
const outcome = <T>(work: Promise<T>) => work.then(value => ({ ok: true as const, value }), error => ({ ok: false as const, error }));

/** Pool de una conexión con el reloj del fixture: se conoce el pid del que esperaría. */
async function connection() {
  const pool = new Pool({ ...f.pool.options, max: 1 }); f.clock.configure(pool);
  const pid = (await pool.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  return { pool, pid, run: classesFoundation(f.environment, pool) };
}
async function blockedBy(waiter: number, holder: number) {
  for (let attempt = 0; attempt < 150; attempt++) {
    const row = (await f.pool.query<{ blocked: boolean }>(`SELECT wait_event_type='Lock' AND $2::int=ANY(pg_blocking_pids(pid)) AS blocked
      FROM pg_stat_activity WHERE pid=$1`, [waiter, holder])).rows[0];
    if (row?.blocked) return;
    await pause(20);
  }
  throw new Error('No se observó la espera de PostgreSQL esperada.');
}
/** Retiene `FOR <modo>` sobre una fila en otra transacción hasta liberar. */
async function hold(table: string, id: string, mode: 'SHARE' | 'UPDATE' | 'NO KEY UPDATE') {
  const client: PoolClient = await f.pool.connect();
  await client.query('BEGIN');
  await client.query(`SELECT id FROM "${table}" WHERE id=$1 FOR ${mode}`, [id]);
  const pid = (await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  let released = false;
  return { pid, async release() { if (released) return; released = true; try { await client.query('COMMIT'); } finally { client.release(); } } };
}

test('envíos en clases distintas del mismo curso no se esperan; la gestión en una sí detiene a la otra', async () => {
  for (const [firstMode, waits] of [['CLASS_WRITE', false], ['WRITE', true]] as const) {
    const one = await connection(), two = await connection(), gate = latch(), entered = latch();
    // Mismo curso, grupos y clases distintos; cuentas distintas.
    const first = firstMode === 'WRITE' ? actor(f.admin, 'ADMIN') : actor(f.student);
    const firstWork = outcome(one.run.run(first, permission(first), { kind: 'CLASS', id: f.live.id }, firstMode, async () => { entered.open(); await gate.wait; }));
    let secondWork: ReturnType<typeof outcome> | undefined;
    try {
      await Promise.race([entered.wait, firstWork.then(() => { throw new Error('La primera transacción no llegó a su barrera.'); })]);
      const other = actor(f.otherStudent);
      secondWork = outcome(two.run.run(other, permission(other), { kind: 'CLASS', id: f.otherLive.id }, 'CLASS_WRITE', async () => 'otra clase'));
      if (waits) { await blockedBy(two.pid, one.pid); gate.open(); }
      // Sin espera, la segunda termina con la primera todavía abierta.
      expect(await secondWork, firstMode).toEqual({ ok: true, value: 'otra clase' });
      gate.open(); expect(await firstWork).toEqual({ ok: true, value: undefined });
    } finally { gate.open(); await Promise.allSettled([firstWork, secondWork]); await one.pool.end(); await two.pool.end(); }
  }
}, 60000);

const heldCases: readonly { table: 'AcademicCourse' | 'AcademicGroup' | 'ClassSession'; mode: 'SHARE' | 'UPDATE'; run: ClassesMode; waits: boolean }[] = [
  // Quien cambia curso o grupo (cancelación, reasignación, matrícula) sigue deteniendo un envío.
  { table: 'AcademicCourse', mode: 'UPDATE', run: 'CLASS_WRITE', waits: true },
  { table: 'AcademicGroup', mode: 'UPDATE', run: 'CLASS_WRITE', waits: true },
  // Un lector de la misma clase también: la clase sigue en UPDATE.
  { table: 'ClassSession', mode: 'SHARE', run: 'CLASS_WRITE', waits: true },
  // Lectores de otras clases del curso/grupo ya no detienen un envío.
  { table: 'AcademicCourse', mode: 'SHARE', run: 'CLASS_WRITE', waits: false },
  { table: 'AcademicGroup', mode: 'SHARE', run: 'CLASS_WRITE', waits: false },
  // La gestión conserva curso y grupo UPDATE: un lector del grupo la detiene.
  { table: 'AcademicGroup', mode: 'SHARE', run: 'WRITE', waits: true },
  { table: 'AcademicCourse', mode: 'SHARE', run: 'WRITE', waits: true },
];
test.each(heldCases)('$run frente a $table FOR $mode retenido: espera=$waits', async ({ table, mode, run, waits }) => {
  const id = table === 'AcademicCourse' ? f.courseId : table === 'AcademicGroup' ? f.groupId : f.live.id;
  const who = run === 'WRITE' ? actor(f.admin, 'ADMIN') : actor(f.student);
  const target: ClassesTarget = { kind: 'CLASS', id: f.live.id };
  const holder = await hold(table, id, mode), waiter = await connection();
  let work: ReturnType<typeof outcome> | undefined;
  try {
    work = outcome(waiter.run.run(who, permission(who), target, run, async () => 'hecho'));
    if (waits) { await blockedBy(waiter.pid, holder.pid); await holder.release(); }
    expect(await work).toEqual({ ok: true, value: 'hecho' });
  } finally { await holder.release(); await Promise.allSettled([work]); await waiter.pool.end(); }
}, 30000);

test('la gestión de clase no corre bajo CLASS_WRITE ni CLASS_WRITE crea clases', async () => {
  const run = classesFoundation(f.environment, f.pool), admin = actor(f.admin, 'ADMIN');
  const state = async () => (await f.pool.query<{ state: string; revision: string }>('SELECT state,revision::text FROM "ClassSession" WHERE id=$1', [f.live.id])).rows[0];
  const before = await state(); let entered = false;
  await expect(run.run(admin, 'classes:manage-all', { kind: 'CLASS', id: f.live.id }, 'CLASS_WRITE',
    c => c.commands.finish(f.live.id, { commandId: randomUUID(), expectedRevision: before.revision }))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(run.run(admin, 'classes:manage-all', { kind: 'GROUP', id: f.groupId }, 'CLASS_WRITE', async () => { entered = true; }))
    .rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect(entered).toBe(false); expect(await state()).toEqual(before);
});

// Enmienda del paso 2: lecturas (y revalidación de un aula) toman cuenta y sesión FOR SHARE;
// toda escritura conserva FOR UPDATE. Un cambio de cuenta o una revocación (UPDATE, que toma
// FOR NO KEY UPDATE) sigue esperando a una lectura y la lectura a ellos.
const accountCases: readonly { table: 'User' | 'Session'; mode: 'SHARE' | 'NO KEY UPDATE'; run: ClassesMode; waits: boolean }[] = [
  // Otra lectura de la misma cuenta (o el lote de su aula) en curso: ya no se espera.
  { table: 'User', mode: 'SHARE', run: 'READ', waits: false },
  { table: 'Session', mode: 'SHARE', run: 'READ', waits: false },
  // Cambio de rol/estado o revocación en curso: la lectura espera.
  { table: 'User', mode: 'NO KEY UPDATE', run: 'READ', waits: true },
  { table: 'Session', mode: 'NO KEY UPDATE', run: 'READ', waits: true },
  // Un envío conserva cuenta y sesión en exclusiva: espera incluso a un lector.
  { table: 'User', mode: 'SHARE', run: 'CLASS_WRITE', waits: true },
  { table: 'Session', mode: 'SHARE', run: 'CLASS_WRITE', waits: true },
];
test.each(accountCases)('$run frente a $table FOR $mode del propio alumno: espera=$waits', async ({ table, mode, run, waits }) => {
  const who = actor(f.student), id = table === 'User' ? f.student.userId : f.student.sessionId;
  const holder = await hold(table, id, mode), waiter = await connection();
  let work: ReturnType<typeof outcome> | undefined;
  try {
    work = outcome(waiter.run.run(who, permission(who), { kind: 'CLASS', id: f.live.id }, run, async () => 'hecho'));
    if (waits) { await blockedBy(waiter.pid, holder.pid); await holder.release(); }
    expect(await work).toEqual({ ok: true, value: 'hecho' });
  } finally { await holder.release(); await Promise.allSettled([work]); await waiter.pool.end(); }
}, 30000);

test('una lectura en curso detiene cambios de cuenta y revocaciones, no otras lecturas', async () => {
  const one = await connection(), gate = latch(), entered = latch(), who = actor(f.student);
  const work = outcome(one.run.run(who, permission(who), { kind: 'CLASS', id: f.live.id }, 'READ', async () => { entered.open(); await gate.wait; }));
  const probe = await f.pool.connect();
  try {
    await Promise.race([entered.wait, work.then(() => { throw new Error('La lectura no llegó a su barrera.'); })]);
    await probe.query('BEGIN');
    for (const [table, id] of [['User', f.student.userId], ['Session', f.student.sessionId]] as const) {
      await probe.query(`SELECT id FROM "${table}" WHERE id=$1 FOR SHARE NOWAIT`, [id]);
      await probe.query('SAVEPOINT probe');
      await expect(probe.query(`SELECT id FROM "${table}" WHERE id=$1 FOR NO KEY UPDATE NOWAIT`, [id])).rejects.toMatchObject({ code: '55P03' });
      await probe.query('ROLLBACK TO SAVEPOINT probe');
    }
  } finally { await probe.query('ROLLBACK'); probe.release(); gate.open(); }
  expect(await work).toEqual({ ok: true, value: undefined });
  await one.pool.end();
}, 30000);

test.each([['SHARE', false], ['NO KEY UPDATE', true]] as const)('revalidación de un aula frente a cuenta y sesión FOR %s de un miembro: espera=%s', async (mode, waits) => {
  const waiter = await connection(), sessions = new PostgresSessionStore(waiter.pool);
  const revalidate = createClassesMemberRevalidation(waiter.pool, {
    revalidateManyInTransaction: sessions.revalidateManyInTransaction.bind(sessions),
    offering: client => createClassesGroupParticipant(client, new PostgresTeachingDirectory(client)),
    enrollment: createClassesEnrollmentParticipant,
  });
  const account = await hold('User', f.student.userId, mode), session = await hold('Session', f.student.sessionId, mode);
  let work: ReturnType<typeof outcome> | undefined;
  try {
    work = outcome(revalidate(f.live.id, [{ actor: actor(f.student), permission: 'classes:participate-enrolled' }]));
    if (waits) { await blockedBy(waiter.pid, account.pid); await account.release(); await session.release(); }
    expect(await work).toEqual({ ok: true, value: [true] });
  } finally { await account.release(); await session.release(); await Promise.allSettled([work]); await waiter.pool.end(); }
}, 30000);
