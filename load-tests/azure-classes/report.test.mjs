import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fit, ARM_LIMIT } from './report.mjs';
import { remoteReport, accepted } from './finish.mjs';

const query = n => `SELECT id FROM "ClassSession" WHERE id=ANY($1::uuid[]) ORDER BY id FOR SHARE /* ${n} */ `.repeat(3);
const row = n => ({ query: query(n), calls: 1000 + n, totalMs: 2000.5, meanMs: 2.101, dirtied: 0, walBytes: 0, share: 0.1 });
const ranking = make => ({ observations: 9000, top: Array.from({ length: 12 }, (_, i) => ({ key: make(i), count: 900 - i, share: 0.1 })) });
const report = {
  runId: 'load-47907137100-1', users: 500, sourceSha: 'e'.repeat(40), vmStop: null,
  server: { samples: 600, poolWaitingMax: 400, routes: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`GET /api/v1/classes/route-${i} 200`, 12345])),
    containers: Object.fromEntries(['api', 'db', 'web'].map(name => [name, { cpuMaxPct: 199.5, memMaxBytes: 2 ** 31, samples: 300 }])) },
  diagnostics: { waits: ranking(i => 'Lock:transactionid | ' + query(i)),
    blocked: ranking(i => query(i) + ' ⟵ active | ' + query(i + 1)), statements: { totalMs: 99999, statements: Array.from({ length: 15 }, (_, i) => row(i)) } },
  configuration: { node: 'v22', postgres: '16.14', pool: 10 }, scope: 'Clases en vivo '.repeat(10),
};

test('el informe de 500 alumnos cabe en la respuesta de Azure y conserva lo que usa el veredicto', () => {
  assert(JSON.stringify(report).length > 4096, 'El caso debe superar el límite sin recorte.');
  const line = fit(report);
  assert(Buffer.byteLength(line) <= ARM_LIMIT);
  const parsed = JSON.parse(line);
  for (const key of ['runId', 'users', 'sourceSha', 'vmStop', 'server', 'configuration', 'scope']) assert.deepEqual(parsed[key], report[key], key);
  assert.equal(parsed.diagnostics.trimmed, true);
  assert(parsed.diagnostics.statements.statements.length >= 2);
  assert(parsed.diagnostics.waits.top.length >= 2 && parsed.diagnostics.blocked.top.length >= 2);
  assert.equal(parsed.diagnostics.waits.observations, 9000);
  // ARM entrega solo la cola de stdout: la línea completa debe estar dentro.
  const message = ('x'.repeat(5000) + '\n' + line + '\n').slice(-4096);
  const server = remoteReport({ value: [{ message: 'Enable succeeded:\n[stdout]\n' + message + '[stderr]\n' }] }, { runId: report.runId, users: 500, sourceSha: report.sourceSha });
  const k6 = { runId: report.runId, users: 500, metrics: { users_authenticated: { values: { count: 500 } }, sockets_connected: { values: { count: 500 } } } };
  for (const name of ['connect_ms', 'changes_ms', 'send_ms', 'delivery_ms']) k6.metrics[name] = { values: { 'p(95)': 1 }, thresholds: { t: { ok: true } } };
  assert.equal(accepted(k6, server, 0), true);
});
test('un informe pequeño no se recorta y uno imposible falla en vez de truncarse', () => {
  const small = { ...report, diagnostics: { waits: { observations: 0, top: [] }, blocked: { observations: 0, top: [] }, statements: { totalMs: 1, statements: [row(1)] } } };
  assert.equal(JSON.parse(fit(small)).diagnostics.trimmed, undefined);
  assert.throws(() => fit({ ...report, scope: 'x'.repeat(5000) }));
});
