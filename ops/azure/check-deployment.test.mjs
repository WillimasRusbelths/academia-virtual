import {test} from 'node:test';
import assert from 'node:assert/strict';
import {confirmCommand, smoke} from './check-deployment.mjs';
const sha = 'a'.repeat(40);
test('una respuesta Azure o un marcador de otro commit no cuentan como despliegue', () => {
  for (const payload of [null, {}, {value: [{code: 'ProvisioningState/succeeded', message: 'Enable succeeded'}]},
    {value: [{code: 'ProvisioningState/failed', message: 'MEDIX_DEPLOY_OK:' + sha}]},
    {value: [{message: 'MEDIX_DEPLOY_OK:' + 'b'.repeat(40)}]}]) {
    assert.throws(() => confirmCommand(payload, sha));
  }
  assert.doesNotThrow(() => confirmCommand({value: [{message: '[stdout]\nMEDIX_DEPLOY_OK:' + sha + '\n[stderr]'}]}, sha));
});
test('exige JSON de API y una web compilada de AcademiaMedix', async () => {
  const request = async (url, options) => {
    assert.equal(options.redirect, 'error');
    return url.endsWith('/health/ready') ? {ok: true, json: async () => ({status: 'ok'})}
      : {ok: true, text: async () => '<title>AcademiaMedix</title>'};
  };
  await smoke('https://medix.example.org', request);
  await assert.rejects(smoke('http://medix.example.org', request));
  await assert.rejects(smoke('https://medix.example.org', async () => ({ok: false})));
  await assert.rejects(smoke('https://medix.example.org', async url => url.endsWith('/health/ready')
    ? {ok: true, json: async () => ({status: 'ok'})}
    : {ok: true, text: async () => 'AcademiaMedix /@vite/client'}));
});
