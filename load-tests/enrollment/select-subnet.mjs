import { execFileSync } from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
function range(cidr) {
  const [address, prefix] = cidr.split('/');
  const octets = address.split('.').map(Number), bits = Number(prefix);
  if (octets.length !== 4 || bits < 1 || bits > 32) return null;
  const number = octets.reduce((n, b) => n * 256 + b, 0), size = 2 ** (32 - bits), start = Math.floor(number / size) * size;
  return [start, start + size - 1];
}
export function chooseSubnet(cidrs) {
  const occupied = cidrs.filter(Boolean).map(range).filter(Boolean);
  for (let third = 200; third < 240; third++) for (let fourth = 0; fourth < 256; fourth += 16) {
    const cidr = `10.252.${third}.${fourth}/28`, [start, end] = range(cidr);
    if (!occupied.some(([a, b]) => start <= b && end >= a)) return cidr;
  }
  throw new Error('No hay subred aislada libre en el rango de ensayo.');
}

export function linuxRoutes(table) {
  return table.trim().split('\n').slice(1).flatMap(line => {
    const fields = line.trim().split(/\s+/), destination = fields[1], mask = fields[7];
    if (!/^[a-f0-9]{8}$/i.test(destination ?? '') || !/^[a-f0-9]{8}$/i.test(mask ?? '')) return [];
    const prefix = [...parseInt(mask, 16).toString(2)].filter(bit => bit === '1').length;
    if (!prefix) return []; // La ruta predeterminada no ocupa todos los rangos privados.
    const address = destination.match(/../g).reverse().map(part => parseInt(part, 16)).join('.');
    return [address + '/' + prefix];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const ids = execFileSync('docker', ['network', 'ls', '-q'], { encoding: 'utf8' }).trim().split(/\s+/).filter(Boolean);
  const networks = ids.length ? JSON.parse(execFileSync('docker', ['network', 'inspect', ...ids], { encoding: 'utf8' })) : [];
  const routes = process.platform === 'win32'
    ? JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command',
      'ConvertTo-Json -InputObject @(Get-NetRoute -AddressFamily IPv4 | Select-Object -ExpandProperty DestinationPrefix -Unique)'], { encoding: 'utf8' }))
    : linuxRoutes(readFileSync('/proc/net/route', 'utf8'));
  process.stdout.write(chooseSubnet([...networks.flatMap(n => (n.IPAM.Config ?? []).map(c => c.Subnet)), ...routes]));
}
