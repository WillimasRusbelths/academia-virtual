import { readFileSync, writeFileSync } from 'node:fs';
import { externalTarget } from './contract.mjs';
import { resourcePeaks } from './metrics.mjs';
export function remoteReport(payload,expected){
  const messages=(payload?.value??[]).flatMap(v=>String(v.message??'').split('\n'));
  const candidates=messages.flatMap(line=>{try{const r=JSON.parse(line);return r.runId===expected.runId?[r]:[];}catch{return [];}});
  if(candidates.length!==1||candidates[0].users!==expected.users||candidates[0].sourceSha!==expected.sourceSha)throw new Error('Resultados remotos ausentes o de otra revision.');
  return candidates[0];
}
export function accepted(k6,server,exit){
  const counters=['users_authenticated','users_confirmed','idempotent_replays'];
  return exit===0&&server.invariants?.passed===true&&server.activity?.passed===true&&!server.stop&&!server.vmStop
    &&k6.runId===server.runId&&k6.users===server.users
    &&counters.every(name=>k6.metrics?.[name]?.values?.count===server.users)
    &&k6.metrics?.checks?.values?.fails===0&&k6.metrics?.unexpected_errors?.values?.rate===0
    &&k6.metrics?.http_req_failed?.values?.rate===0
    &&['login_ms','read_ms','admission_ms','confirmation_ms'].every(name=>
      k6.metrics?.[name]?.values?.['p(95)']>=0&&Object.keys(k6.metrics[name].thresholds??{}).length>0)
    &&['api','db','web'].every(name=>server.resources?.containers?.[name]?.samples>=3)
    &&Object.values(k6.metrics??{}).every(m=>Object.values(m.thresholds??{}).every(t=>t.ok===true));
}
if(process.argv[1]?.endsWith('finish.mjs')){
  try{
    const directory='.cache/azure-enrollment',expected={...externalTarget(process.env),sourceSha:process.env.GITHUB_SHA};
    const k6=JSON.parse(readFileSync(directory+'/public/k6-summary.json','utf8'));
    const server=remoteReport(JSON.parse(readFileSync(directory+'/private/collect-response.json','utf8')),expected);
    const resources=readFileSync(directory+'/public/generator-resources.jsonl','utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
    const generator=resourcePeaks(resources);
    const generatorHealthy=generator.samples>=3&&generator.cpuMaxPercent<180&&generator.memoryMaxRatio<0.9;
    const passed=accepted(k6,server,Number(process.env.K6_EXIT))&&generatorHealthy;
    writeFileSync(directory+'/public/server-summary.json',JSON.stringify(server,null,2));
    writeFileSync(directory+'/public/result.json',JSON.stringify({passed,generatorHealthy,generator,
      k6Exit:Number(process.env.K6_EXIT),targetUsers:expected.users,provisionalThresholds:true,
      scope:'Reserva sin pagos. No acredita matricula pagada, 15000 cuentas, clases ni video.'},null,2));
    console.log(passed?'Escenario de reservas aprobado con referencias provisionales.':'Ensayo fallido o inconcluso; conservar resultados, no afirmar capacidad.');
    if(!passed)process.exitCode=1;
  }catch(error){console.error(error.message);process.exitCode=1;}
}
