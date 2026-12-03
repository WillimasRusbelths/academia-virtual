import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connection, runningVm } from './check-public-load.mjs';
import { targetOrigin, readyResponse, webResponse, publicReport } from '../../load-tests/azure-public/checks.mjs';

const env = { AZURE_CLIENT_ID: '11111111-1111-4111-8111-111111111111',
  AZURE_TENANT_ID: '22222222-2222-4222-8222-222222222222',
  AZURE_SUBSCRIPTION_ID: '33333333-3333-4333-8333-333333333333',
  AZURE_RESOURCE_GROUP: 'rg-example', AZURE_VM_NAME: 'vm-example', APP_ORIGIN: 'https://example.test' };

test('rechaza destinos con HTTP, credenciales, rutas, puertos y caracteres de control', () => {
  for (const origin of [undefined, 'http://example.test', 'https://u:p@example.test', 'https://example.test/',
    'https://example.test:443', 'https://example.test?token=x', 'https://example.test\n', 'https://example..test']) {
    assert.throws(() => targetOrigin(origin));
  }
  assert.equal(targetOrigin(env.APP_ORIGIN), env.APP_ORIGIN);
});

test('solo una respuesta de la VM esperada y encendida autoriza el ensayo', () => {
  const expected = connection(env);
  const payload = { id: expected.id, instanceView: { statuses: [{ code: 'PowerState/running' }] } };
  runningVm(payload, expected);
  assert.throws(() => runningVm({ ...payload, id: expected.id + '-other' }, expected));
  for (const code of ['PowerState/deallocated', 'PowerState/starting', 'PowerState/stopped', 'ProvisioningState/succeeded']) {
    assert.throws(() => runningVm({ id: expected.id, instanceView: { statuses: [{ code }] } }, expected));
  }
  assert.throws(() => runningVm({ id: expected.id }, expected));
  assert.throws(() => connection({ ...env, AZURE_VM_NAME: 'vm;command' }));
});

test('no acepta la pagina HTML de la SPA como respuesta de salud de la API', () => {
  const ready = { status: 200, headers: { 'Content-Type': 'application/json' }, body: '{"status":"ok"}' };
  assert(readyResponse(ready));
  assert(!readyResponse({ ...ready, body: '<html>AcademiaMedix</html>' }));
  assert(!readyResponse({ ...ready, status: 503 }));
  assert(!readyResponse({ ...ready, headers: { 'Content-Type': 'text/html' } }));
  const web = { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: '<title>AcademiaMedix</title>' };
  assert(webResponse(web));
  assert(!webResponse({ ...web, body: web.body + '/@vite/client' }));
  assert(!webResponse({ ...web, status: 302 }));
});

test('el artefacto solo contiene metricas agregadas y conserva los umbrales fallidos', () => {
  const data = { state: { testRunDurationMs: 40000 }, cookies: 'private-cookie', root_group: { body: 'private-body' },
    metrics: { checks: { values: { rate: 0.5, body: 'private-body' }, thresholds: { 'rate==1': { ok: false } } },
      unknownMetric: { values: { value: 'private-value' } } } };
  const report = publicReport(data, env.APP_ORIGIN);
  assert.equal(report.metrics.checks.thresholds['rate==1'].ok, false);
  assert.equal(report.configuredUsers, 2);
  assert(!JSON.stringify(report).includes('private-'));
  assert(!Object.hasOwn(report.metrics, 'unknownMetric'));
});
