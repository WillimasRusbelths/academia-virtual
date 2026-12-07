import { test } from 'node:test';
import assert from 'node:assert/strict';
import { population, plan, fixtures, externalTarget, plateau, publicMetrics } from './contract.mjs';
import { resourcePeaks, generatorHealth } from './metrics.mjs';
const input={LOAD_USERS:'2500',LOAD_RUN_ID:'load-123-1',LOAD_SEED:'a'.repeat(64),APP_ORIGIN:'https://example.test'};
test('2500 cuentas distintas conservan asignacion e intenciones entre VM y generador',()=>{
  const a=fixtures(input),b=fixtures({...input});assert.deepEqual(a,b);
  for(const key of ['id','email','password','intentionId','clientIp'])assert.equal(new Set(a.accounts.map(x=>x[key])).size,2500);
  assert.equal(a.groups.length,50);assert(a.groups.every(x=>x.capacity===50));
  assert(a.accounts.every((x,i)=>x.groupId===a.groups[Math.floor(i/50)].id&&x.email.endsWith('@example.test')));
  assert.notEqual(a.accounts[0].password,fixtures({...input,LOAD_RUN_ID:'load-124-1'}).accounts[0].password);
});
test('rampa alcanza 2500 sin salto inicial y sostiene dos minutos cada nivel',()=>{
  const p=plan('2500');assert.equal(p[0].target,50);assert.equal(p.at(-2).target,2500);assert.equal(p.at(-2).duration,'120s');
  assert.equal(p.at(-1).target,0);assert.equal(p.length,17);
  for(const invalid of ['2501','2500;cmd','02500',0,'',undefined])assert.throws(()=>population(invalid));
});
test('destino publico exige origen HTTPS sin ruta ni credenciales',()=>{
  for(const APP_ORIGIN of ['http://example.test','https://example.test/path','https://user:pass@example.test'])assert.throws(()=>externalTarget({...input,APP_ORIGIN}));
  assert.throws(()=>fixtures({...input,LOAD_RUN_ID:'../escape'}));assert.throws(()=>fixtures({...input,LOAD_SEED:'secret'}));
});
test('solo 60 segundos continuos de alumnos recientes acreditan meseta observada',()=>{
  const samples=Array.from({length:62},(_,i)=>({at:new Date(i*1000).toISOString(),counts:{recentUsers:2500}}));
  assert.equal(plateau(samples,2500).passed,true);
  assert.equal(plateau(samples.filter((_,i)=>i!==30&&i!==31&&i!==32),2500).passed,false);
  samples[30].counts.recentUsers=2499;assert.equal(plateau(samples,2500).passed,false);
});
test('artefactos de k6 excluyen cuerpos cookies etiquetas y valores arbitrarios',()=>{
  const r=publicMetrics({metrics:{login_ms:{values:{'p(95)':12,secret:'canary'},cookie:'canary'},private:{values:{count:1}}},cookies:'canary'});
  assert.equal(JSON.stringify(r).includes('canary'),false);assert.deepEqual(Object.keys(r),['login_ms']);
});
test('recursos distinguen porcentaje de nucleo y margen de memoria del generador',()=>{
  assert.deepEqual(resourcePeaks([{cpu:'175.5%',memory:'512MiB / 2GiB'}]),{samples:1,cpuMaxPercent:175.5,memoryMaxBytes:536870912,memoryMaxRatio:0.25});
  assert.throws(()=>resourcePeaks([{cpu:'unknown',memory:'512MiB / 2GiB'}]));
  assert.throws(()=>resourcePeaks([{cpu:'1%',memory:'unknown'}]));
});
test('arranque de k6 no cuenta para la CPU del generador, pero si la memoria',()=>{
  const run=cpu=>({phase:'run',cpu,memory:'700MiB / 4GiB'});
  const samples=[{phase:'init',cpu:'202.17%',memory:'556MiB / 4GiB'},run('3%'),run('6%'),run('4%')];
  const ok=generatorHealth(samples);assert.equal(ok.healthy,true);
  assert.equal(ok.generator.cpuMaxPercent,6);assert.equal(ok.generator.warmupCpuMaxPercent,202.17);assert.equal(ok.generator.warmupSamples,1);
  assert.equal(generatorHealth([...samples,run('181%')]).healthy,false,'Saturacion con trafico invalida el ensayo.');
  assert.equal(generatorHealth([{phase:'init',cpu:'1%',memory:'3.9GiB / 4GiB'},...samples.slice(1)]).healthy,false);
  assert.equal(generatorHealth(samples.slice(0,3)).healthy,false,'Menos de tres muestras de ejecucion.');
  assert.equal(generatorHealth([{cpu:'202%',memory:'1GiB / 4GiB'},run('1%'),run('1%')]).healthy,false,'Sin fase cuenta como ejecucion.');
  assert.throws(()=>generatorHealth([{phase:'otra',cpu:'1%',memory:'1GiB / 4GiB'}]));
});
