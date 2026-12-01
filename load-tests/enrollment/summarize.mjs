import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const directory = path.resolve(process.argv[2] ?? '');
if (!directory.includes(path.join('load-test-results', 'enrollment') + path.sep)) throw new Error('Directorio de resultados no permitido.');
const read = name => existsSync(path.join(directory, name)) ? JSON.parse(readFileSync(path.join(directory, name), 'utf8')) : null;
const run = read('run.json'), k6 = read('k6-summary.json'), invariants = read('invariants.json'), diagnostic = read('enrollment-diagnostics.json');
const samples = existsSync(path.join(directory, 'server.jsonl')) ? readFileSync(path.join(directory, 'server.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
const max = get => samples.length ? Math.max(...samples.map(get)) : null;
const metrics = Object.fromEntries(['login_ms', 'read_ms', 'admission_ms', 'confirmation_ms', 'unexpected_errors', 'users_authenticated', 'users_confirmed', 'idempotent_replays', 'http_reqs', 'iterations', 'vus', 'vus_max', 'checks']
  .map(name => [name, k6?.metrics?.[name] ?? null]));
const failedThresholds = Object.entries(k6?.metrics ?? {}).flatMap(([metric, data]) => Object.entries(data.thresholds ?? {}).filter(([, r]) => !r.ok).map(([threshold]) => ({ metric, threshold })));
const output = { run, settings: read('settings.json'), hostBefore: read('host-before.json'), hostAfter: read('host-after.json'),
  functionalPassed: !!invariants?.passed && ['users_authenticated', 'users_confirmed', 'idempotent_replays'].every(name => metrics[name]?.values?.count === run?.users)
    && metrics.checks?.values?.fails === 0 && metrics.unexpected_errors?.values?.rate === 0,
  diagnosticReferencesPassed: !run?.failure && !read('stop.json') && run?.k6Exit === 0 && failedThresholds.length === 0,
  metrics, failedThresholds, invariants,
  observations: { samples: samples.length, recentUsersMax: max(s => s.counts.recentUsers),
    samplesWithAllUsersRecent: samples.filter(s => s.counts.recentUsers === run?.users).length,
    queuedMax: max(s => s.counts.queued), confirmedMax: max(s => s.counts.confirmed),
    poolWaitingMax: max(s => s.pool.waiting), lockWaitersMax: max(s => s.activity.lockWaiters),
    apiMemoryMaxBytes: max(s => s.memoryCurrent), eventLoopP99MaxMs: max(s => s.process.lag.p99Ms),
    hashWaitMaxMs: max(s => s.hash.waitMaxMs), routes: diagnostic?.metrics ?? null },
  stop: read('stop.json'), limitations: ['Referencia local instrumentada en laptop compartida', 'No acredita 2500 matrícula ni 500 clases',
    'Solo reservas sin pagos: no valida toda la matrícula', 'No hay población de 15000 ni pico al último cupo', 'Latencias propuestas, D10 sin aprobar',
    'SQL y pool instrumentados; clasificación agregada por operación y tipo, sin planes ni parámetros por sentencia',
    'Muestras con todos recientes no prueban continuidad completa de meseta'] };
writeFileSync(path.join(directory, 'summary.json'), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ users: run?.users, functionalPassed: output.functionalPassed, diagnosticReferencesPassed: output.diagnosticReferencesPassed,
  failedThresholds, observations: { ...output.observations, routes: undefined } }, null, 2));
