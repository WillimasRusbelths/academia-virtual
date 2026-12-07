import { randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync, readFileSync } from 'node:fs';
import { loadEnvironment } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
import { assertFixtureEnvironment } from '../../apps/api/dist/src/infrastructure/testing/identity-fixtures.js';
import { createPasswordCredentials, accessSecrets } from '../../apps/api/dist/src/modules/identity/infrastructure/credentials.js';
import { postgresInstantParameter } from '../../apps/api/dist/src/modules/enrollment/infrastructure/temporal.js';
import { fixtures as externalFixtures, profile as externalProfile, runId as externalRunId } from '../azure-classes/contract.mjs';

/** Un grupo admite como máximo 50 alumnos: N usuarios son ceil(N/50) clases LIVE simultáneas. */
export const GROUP_SIZE = 50;
export const ALLOWED_USERS = [10, 50, 100, 250, 500];

/** Ensayo externo en la VM (Azure): población derivada de la semilla privada y marca por intento. */
export const external = () => process.env.LOAD_PROFILE === externalProfile;

export async function assertTarget(environment, pool) {
  assertFixtureEnvironment(environment);
  if (environment.databaseSchema !== 't_load_classes') throw new Error('Schema de carga no permitido.');
  const r = (await pool.query(`SELECT current_database() AS db,current_schema() AS schema,
    shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()`)).rows[0];
  const marker = external() ? 'classes-load-external:' + externalRunId(process.env.LOAD_RUN_ID) : 'classes-load-isolated';
  if (r.db !== 'academia_v00_test' || r.schema !== 't_load_classes' || r.marker !== marker)
    throw new Error('Destino aislado no verificado.');
}

export const manifestPath = '/load-private/fixtures.json';
export function manifest() { return JSON.parse(readFileSync(manifestPath, 'utf8')); }

/** Matrícula ENROLLED vigente con los mismos hechos que tests/support/enrollment-maintenance.ts. */
async function enroll(client, student, group, courseId, at) {
  const confirmedAt = postgresInstantParameter(at - 1000000n), expiresAt = postgresInstantParameter(at + 86399000000n);
  const verifiedAt = postgresInstantParameter(at);
  const requestId = randomUUID(), orderId = randomUUID(), itemId = randomUUID(), paymentId = randomUUID();
  const schedule = JSON.stringify([{ dayOfWeek: 1, startTime: '18:00', endTime: '19:00' }]);
  await client.query(`INSERT INTO "ReservationRequest" (id,"studentId","intentionId","selectionDigest","groupIds","admittedAt","admissionSequence",
    "actorSessionReference","authVersion",state,"decisionCode","decidedAt")
    VALUES ($1,$2,$3,$4,$5,$6,nextval('"ReservationRequest_admissionSequence_seq"'),$7,0,'CONFIRMED','RESERVATION_CONFIRMED',$6)`,
  [requestId, student.id, randomUUID(), randomBytes(32), [group.id], confirmedAt, randomUUID()]);
  await client.query(`INSERT INTO "EnrollmentOrder" (id,"studentId","requestId",currency,"totalMinor",state,revision,"confirmedAt","expiresAt")
    VALUES ($1,$2,$3,'PEN',12500,'ENROLLED',1,$4,$5)`, [orderId, student.id, requestId, confirmedAt, expiresAt]);
  await client.query(`INSERT INTO "EnrollmentOrderItem" (id,"orderId","courseId","groupId","priceMinor","courseName","groupName","periodStart","periodEnd",
    "timeZone","groupStartAt","enrollmentValidUntil","scheduleSnapshot")
    VALUES ($1,$2,$3,$4,12500,'Curso de carga de clases',$5,'2090-01-02','2090-03-31','America/Lima','2090-01-02T05:00:00.000000Z','2090-04-01T05:00:00.000000Z',$6)`,
  [itemId, orderId, courseId, group.id, group.name, schedule]);
  await client.query(`INSERT INTO "SeatReservation" (id,"orderItemId",state) VALUES ($1,$2,'CONVERTED')`, [randomUUID(), itemId]);
  await client.query(`INSERT INTO "VerifiedPayment" (id,"providerScope","providerPaymentId","orderId","amountUnits","amountScale",currency,"merchantReference",
    "verificationFinishedAt","reconciliationState","normalizedEvidenceReference")
    VALUES ($1,'fixture/provider/merchant/sandbox',$2,$3,12500,2,'PEN',$4,$5,'APPLIED','classes-load')`,
  [paymentId, randomUUID(), orderId, 'classes-load-' + orderId, verifiedAt]);
  await client.query(`INSERT INTO "Enrollment" (id,"orderItemId","studentId","courseId","groupId","paymentId","confirmedAt","originalPeriodStart","originalPeriodEnd",
    "timeZone","scheduleSnapshot","validUntil")
    VALUES ($1,$2,$3,$4,$5,$6,$7,'2090-01-02','2090-03-31','America/Lima',$8,'2090-04-01T05:00:00.000000Z')`,
  [randomUUID(), itemId, student.id, courseId, group.id, paymentId, verifiedAt, schedule]);
}

