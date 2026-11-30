import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { loadEnvironment } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
import { createPasswordCredentials } from '../../apps/api/dist/src/modules/identity/infrastructure/credentials.js';

const environment = loadEnvironment();
if (environment.appEnv !== 'development' || process.env.MP_SANDBOX_DEMO !== '1'
    || environment.appOrigin !== 'http://localhost:5175'
    || new URL(environment.databaseUrl).pathname !== '/academia_dev') throw new Error('Destino de demo no permitido.');
const db = createDatabase(environment), filename = '/mp-private/access.json';
try {
  const count = (await db.pool.query('SELECT count(*)::int AS n FROM "User"')).rows[0].n;
  if (count) {
    if (!existsSync(filename)) throw new Error('La base contiene datos y falta su acceso privado. Se conserva sin cambios.');
    console.log('Demo existente conservada.');
  } else {
    const passwords = await createPasswordCredentials();
    const accounts = [
      { role: 'ADMIN', name: 'Administración demo', email: 'admin-mp@example.test' },
      { role: 'TEACHER', name: 'Docente demo', email: 'docente-mp@example.test' },
      { role: 'STUDENT', name: 'Alumno laboratorio', email: 'laboratorio-mp@example.test' },
      { role: 'STUDENT', name: 'Alumno presentación', email: 'presentacion-mp@example.test' },
    ].map(a => ({ ...a, id: randomUUID(), password: randomBytes(24).toString('base64url') }));
    const courseId = randomUUID(), groupId = randomUUID();
    // Guardar antes del commit permite recuperar el acceso aun si se interrumpe el proceso.
    writeFileSync(filename, JSON.stringify({ accounts, courseId, groupId }, null, 2), { mode: 0o600 });
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      for (const a of accounts) await client.query(`INSERT INTO "User"
        (id,name,email,"emailCanonical",role,status,"emailVerifiedAt","passwordHash","mustSetPassword")
        VALUES ($1,$2,$3,$3,$4,'ACTIVE',clock_timestamp(),$5,false)`,
      [a.id, a.name, a.email, a.role, await passwords.hash(a.password)]);
      await client.query(`INSERT INTO "AcademicCourse" (id,name,description,state)
        VALUES ($1,'Curso de demostración Mercado Pago','Pagos simulados para las dos presentaciones','PUBLISHED')`, [courseId]);
      const version = (await client.query('SELECT "eligibilityVersion" FROM "AcademicTeacherDirectory" WHERE "userId"=$1', [accounts[1].id])).rows[0].eligibilityVersion;
      await client.query(`INSERT INTO "AcademicGroup" (id,"courseId",name,state,capacity,"periodStart","periodEnd",
        "teacherUserId","publishedTeacherUserId","publishedTeacherEligibilityVersion")
        VALUES ($1,$2,'Grupo demo','PUBLISHED',10,'2090-01-02','2090-03-31',$3,$3,$4)`, [groupId, courseId, accounts[1].id, version]);
      await client.query('INSERT INTO "AcademicSlot" ("groupId","dayOfWeek","startMinute","endMinute") VALUES ($1,1,1080,1140)', [groupId]);
      await client.query(`INSERT INTO "CoursePrice" ("courseId","amountMinor",currency,revision,"changedBy")
        VALUES ($1,12500,'PEN',1,$2)`, [courseId, accounts[0].id]);
      await client.query('COMMIT');
      console.log('Demo creada: dos alumnos, un curso y precio de prueba S/ 125.00.');
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
} finally { await db.close(); }
