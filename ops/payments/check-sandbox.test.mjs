import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkSandbox} from './check-sandbox.mjs';

const config = {accessToken: 'synthetic-test-token-not-a-credential', sellerId: '1234', mode: 'account'};
const user = {id: 1234, site_id: 'MPE', tags: ['test_user']};
const orderId = 'ORDTST01KS5AJ6HTK2HRQ3XJ3C2JCKP9';
test('sin configuracion no contacta al proveedor', async () => {
  await assert.rejects(checkSandbox({}, () => assert.fail('No debe llamar al proveedor')));
});
test('rechaza cuenta real, otro pais o vendedor antes de consultar ordenes', async () => {
  for (const me of [{...user, tags: []}, {...user, site_id: 'MLA'}, {...user, id: 999}]) {
    let calls = 0;
    await assert.rejects(checkSandbox({...config, mode: 'approved', orderId}, async () => {
      calls++; return Response.json(me);
    }, () => assert.fail('No crear gateway para cuenta no autorizada')));
    assert.equal(calls, 1);
  }
});
test('la comprobacion de cuenta es GET y devuelve solo datos agregados', async () => {
  const result = await checkSandbox(config, async (url, options) => {
    assert.equal(url, 'https://api.mercadopago.com/users/me');
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'error');
    return Response.json(user);
  });
  assert.deepEqual(result, {sandboxAccountVerified: true, orderChecked: false});
});
test('ni un adaptador modificado puede crear ordenes o consultar otro host', async () => {
  for (const [url, method] of [['https://api.mercadopago.com/v1/orders', 'POST'], ['https://example.test', 'GET']]) {
    await assert.rejects(checkSandbox({...config, mode: 'approved', orderId}, async () => Response.json(user),
      (_config, send) => ({verify: () => send(url, {method})})));
  }
});
test('aprobado exige evidencia acreditada y conserva pendiente como fallo', async () => {
  const gateway = state => () => ({verify: async () => ({state, evidence: {currency: 'PEN'}})});
  const send = async () => Response.json(user);
  assert.equal((await checkSandbox({...config, mode: 'approved', orderId}, send, gateway('ECONOMIC_FACT'))).observedState, 'ECONOMIC_FACT');
  await assert.rejects(checkSandbox({...config, mode: 'approved', orderId}, send, gateway('UNRESOLVED')));
  assert.equal((await checkSandbox({...config, mode: 'rejected', orderId}, send, gateway('FAILED_NO_CHARGE'))).expectedResult, 'rejected');
});