async function prepare() {
  const environment = loadEnvironment(), db = createDatabase(environment);
  try {
    await assertTarget(environment, db.pool);
    const count = Number(process.env.LOAD_USERS);
    if (!ALLOWED_USERS.includes(count)) throw new Error('Población no permitida.');
    if ((await db.pool.query('SELECT count(*)::int AS n FROM "User"')).rows[0].n) throw new Error('La preparación exige una base aislada vacía.');
    const credentials = await createPasswordCredentials();
    // Externo: mismas cuentas que calcula el generador de GitHub a partir de la semilla privada.
    const derived = external() ? externalFixtures(process.env) : null;
    if (derived && derived.count !== count) throw new Error('Población no coincide con la semilla.');
    const runId = derived?.runId ?? randomUUID(), courseId = derived?.courseId ?? randomUUID(), teacherId = derived?.teacherId ?? randomUUID();
    const groups = derived?.groups ?? Array.from({ length: Math.ceil(count / GROUP_SIZE) }, (_, i) => ({ id: randomUUID(), classId: randomUUID(), name: `Grupo de clases ${i + 1}` }));
    const accounts = derived?.accounts.map(({ id, email, password, classId }) => ({ id, email, password, classId }))
      ?? Array.from({ length: count }, (_, index) => ({ id: randomUUID(), email: `classes-${runId}-${index}@example.test`,
        password: accessSecrets.issue().secret, classId: groups[Math.floor(index / GROUP_SIZE)].classId }));
    writeFileSync(manifestPath, JSON.stringify({ runId, count, courseId, teacherId, groups, accounts }), { mode: 0o600, flag: 'wx' });
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO "User" (id,name,email,"emailCanonical",role,status,"emailVerifiedAt","passwordHash","mustSetPassword")
        VALUES ($1,'Docente sintético de carga',$2,$2,'TEACHER','ACTIVE',clock_timestamp(),$3,false)`,
      [teacherId, `${teacherId}@example.test`, await credentials.hash(accessSecrets.issue().secret)]);
      for (const a of accounts) await client.query(`INSERT INTO "User" (id,name,email,"emailCanonical",role,status,"emailVerifiedAt","passwordHash","mustSetPassword")
        VALUES ($1,'Alumno sintético de carga',$2,$2,'STUDENT','ACTIVE',clock_timestamp(),$3,false)`, [a.id, a.email, await credentials.hash(a.password)]);
      await client.query(`INSERT INTO "AcademicCourse" (id,name,description) VALUES ($1,'Curso de carga de clases','Datos sintéticos')`, [courseId]);
      for (const g of groups) await client.query(`INSERT INTO "AcademicGroup" (id,"courseId",name,"teacherUserId",capacity,"periodStart","periodEnd")
        VALUES ($1,$2,$3,$4,$5,'2090-01-02','2090-03-31')`, [g.id, courseId, g.name, teacherId, GROUP_SIZE]);
      const at = BigInt((await client.query('SELECT (extract(epoch FROM clock_timestamp())*1000000)::numeric(30,0)::text AS at')).rows[0].at);
      for (const [index, a] of accounts.entries()) await enroll(client, a, groups[Math.floor(index / GROUP_SIZE)], courseId, at);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    // Las clases pasan a LIVE después de matricular, igual que en el producto (no hay retroceso de reloj).
    for (const g of groups) {
      await db.pool.query(`INSERT INTO "ClassSession" (id,"groupId",title,"createdBy","updatedBy") VALUES ($1,$2,'Clase en vivo de carga',$3,$3)`, [g.classId, g.id, teacherId]);
      await db.pool.query(`WITH instant AS MATERIALIZED (SELECT GREATEST(clock_timestamp(),(SELECT "updatedAt" FROM "ClassSession" WHERE id=$1)) AS at)
        UPDATE "ClassSession" SET state='LIVE',"startedAt"=instant.at,"updatedAt"=instant.at,revision=2 FROM instant WHERE id=$1`, [g.classId]);
    }
    console.log(JSON.stringify({ prepared: count, liveClasses: groups.length, groupSize: GROUP_SIZE }));
  } finally { await db.close(); }
}
if (process.argv[1]?.endsWith('/prepare.mjs') || process.argv[1]?.endsWith('\\prepare.mjs'))
  prepare().catch(error => { console.error('Preparación no completada:', error?.code ?? '', String(error?.message ?? '').slice(0, 200)); process.exitCode = 1; });
