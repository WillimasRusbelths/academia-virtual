import { randomUUID } from 'node:crypto';
import { writeFileSync, readFileSync } from 'node:fs';
import { loadEnvironment } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
import { assertFixtureEnvironment } from '../../apps/api/dist/src/infrastructure/testing/identity-fixtures.js';
import { createPasswordCredentials, accessSecrets } from '../../apps/api/dist/src/modules/identity/infrastructure/credentials.js';
import { fixtures as externalFixtures, population, profile, runId } from '../azure-enrollment/contract.mjs';

export async function assertTarget(environment, pool) {
  assertFixtureEnvironment(environment);
  if (environment.databaseSchema !== 't_load_enrollment') throw new Error('Schema de carga no permitido.');
  const r = (await pool.query(`SELECT current_database() AS db,current_schema() AS schema,
    shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()`)).rows[0];
  const marker=process.env.LOAD_PROFILE===profile?'enrollment-load-external:'+runId(process.env.LOAD_RUN_ID):'enrollment-load-isolated';
  if (r.db !== 'academia_v00_test' || r.schema !== 't_load_enrollment' || r.marker !== marker)
    throw new Error('Destino aislado no verificado.');
}

export const manifestPath = '/load-private/fixtures.json';
export function manifest() { return JSON.parse(readFileSync(manifestPath, 'utf8')); }

async function prepare() {
  const environment = loadEnvironment(), db = createDatabase(environment);
  try {
    await assertTarget(environment, db.pool);
    const count = Number(process.env.LOAD_USERS);
    const external=process.env.LOAD_PROFILE===profile;
    if (external)population(process.env.LOAD_USERS);
    else if (![2, 50, 100].includes(count)) throw new Error('Población inicial no permitida.');
    const existing = (await db.pool.query('SELECT count(*)::int AS n FROM "User"')).rows[0].n;
    if (existing) throw new Error('La preparación exige una base aislada vacía.');
    const credentials = await createPasswordCredentials();
    const derived=external?externalFixtures(process.env):null;
    const runId = derived?.runId??randomUUID(), courseId = derived?.courseId??randomUUID(), teacherId = derived?.teacherId??randomUUID(), adminId = derived?.adminId??randomUUID();
    const accounts = derived?.accounts??Array.from({ length: count }, (_, index) => ({ id: randomUUID(),
      email: `load-${runId}-${index}@example.test`, password: accessSecrets.issue().secret,
      intentionId: randomUUID(), groupId: null }));
    const groups = derived?.groups??Array.from({ length: Math.ceil(count / 10) }, () => ({ id: randomUUID(), capacity: 10 }));
    if(!external)accounts.forEach((a, i) => { a.groupId = groups[Math.floor(i / 10)].id; });
    writeFileSync(manifestPath, JSON.stringify({ runId, count, courseId, teacherId, adminId, accounts, groups }), { mode: 0o600, flag: 'wx' });
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      for (const [id, role] of [[adminId, 'ADMIN'], [teacherId, 'TEACHER']]) {
        const password = accessSecrets.issue().secret;
        await client.query(`INSERT INTO "User" (id,name,email,"emailCanonical",role,status,"emailVerifiedAt","passwordHash","mustSetPassword")
          VALUES ($1,'Persona sintética de carga',$2,$2,$3,'ACTIVE',clock_timestamp(),$4,false)`,
        [id, `${id}@example.test`, role, await credentials.hash(password)]);
      }
      for (const a of accounts) await client.query(`INSERT INTO "User" (id,name,email,"emailCanonical",role,status,"emailVerifiedAt","passwordHash","mustSetPassword")
        VALUES ($1,'Alumno sintético de carga',$2,$2,'STUDENT','ACTIVE',clock_timestamp(),$3,false)`, [a.id, a.email, await credentials.hash(a.password)]);
      await client.query(`INSERT INTO "AcademicCourse" (id,name,description,state) VALUES ($1,'Curso de carga aislado','Datos sintéticos','PUBLISHED')`, [courseId]);
      const version = (await client.query('SELECT "eligibilityVersion" FROM "AcademicTeacherDirectory" WHERE "userId"=$1', [teacherId])).rows[0].eligibilityVersion;
      for (const [i, g] of groups.entries()) {
        await client.query(`INSERT INTO "AcademicGroup" (id,"courseId",name,state,capacity,"periodStart","periodEnd","teacherUserId","publishedTeacherUserId","publishedTeacherEligibilityVersion")
          VALUES ($1,$2,$3,'PUBLISHED',$4,'2090-01-02','2090-03-31',$5,$5,$6)`, [g.id, courseId, `Grupo sintético ${i + 1}`, g.capacity, teacherId, version]);
        await client.query('INSERT INTO "AcademicSlot" ("groupId","dayOfWeek","startMinute","endMinute") VALUES ($1,1,1080,1140)', [g.id]);
      }
      await client.query(`INSERT INTO "CoursePrice" ("courseId","amountMinor",currency,revision,"changedBy") VALUES ($1,12500,'PEN',1,$2)`, [courseId, adminId]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    console.log(JSON.stringify({ prepared: count, groups: groups.length, sessionsCreated: 0 }));
  } finally { await db.close(); }
}
if (process.argv[1]?.endsWith('/prepare.mjs') || process.argv[1]?.endsWith('\\prepare.mjs'))
  prepare().catch(() => { console.error('Preparación no completada; detalles privados omitidos.'); process.exitCode = 1; });
