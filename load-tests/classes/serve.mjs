import 'reflect-metadata';
import { readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../apps/api/dist/src/app.module.js';
import { configureTransport } from '../../apps/api/dist/src/http/transport.js';
import { loadEnvironment } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
import { assertTarget, manifest } from './prepare.mjs';

const environment = loadEnvironment(), database = createDatabase(environment);
await assertTarget(environment, database.pool);
const fixture = manifest();
// Igual que main.ts: init() conecta el socket de clases antes de escuchar.
const app = await NestFactory.create(AppModule.forRoot(environment, database), { logger: false, bodyParser: false });
const statuses = new Map();
app.use((req, res, next) => {
  res.once('finish', () => {
    const route = req.path.replace(/[0-9a-f-]{36}/gi, ':id');
    const key = `${req.method} ${route} ${res.statusCode}`;statuses.set(key, (statuses.get(key) ?? 0) + 1);
  });
  next();
});
configureTransport(app, environment);
await app.init();
await app.listen(3000, '0.0.0.0');
writeFileSync('/load-private/settings.json', JSON.stringify({ at: new Date().toISOString(), node: process.version,
  postgres: (await database.pool.query('SHOW server_version')).rows[0].server_version,
  pool: environment.poolMax, users: fixture.count, liveClasses: fixture.groups.length,
  socketLimits: environment.classes ?? null }), { mode: 0o600 });

const lag = monitorEventLoopDelay({ resolution: 20 });lag.enable();
let pending = false, stopped = false;
async function sample() {
  const db = (await database.pool.query(`SELECT
    (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database() AND state='active') AS active,
    (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock') AS "lockWaiters",
    (SELECT count(*)::int FROM "ClassMessage") AS messages,
    (SELECT xact_commit::text FROM pg_stat_database WHERE datname=current_database()) AS commits`)).rows[0];
  const event = { at: new Date().toISOString(), db,
    pool: { total: database.pool.totalCount, idle: database.pool.idleCount, waiting: database.pool.waitingCount },
    memoryCurrent: Number(readFileSync('/sys/fs/cgroup/memory.current', 'utf8')),
    lagP99Ms: lag.percentile(99) / 1e6, statuses: Object.fromEntries(statuses) };
  lag.reset();
  appendFileSync('/load-private/server.jsonl', JSON.stringify(event) + '\n', { mode: 0o600 });
}
const timer = setInterval(() => {
  if (pending || stopped) return;
  pending = true;
  void sample().catch(() => {}).finally(() => { pending = false; });
}, 1000);
async function shutdown() {
  if (stopped) return;
  stopped = true; clearInterval(timer);
  await app.close(); await database.close();
}
process.once('SIGTERM', () => { void shutdown(); });
process.once('SIGINT', () => { void shutdown(); });
