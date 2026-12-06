import { readFileSync, existsSync } from 'node:fs';
import { fixtures, plateau } from './contract.mjs';
import { resourcePeaks } from './metrics.mjs';
const read = name => JSON.parse(readFileSync('/load-private/'+name,'utf8'));
const lines = name => existsSync('/load-private/'+name)?readFileSync('/load-private/'+name,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
const expected=fixtures(process.env), marker=read('marker.json'), invariants=read('invariants.json'), settings=read('settings.json');
if(marker.runId!==expected.runId||invariants.expectedUsers!==expected.count)throw new Error('Resultados de otro ensayo.');
const samples=lines('server.jsonl'), activity=plateau(samples,expected.count);
const stop=existsSync('/load-private/stop.json')?read('stop.json').reason:null;
const vmStop=existsSync('/load-private/vm-stop.json')?read('vm-stop.json').reason:null;
const usage=lines('resources.jsonl');
const max = getter => samples.length?Math.max(...samples.map(getter).filter(Number.isFinite)):null;
// Lista cerrada; nunca emitir manifiestos, filas, logs privados ni variables de entorno.
console.log(JSON.stringify({runId:expected.runId,users:expected.count,sourceSha:marker.sourceSha,
  invariants:{passed:invariants.passed,checks:invariants.checks,counts:invariants.sql},activity,stop,vmStop,
  resources:{samples:samples.length,apiMemoryMaxBytes:max(s=>s.memoryCurrent),hashWaitMaxMs:max(s=>s.hash.waitMaxMs),
    poolWaitingMax:max(s=>s.pool.waiting),lockWaitersMax:max(s=>s.activity.lockWaiters),
    queuedMax:max(s=>s.counts.queued),eventLoopP99MaxMs:max(s=>s.process.lag.p99Ms),
    containers:Object.fromEntries(['api','db','web'].map(service=>[service,resourcePeaks(usage.filter(s=>s.service===service))]))},
  configuration:{node:settings.node,postgres:settings.postgres,pool:settings.pool,sessionActivityRefreshMs:settings.sessionActivityRefreshMs??0,argon2:settings.argon2,
    apiCpuLimit:settings.cpus?.api??2,apiMemoryGiB:6,dbCpuLimit:settings.cpus?.db??2,dbMemoryGiB:4,sourceSha256:settings.sourceSha256['apps/api/src/modules/enrollment/infrastructure/dispatch.ts']},
  scope:'Reservas sin pagos, grupos de hasta 50 plazas; IP sintetica por alumno; pasarela de ensayo con backend localhost/capture. Referencias provisionales.'}));
