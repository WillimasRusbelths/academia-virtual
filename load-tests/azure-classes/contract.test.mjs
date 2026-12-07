import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtures, externalTarget, population, scenarioName, GROUP_SIZE } from './contract.mjs';
import { fixtures as enrollmentFixtures } from '../azure-enrollment/contract.mjs';
const input = { LOAD_USERS: '500', LOAD_RUN_ID: 'load-123-1', LOAD_SEED: 'a'.repeat(64), APP_ORIGIN: 'https://example.test' };

test('500 cuentas distintas en 10 aulas de 50, iguales en la VM y en el generador', () => {
  const a = fixtures(input), b = fixtures({ ...input });
  assert.deepEqual(a, b);
  for (const key of ['id', 'email', 'password', 'clientIp']) assert.equal(new Set(a.accounts.map(x => x[key])).size, 500);
  assert.equal(a.groups.length, 10);
  assert.equal(new Set(a.groups.flatMap(g => [g.id, g.classId])).size, 20);
  assert(a.accounts.every((x, i) => {
    const group = a.groups[Math.floor(i / GROUP_SIZE)];
    return x.groupId === group.id && x.classId === group.classId && x.email.endsWith('@example.test');
  }));
  assert.notEqual(a.accounts[0].password, fixtures({ ...input, LOAD_RUN_ID: 'load-124-1' }).accounts[0].password);
  assert.notEqual(a.accounts[0].password, fixtures({ ...input, LOAD_SEED: 'b'.repeat(64) }).accounts[0].password);
});
test('las IP sintéticas cumplen la regla de la pasarela', () => {
  // Caddyfile: header_regexp X-Load-Client ^198\.18\.[0-9]{1,2}\.[0-9]{1,3}$
  assert(fixtures(input).accounts.every(x => /^198\.18\.[0-9]{1,2}\.[0-9]{1,3}$/.test(x.clientIp) && Number(x.clientIp.split('.')[3]) <= 254));
});
test('las cuentas de clases no coinciden con las de reservas de la misma semilla', () => {
  const classes = fixtures({ ...input, LOAD_USERS: '50' }), enrollment = enrollmentFixtures({ ...input, LOAD_USERS: '50' });
  assert.notEqual(classes.accounts[0].id, enrollment.accounts[0].id);
  assert.notEqual(classes.accounts[0].password, enrollment.accounts[0].password);
  assert.match(classes.token, /^[0-9a-f]{64}$/); // VM y generador lo derivan del mismo contrato de clases.
});
test('solo poblaciones, escenarios, intentos, semillas y origenes permitidos', () => {
  assert.equal(fixtures({ ...input, LOAD_USERS: '10' }).groups.length, 1);
  for (const invalid of ['2', '501', '500;cmd', '0500', 0, '', undefined]) assert.throws(() => population(invalid));
  assert.equal(scenarioName(undefined), 'estres'); assert.equal(scenarioName('realista'), 'realista');
  assert.throws(() => scenarioName('otro'));
  assert.throws(() => fixtures({ ...input, LOAD_RUN_ID: '../escape' })); assert.throws(() => fixtures({ ...input, LOAD_SEED: 'secret' }));
  for (const APP_ORIGIN of ['http://example.test', 'https://example.test/path', 'https://user:pass@example.test'])
    assert.throws(() => externalTarget({ ...input, APP_ORIGIN }));
});
