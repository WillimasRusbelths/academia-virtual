import { readFileSync, existsSync } from 'node:fs';
import { fixtures } from './contract.mjs';
import { resourcePeaks } from '../azure-enrollment/metrics.mjs';
import { aggregate } from '../classes/diagnostics.mjs';
import { fit } from './report.mjs';

// Se ejecuta en la VM (contenedor runner) con la API ya detenida. Lista cerrada de agregados:
// nunca manifiestos, cuentas, filas, mensajes, logs privados ni variables de entorno.
const file = name => '/load-private/' + name;
const read = name => JSON.parse(readFileSync(file(name), 'utf8'));
const lines = name => existsSync(file(name)) ? readFileSync(file(name), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
const expected = fixtures(process.env), marker = read('marker.json'), settings = read('settings.json');
if (marker.runId !== expected.runId || marker.users !== expected.count) throw new Error('Resultados de otro ensayo.');
const samples = lines('server.jsonl'), usage = lines('resources.jsonl');
const max = get => samples.length ? Math.max(...samples.map(get).filter(Number.isFinite)) : null;
const first = samples[0], last = samples.at(-1);
const seconds = first && last ? (Date.parse(last.at) - Date.parse(first.at)) / 1000 : 0;
const vmStop = existsSync(file('vm-stop.json')) ? read('vm-stop.json').reason : null;
const statements = existsSync(file('statements.json')) ? read('statements.json') : null;
const { waits, blocked } = aggregate(samples, 12);
console.log(fit({ runId: expected.runId, users: expected.count, sourceSha: marker.sourceSha, vmStop,
  server: { samples: samples.length, poolWaitingMax: max(s => s.pool.waiting), activeQueriesMax: max(s => s.db.active),
    lockWaitersMax: max(s => s.db.lockWaiters), idleInTransactionMax: max(s => s.db.idleInTransaction ?? 0),
    apiMemoryMaxBytes: max(s => s.memoryCurrent), eventLoopP99MaxMs: max(s => s.lagP99Ms),
    commitsPerSecond: seconds ? Math.round((Number(last.db.commits) - Number(first.db.commits)) / seconds) : null,
    routes: last?.statuses ?? null,
    containers: Object.fromEntries(['api', 'db', 'web'].map(service => [service, resourcePeaks(usage.filter(s => s.service === service))])) },
  // Esperas muestreadas cada segundo y SQL agregado (texto normalizado con marcadores, sin valores).
  diagnostics: { waits, blocked, statements: statements && { totalMs: statements.totalMs, statements: statements.statements.slice(0, 15) } },
  configuration: { node: settings.node, postgres: settings.postgres, pool: settings.pool, liveClasses: settings.liveClasses,
    socketLimits: settings.socketLimits },
  scope: 'Clases en vivo: login, historial, ticket, Socket.IO de avisos, changes y envio; sin video ni moderacion. IP sintetica por alumno; pasarela de ensayo con backend localhost/capture.' }));
