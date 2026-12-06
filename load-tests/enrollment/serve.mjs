import 'reflect-metadata';
import { readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../apps/api/dist/src/app.module.js';
import { configureTransport } from '../../apps/api/dist/src/http/transport.js';
import { loadEnvironment } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
import { credentialMetrics, ARGON2_PARAMETERS } from '../../apps/api/dist/src/modules/identity/infrastructure/credentials.js';
import { Diagnostics } from '../identity/diagnostics.ts';
import { enrollmentRoute, enrollmentQueryClass, enrollmentBlockers, enrollmentLeaseClass } from './diagnostics.ts';
import { stopReason, databaseActivity } from '../identity/observe.ts';
import { assertTarget, manifest } from './prepare.mjs';

const environment = loadEnvironment(), database = createDatabase(environment);
await assertTarget(environment, database.pool);
const fixture = manifest(), diagnostics = new Diagnostics('enrollment', event => {
  appendFileSync('/load-private/failures.jsonl', JSON.stringify({ at: new Date().toISOString(), ...event }) + '\n', { mode: 0o600 });
}, { route: enrollmentRoute, queryClass: enrollmentQueryClass, leaseClass: enrollmentLeaseClass });
diagnostics.install(database.pool);
const app = await NestFactory.create(AppModule.forRoot(environment, database), { logger: false, bodyParser: false });
// Actividad real por alumno sintético (IP que Caddy pone en X-Forwarded-For): último 2xx en /api/v1.
// Solo en memoria y sin identificadores en disco; cuenta activos dentro de ACTIVE_WINDOW_MS.
const ACTIVE_WINDOW_MS = 75_000, lastSeen = new Map();
app.use((req, res, next) => {
  res.once('finish', () => {
    const client = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
    if (client && res.statusCode >= 200 && res.statusCode < 300 && req.path.startsWith('/api/v1/')) lastSeen.set(client, Date.now());
    if (res.statusCode >= 400) appendFileSync('/load-private/failures.jsonl', JSON.stringify({
      at: new Date().toISOString(), status: res.statusCode,
      operation: req.path === '/api/v1/enrollment/offerings' ? 'offerings' : 'other',
    }) + '\n', { mode: 0o600 });
  });
  diagnostics.middleware(req, res, next);
});
configureTransport(app, environment);
await app.listen(3000, '0.0.0.0');
writeFileSync('/load-private/settings.json', JSON.stringify({ at: new Date().toISOString(), node: process.version,
  sourceSha256: Object.fromEntries(['apps/api/src/modules/enrollment/infrastructure/dispatch.ts',
    'apps/api/src/modules/enrollment/infrastructure/queries.ts', 'apps/api/src/infrastructure/database/enrollment-transaction.ts', 'load-tests/enrollment/scenario.js',
    'load-tests/enrollment/compose.yml', 'load-tests/enrollment/diagnostics.ts', 'load-tests/identity/diagnostics.ts',
    'apps/api/src/infrastructure/database/account-connection.ts','apps/api/src/infrastructure/database/account-transaction.ts',
    'load-tests/enrollment/serve.mjs'].map(file => [file, createHash('sha256').update(readFileSync('/workspace/' + file)).digest('hex')])),
  lockSha256: createHash('sha256').update(readFileSync('/workspace/package-lock.json')).digest('hex'),
  postgres: (await database.pool.query('SHOW server_version')).rows[0].server_version,
  pool: environment.poolMax, sessionActivityRefreshMs: environment.sessionActivityRefreshMs ?? 0,
  cpus: { api: Number(process.env.LOAD_API_CPUS) || null, db: Number(process.env.LOAD_DB_CPUS) || null }, argon2: ARGON2_PARAMETERS, users: fixture.count,
  instrumentation: 'Operaciones, transacciones y préstamos físicos por identidad/matrícula; monitor separado comparte pool; sin SQL/IDs' }), { mode: 0o600 });
let pending = false, stopped = false;
async function sample() {
  const activity = await databaseActivity(database.pool);
  const blockers = await enrollmentBlockers(database.pool);
  const counts = (await database.pool.query(`SELECT
    (SELECT count(DISTINCT s."userId")::int FROM "Session" s JOIN "User" u ON u.id=s."userId"
      WHERE s."revokedAt" IS NULL AND s."absoluteExpiresAt">clock_timestamp()
      AND s."lastAcceptedAt">clock_timestamp()-interval '15 seconds' AND s."authVersion"=u."authVersion"
      AND u.status='ACTIVE' AND u."emailVerifiedAt" IS NOT NULL AND NOT u."mustSetPassword") AS "recentUsers",
    (SELECT count(*)::int FROM "ReservationRequest" WHERE state='ADMITTED') AS queued,
    (SELECT count(*)::int FROM "ReservationRequest" WHERE state='CONFIRMED') AS confirmed,
    (SELECT count(*)::int FROM "ReservationRequest" WHERE state='REJECTED') AS rejected`)).rows[0];
  if (lastSeen.size > 0) {
    const since = Date.now() - ACTIVE_WINDOW_MS;
    counts.activeUsers = [...lastSeen.values()].filter(at => at >= since).length;
  }
  const memoryCurrent = Number(readFileSync('/sys/fs/cgroup/memory.current', 'utf8'));
  const memoryLimit = Number(readFileSync('/sys/fs/cgroup/memory.max', 'utf8'));
  const hash = credentialMetrics();
  const event = { at: new Date().toISOString(), activity, blockers, counts, memoryCurrent, memoryLimit, hash,
    pool: { total: database.pool.totalCount, idle: database.pool.idleCount, waiting: database.pool.waitingCount }, process: diagnostics.sample() };
  appendFileSync('/load-private/server.jsonl', JSON.stringify(event) + '\n', { mode: 0o600 });
  const reason = stopReason(hash.waitMaxMs, memoryCurrent, memoryLimit);
  if (reason) { writeFileSync('/load-private/stop.json', JSON.stringify({ reason, at: event.at }), { mode: 0o600 }); await shutdown(); }
}
const timer = setInterval(() => {
  if (pending || stopped) return;
  pending = true;
  void diagnostics.operation('monitor',sample).catch(async () => {
    writeFileSync('/load-private/stop.json', JSON.stringify({ reason: 'MONITOR_UNAVAILABLE', at: new Date().toISOString() }), { mode: 0o600 });
    await shutdown();
  }).finally(() => { pending = false; });
}, 1000);
async function shutdown() {
  if (stopped) return;
  stopped = true; clearInterval(timer);
  await app.close(); diagnostics.write(); await database.close();
}
process.once('SIGTERM', () => { void shutdown(); });
process.once('SIGINT', () => { void shutdown(); });
