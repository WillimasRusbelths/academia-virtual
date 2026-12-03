import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const workflow = readFileSync(new URL('../../.github/workflows/azure-load-preflight.yml', import.meta.url), 'utf8');
// Ejecutar el codigo real del workflow con respuestas de Azure CLI, sin Azure ni credenciales.
const scripts = [...workflow.matchAll(/node --input-type=module <<'JS'\r?\n([\s\S]*?)\r?\n[ \t]*JS/g)];
assert.equal(scripts.length, 2);
const script = scripts[1][1];
const subscription = '11111111-1111-4111-8111-111111111111';
const resourceId = `/subscriptions/${subscription}/resourceGroups/rg-example/providers/Microsoft.Compute/virtualMachines/vm-example`;

function run(instance, id = resourceId) {
  const directory = mkdtempSync(path.join(tmpdir(), 'medix-preflight-'));
  try {
    writeFileSync(path.join(directory, 'medix-load-vm.json'), JSON.stringify({ id }));
    writeFileSync(path.join(directory, 'medix-load-instance.json'), JSON.stringify(instance));
    const summary = path.join(directory, 'summary.md');
    writeFileSync(summary, '');
    const result = spawnSync(process.execPath, ['--input-type=module'], {
      input: script, encoding: 'utf8', timeout: 10000,
      env: { ...process.env, RUNNER_TEMP: directory, GITHUB_STEP_SUMMARY: summary,
        AZURE_SUBSCRIPTION_ID: subscription, AZURE_RESOURCE_GROUP: 'rg-example', AZURE_VM_NAME: 'vm-example' },
    });
    if (result.error) throw result.error;
    return { ...result, summary: readFileSync(summary, 'utf8') };
  } finally {
    // Solo el directorio temporal que mkdtemp acaba de crear para este caso.
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(tmpdir()));
    assert(path.basename(directory).startsWith('medix-preflight-'));
    rmSync(directory, { recursive: true, force: true });
  }
}

for (const state of ['deallocated', 'running', 'stopped', 'deallocating', 'unknown']) {
  test(`lee PowerState/${state} dentro de instanceView.statuses`, () => {
    const result = run({ instanceView: { statuses: [
      { code: `PowerState/${state}`, displayStatus: 'Localized status' },
      { code: 'ProvisioningState/succeeded' },
    ] } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.summary, new RegExp(`Estado consultado: PowerState/${state}\\.`));
    assert.match(result.summary, /no se ha encendido/);
    assert.match(result.summary, /no ejecuta k6/);
  });
}

test('no depende de la posicion del estado de energia', () => {
  const result = run({ instanceView: { statuses: [
    { code: 'ProvisioningState/succeeded' }, { code: 'PowerState/deallocated' },
  ] } });
  assert.equal(result.status, 0, result.stderr);
});

for (const instance of [
  {}, { statuses: [{ code: 'PowerState/deallocated' }] },
  { instanceView: { statuses: [{ code: 'ProvisioningState/succeeded' }] } },
  { instanceView: { statuses: [{ code: 'PowerState/' }] } },
]) {
  test(`rechaza una respuesta sin estado valido: ${JSON.stringify(instance)}`, () => {
    const result = run(instance);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /instanceView.statuses/);
    assert.equal(result.summary, '');
  });
}

test('no confirma acceso si el identificador corresponde a otra VM', () => {
  const result = run({ instanceView: { statuses: [{ code: 'PowerState/deallocated' }] } }, `${resourceId}-other`);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no coincide/);
  assert.equal(result.summary, '');
});
