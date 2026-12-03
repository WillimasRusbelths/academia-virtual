import { mkdirSync, writeFileSync } from 'node:fs';
import { fixtures, externalTarget, plan } from './contract.mjs';
const target = externalTarget(process.env), manifest = fixtures(process.env);
mkdirSync('.cache/azure-enrollment/private', {recursive:true,mode:0o700});
mkdirSync('.cache/azure-enrollment/public', {recursive:true,mode:0o700});
writeFileSync('.cache/azure-enrollment/private/fixtures.json', JSON.stringify({...manifest,origin:target.origin,stages:plan(target.users),sourceSha:process.env.GITHUB_SHA}), {mode:0o600,flag:'wx'});
writeFileSync('.cache/azure-enrollment/private/config.json', JSON.stringify({count:manifest.count,runId:manifest.runId,token:manifest.token,
  origin:target.origin,stages:plan(target.users),sourceSha:process.env.GITHUB_SHA}), {mode:0o600,flag:'wx'});
writeFileSync('.cache/azure-enrollment/public/target.json', JSON.stringify({...target, sourceSha:process.env.GITHUB_SHA,
  profile:'Reserva sin pagos, grupos de hasta 50 plazas de un curso; IP sintetica por alumno; no acredita matricula pagada ni clases.',
  stages:plan(target.users), provisionalThresholds:true},null,2));
console.log('Poblacion sintetica privada preparada; valores omitidos.');
