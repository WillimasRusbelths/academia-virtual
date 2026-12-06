import { mkdirSync, writeFileSync } from 'node:fs';
import { fixtures, externalTarget, plan, scenarioName, schedule } from './contract.mjs';
const target = externalTarget(process.env), manifest = fixtures(process.env), scenario = scenarioName(process.env.LOAD_SCENARIO);
const timing = scenario === 'realista' ? { schedule: schedule(target.users) } : { stages: plan(target.users) };
mkdirSync('.cache/azure-enrollment/private', {recursive:true,mode:0o700});
mkdirSync('.cache/azure-enrollment/public', {recursive:true,mode:0o700});
writeFileSync('.cache/azure-enrollment/private/fixtures.json', JSON.stringify({...manifest,origin:target.origin,scenario,...timing,sourceSha:process.env.GITHUB_SHA}), {mode:0o600,flag:'wx'});
writeFileSync('.cache/azure-enrollment/private/config.json', JSON.stringify({count:manifest.count,runId:manifest.runId,token:manifest.token,
  origin:target.origin,scenario,...timing,sourceSha:process.env.GITHUB_SHA}), {mode:0o600,flag:'wx'});
writeFileSync('.cache/azure-enrollment/public/target.json', JSON.stringify({...target, sourceSha:process.env.GITHUB_SHA,
  profile:'Reserva sin pagos, grupos de hasta 50 plazas de un curso; IP sintetica por alumno; no acredita matricula pagada ni clases.',
  scenario, scenarioDescription: scenario === 'realista'
    ? 'Realista: llegada 40/35/25 % en 0-2/2-5/5-10 min, pausas humanas y todos activos (consulta cada 30-60 s) durante la permanencia.'
    : 'Estres: rampa escalonada y consulta de la orden cada 2-4 s; mide el limite, no el dia de matricula.',
  ...timing, provisionalThresholds:true},null,2));
console.log('Poblacion sintetica privada preparada; valores omitidos.');
