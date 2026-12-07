import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { aggregate } from './diagnostics.mjs';
const directory = path.resolve(process.argv[2] ?? '');
if (!directory.includes(path.join('load-test-results', 'classes') + path.sep)) throw new Error('Directorio de resultados no permitido.');
const read = name => existsSync(path.join(directory, name)) ? JSON.parse(readFileSync(path.join(directory, name), 'utf8')) : null;
const run = read('run.json'), k6 = read('k6-summary.json');
const samples = existsSync(path.join(directory, 'server.jsonl')) ? readFileSync(path.join(directory, 'server.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
const max = get => samples.length ? Math.max(...samples.map(get)) : null;
const trend = name => { const v = k6?.metrics?.[name]?.values; return v ? { p95: Math.round(v['p(95)']), med: Math.round(v.med), max: Math.round(v.max) } : null; };
const count = name => k6?.metrics?.[name]?.values?.count ?? null;
const failedThresholds = Object.entries(k6?.metrics ?? {}).flatMap(([metric, data]) => Object.entries(data.thresholds ?? {}).filter(([, r]) => !r.ok).map(([threshold]) => ({ metric, threshold })));
const first = samples[0], last = samples.at(-1);
const seconds = first && last ? (Date.parse(last.at) - Date.parse(first.at)) / 1000 : 0;
const output = { run, settings: read('settings.json'), failedThresholds,
  counts: { users_authenticated: count('users_authenticated'), sockets_connected: count('sockets_connected'), sockets_dropped_early: count('sockets_dropped_early'),
    socket_errors: count('socket_errors'), sync_notices: count('sync_notices'), messages_sent: count('messages_sent'), messages_received: count('messages_received'),
    http_reqs: count('http_reqs'), unexpected_error_rate: k6?.metrics?.unexpected_errors?.values?.rate ?? null },
  latencies: Object.fromEntries(['login_ms', 'snapshot_ms', 'connect_ms', 'changes_ms', 'send_ms', 'delivery_ms'].map(n => [n, trend(n)])),
  server: { samples: samples.length, poolWaitingMax: max(s => s.pool.waiting), activeQueriesMax: max(s => s.db.active), lockWaitersMax: max(s => s.db.lockWaiters),
    apiMemoryMaxBytes: max(s => s.memoryCurrent), eventLoopP99MaxMs: max(s => s.lagP99Ms),
    commitsPerSecond: seconds ? Math.round((Number(last.db.commits) - Number(first.db.commits)) / seconds) : null, routes: last?.statuses ?? null,
    idleInTransactionMax: max(s => s.db.idleInTransaction ?? 0) },
  // Esperas muestreadas cada segundo (CPU = activa sin evento de espera) y SQL agregado de pg_stat_statements.
  diagnostics: { ...aggregate(samples), statements: read('statements.json') },
  limitations: ['Laptop compartida: API, PostgreSQL y k6 en la misma máquina', 'Sin video ni moderación', 'Pool de 10 conexiones, una sola réplica'] };
writeFileSync(path.join(directory, 'summary.json'), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ users: run?.users, failedThresholds, counts: output.counts, latencies: output.latencies, server: { ...output.server, routes: undefined } }, null, 2));
const line = (share, text) => `  ${(share * 100).toFixed(1).padStart(5)} %  ${text}`;
const { waits, blocked, statements } = output.diagnostics;
console.log(`Esperas (${waits.observations} observaciones en ${output.diagnostics.samples} muestras):`);
for (const row of waits.top.slice(0, 10)) console.log(line(row.share, row.key));
console.log(`Bloqueado por (${blocked.observations} pares):`);
for (const row of blocked.top.slice(0, 8)) console.log(line(row.share, row.key));
if (statements) {
  console.log(`SQL por tiempo total (${statements.totalMs} ms):`);
  for (const row of statements.statements.slice(0, 12)) console.log(line(row.share, `${row.calls} llamadas, media ${row.meanMs} ms | ${row.query.slice(0, 110)}`));
}
