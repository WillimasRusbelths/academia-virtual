import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accepted, remoteReport } from './finish.mjs';
const server = { runId: 'load-1-1', sourceSha: 'a'.repeat(40), users: 500, vmStop: null,
  server: { containers: Object.fromEntries(['api', 'db', 'web'].map(name => [name, { samples: 3 }])) } };
const k6 = { runId: server.runId, users: 500, metrics: {
  users_authenticated: { values: { count: 500 } }, sockets_connected: { values: { count: 500 } }, sockets_dropped_early: { values: { count: 0 } } } };
for (const name of ['connect_ms', 'changes_ms', 'send_ms', 'delivery_ms']) k6.metrics[name] = { values: { 'p(95)': 1 }, thresholds: { 'p(95)<1000': { ok: true } } };
test('solo aprueba con usuarios y sockets observados, umbrales y VM sin parada', () => {
  assert.equal(accepted(k6, server, 0), true);
  assert.equal(accepted(k6, server, 99), false);
  assert.equal(accepted(k6, { ...server, vmStop: 'SERVICE_STOPPED_OR_OOM' }, 0), false);
  for (const [name, count] of [['sockets_connected', 499], ['users_authenticated', 499], ['sockets_dropped_early', 1]]) {
    const changed = structuredClone(k6); changed.metrics[name].values.count = count; assert.equal(accepted(changed, server, 0), false, name);
  }
  const slow = structuredClone(k6); slow.metrics.changes_ms.thresholds['p(95)<1000'].ok = false; assert.equal(accepted(slow, server, 0), false);
  const unmeasured = structuredClone(k6); delete unmeasured.metrics.delivery_ms; assert.equal(accepted(unmeasured, server, 0), false);
  const blind = structuredClone(server); blind.server.containers.db.samples = 2; assert.equal(accepted(k6, blind, 0), false);
  assert.equal(accepted({ ...k6, runId: 'load-2-1' }, server, 0), false);
});
test('respuesta ARM truncada, de otro ensayo o de otra revision no acredita resultados', () => {
  const payload = { value: [{ message: 'Enable succeeded:\n[stdout]\n' + JSON.stringify(server) + '\n[stderr]\n' }] };
  assert.deepEqual(remoteReport(payload, server), server);
  assert.throws(() => remoteReport(payload, { ...server, runId: 'load-2-1' }));
  assert.throws(() => remoteReport(payload, { ...server, sourceSha: 'b'.repeat(40) }));
  assert.throws(() => remoteReport({ value: [{ message: JSON.stringify(server).slice(-50) }] }, server));
});
