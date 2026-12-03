import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accepted, remoteReport } from './finish.mjs';
const server={runId:'load-1-1',sourceSha:'a'.repeat(40),users:2500,invariants:{passed:true},activity:{passed:true},stop:null,vmStop:null,
  resources:{containers:Object.fromEntries(['api','db','web'].map(name=>[name,{samples:3}]))}};
const k6={runId:server.runId,users:2500,metrics:Object.fromEntries(['users_authenticated','users_confirmed','idempotent_replays'].map(k=>[k,{values:{count:2500}}]))};
k6.metrics.checks={values:{fails:0}};k6.metrics.unexpected_errors={values:{rate:0}};
k6.metrics.http_req_failed={values:{rate:0}};
for(const name of ['login_ms','read_ms','admission_ms','confirmation_ms'])k6.metrics[name]={values:{'p(95)':1},thresholds:{provisional:{ok:true}}};
test('el objetivo configurado no sustituye usuarios observados, invariantes o umbrales',()=>{
  assert.equal(accepted(k6,server,0),true);
  for(const changed of [{activity:{passed:false}},{invariants:{passed:false}},{stop:'HASH_WAIT_OVER_5S'},{vmStop:'SERVICE_STOPPED_OR_OOM'}])assert.equal(accepted(k6,{...server,...changed},0),false);
  assert.equal(accepted(k6,server,99),false);
  const missing=structuredClone(k6);missing.metrics.users_confirmed.values.count=2499;assert.equal(accepted(missing,server,0),false);
  const slow=structuredClone(k6);slow.metrics.read_ms={thresholds:{'p(95)<1000':{ok:false}}};assert.equal(accepted(slow,server,0),false);
});
test('respuesta ARM truncada, de otro ensayo o de otra revision no acredita capacidad',()=>{
  const payload={value:[{message:'Enable succeeded:\n[stdout]\n'+JSON.stringify(server)+'\n[stderr]\n'}]};
  assert.deepEqual(remoteReport(payload,server),server);
  assert.throws(()=>remoteReport(payload,{...server,runId:'load-2-1'}));
  assert.throws(()=>remoteReport(payload,{...server,sourceSha:'b'.repeat(40)}));
  assert.throws(()=>remoteReport({value:[{message:JSON.stringify(server).slice(-50)}]},server));
});
