// Ejecutar en contenedor root, sin socket Docker, --network none y /opt temporal.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync,existsSync,chmodSync,statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
assert.equal(process.getuid(),0,'El harness requiere contenedor root aislado.');
assert.equal(existsSync('/var/run/docker.sock'),false,'No montar el socket Docker en el harness.');
const file='/tmp/medix-lifecycle-state.json',bin='/tmp/medix-lifecycle-bin';
mkdirSync(bin,{recursive:true});mkdirSync('/etc/academiamedix',{recursive:true});writeFileSync('/etc/academiamedix/compose.env','');
const fake=fileURLToPath(new URL('./test-support/docker.mjs',import.meta.url));
writeFileSync(bin+'/docker',`#!/bin/sh\nexec node '${fake}' "$@"\n`);chmodSync(bin+'/docker',0o755);
for(const command of ['systemctl','systemd-run']){writeFileSync(bin+'/'+command,'#!/bin/sh\nexit 0\n');chmodSync(bin+'/'+command,0o755);}
const script=fileURLToPath(new URL('./vm.sh',import.meta.url));
const classesScript=fileURLToPath(new URL('../azure-classes/vm.sh',import.meta.url));
const empty=()=>{writeFileSync(file,JSON.stringify({stopped:[],started:[],running:{}}));};
const state=()=>JSON.parse(readFileSync(file,'utf8'));
function run(action,id,fail='',{path=script,users='2'}={}){
  return spawnSync('bash',[path,action,id,...(action==='prepare'?[users,'https://example.test','a'.repeat(64),'b'.repeat(40)]:[])],
    {encoding:'utf8',env:{...process.env,PATH:bin+':'+process.env.PATH,FAIL_PHASE:fail},timeout:20000});
}
const ids=['d','a','c'].map(s=>s.repeat(64));
test('mantenimiento restaura exactamente los contenedores registrados y espera su salud',()=>{
  empty();assert.equal(run('prepare','load-1-1').status,0);
  assert.deepEqual(state().stopped,ids);assert.equal(existsSync('/opt/academiamedix-load/active'),true);
  assert.notEqual(run('prepare','load-2-1').status,0,'No pisar un ensayo activo.');
  assert.equal(run('restore','load-1-1').status,0);assert.deepEqual(state().started,ids);
  assert.equal(existsSync('/opt/academiamedix-load/active'),false);
});
for(const [n,phase] of ['api','seed'].entries())test('fallo en '+phase+' recupera la presentacion sin declarar preparacion exitosa',()=>{
  empty();const result=run('prepare',`load-${n+10}-1`,phase);
  assert.notEqual(result.status,0);assert.equal(result.stdout.includes('{"prepared":true}'),false);
  const diagnostic=JSON.parse(result.stdout.trim());
  assert.equal(diagnostic.phase,phase==='seed'?'fixtures':'api');assert.equal(diagnostic.recovery,'succeeded');
  assert.deepEqual(state().stopped,ids);assert.deepEqual(state().started,ids);
  assert.equal(existsSync('/opt/academiamedix-load/active'),false);
});
test('fallar la construccion no detiene servicios demo',()=>{
  empty();assert.notEqual(run('prepare','load-20-1','build').status,0);assert.deepEqual(state().stopped,[]);
});
test('restauracion fallida mantiene el estado y permite recuperacion dirigida',()=>{
  empty();assert.equal(run('prepare','load-30-1').status,0);
  const result=run('restore','load-30-1','restore');assert.notEqual(result.status,0);
  assert.equal(result.stdout.includes('{"restored":true}'),false);assert.equal(existsSync('/opt/academiamedix-load/active'),true);
  assert.equal(run('restore','load-30-1').status,0);
});
test('restauracion rechaza contenedores de otro proyecto y rutas no permitidas',()=>{
  empty();assert.equal(run('prepare','load-40-1').status,0);assert.notEqual(run('restore','load-40-1','label').status,0);
  assert.deepEqual(state().started,[]);assert.equal(run('restore','load-40-1').status,0);
  assert.notEqual(run('prepare','../escape').status,0);
});
test('los archivos del monitor root siguen siendo legibles para el recolector UID 1000',()=>{
  empty();assert.equal(run('prepare','load-50-1').status,0);
  const directory='/opt/academiamedix-load/runs/load-50-1';
  assert.equal(statSync(directory+'/resources.jsonl').uid,1000);
  assert.notEqual(run('watch','load-50-1').status,0);
  assert.equal(JSON.parse(readFileSync(directory+'/vm-stop.json','utf8')).reason,'MONITOR_UNAVAILABLE');
  assert.equal(statSync(directory+'/vm-stop.json').uid,1000);
  assert.equal(statSync(directory+'/vm-stop.json').mode&0o777,0o600);
  assert.equal(run('restore','load-50-1').status,0);
});
test('el arnes de clases usa sus poblaciones y recupera la presentacion igual que reservas',()=>{
  const classes=(action,id,fail='',users='10')=>run(action,id,fail,{path:classesScript,users});
  empty();assert.notEqual(classes('prepare','load-60-1','','2').status,0,'2 no es una poblacion de clases.');
  assert.notEqual(run('prepare','load-61-1','',{users:'10'}).status,0,'10 no es una poblacion de reservas.');
  assert.deepEqual(state().stopped,[]);
  const failed=classes('prepare','load-62-1','seed');assert.notEqual(failed.status,0);
  assert.equal(JSON.parse(failed.stdout.trim()).recovery,'succeeded');assert.deepEqual(state().started,ids);
  empty();assert.equal(classes('prepare','load-63-1').status,0);assert.deepEqual(state().stopped,ids);
  assert.equal(existsSync('/opt/academiamedix-load/runs/load-63-1/private.env'),true);
  assert.equal(classes('restore','load-63-1').status,0);assert.deepEqual(state().started,ids);
  assert.equal(existsSync('/opt/academiamedix-load/active'),false);
});
