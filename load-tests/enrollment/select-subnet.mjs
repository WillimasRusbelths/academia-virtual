import { execFileSync } from 'node:child_process';
const ids = execFileSync('docker', ['network', 'ls', '-q'], { encoding: 'utf8' }).trim().split(/\s+/).filter(Boolean);
const networks = ids.length ? JSON.parse(execFileSync('docker', ['network', 'inspect', ...ids], { encoding: 'utf8' })) : [];
const routes = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command',
  'ConvertTo-Json -InputObject @(Get-NetRoute -AddressFamily IPv4 | Select-Object -ExpandProperty DestinationPrefix -Unique)'], { encoding: 'utf8' }));
function range(cidr) {
  const [address, prefix] = cidr.split('/');
  const octets = address.split('.').map(Number), bits = Number(prefix);
  if (octets.length !== 4 || bits < 1 || bits > 32) return null;
  const number = octets.reduce((n, b) => n * 256 + b, 0), size = 2 ** (32 - bits), start = Math.floor(number / size) * size;
  return [start, start + size - 1];
}
const occupied = [...networks.flatMap(n => (n.IPAM.Config ?? []).map(c => c.Subnet)), ...routes].filter(Boolean).map(range).filter(Boolean);
let chosen;
for (let third = 200; third < 240 && !chosen; third++) for (let fourth = 0; fourth < 256 && !chosen; fourth += 16) {
  const cidr = `10.252.${third}.${fourth}/28`, [start, end] = range(cidr);
  if (!occupied.some(([a, b]) => start <= b && end >= a)) chosen = cidr;
}
if (!chosen) throw new Error('No hay subred aislada libre en el rango de ensayo.');
process.stdout.write(chosen);
