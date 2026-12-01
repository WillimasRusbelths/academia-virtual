import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseSubnet, linuxRoutes} from '../../load-tests/enrollment/select-subnet.mjs';

test('selecciona una /28 sin solapar redes Docker ni rutas del host', () => {
  assert.equal(chooseSubnet(['10.252.200.0/24', '10.252.201.0/28', '0.0.0.0/0']), '10.252.201.16/28');
  assert.throws(() => chooseSubnet(['10.252.0.0/16']));
});
test('lee destinos y mascaras little endian de Linux sin bloquear por la ruta por defecto', () => {
  const table = 'Iface Destination Gateway Flags RefCnt Use Metric Mask MTU Window IRTT\n'
    + 'eth0 00000000 0100000A 0003 0 0 0 00000000 0 0 0\n'
    + 'eth0 00C8FC0A 00000000 0001 0 0 0 00FFFFFF 0 0 0\n';
  assert.deepEqual(linuxRoutes(table), ['10.252.200.0/24']);
  assert.equal(chooseSubnet(linuxRoutes(table)), '10.252.201.0/28');
});
