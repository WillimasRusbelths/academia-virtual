import {test} from 'node:test';
import assert from 'node:assert/strict';
import {commandStatus,describeHost} from './command-status.mjs';
const payload=marker=>({value:[{message:'Enable succeeded:\n[stdout]\n'+JSON.stringify(marker)+'\n[stderr]\nprivate-canary'}]});
test('codigo ARM exitoso no sustituye resultado real y fase de preparacion',()=>{
  assert.equal(commandStatus(payload({prepared:true}),'prepare').ok,true);
  assert.deepEqual(commandStatus(payload({prepared:false,phase:'fixtures',recovery:'succeeded'}),'prepare'),{ok:false,phase:'fixtures',recovery:'succeeded'});
  assert.equal(commandStatus(payload({restored:true}),'restore').ok,true);
  assert.equal(commandStatus(payload({restored:false,phase:'restore'}),'restore').ok,false);
});
test('respuesta truncada ambigua o privada no se imprime ni se acepta',()=>{
  assert.equal(commandStatus({value:[{message:'Enable succeeded: private-canary'}]},'prepare').ok,false);
  const ambiguous=payload({prepared:true});ambiguous.value.push({message:'{"prepared":false}'});
  assert.equal(commandStatus(ambiguous,'prepare').ok,false);
  const result=commandStatus(payload({prepared:false,phase:'private-canary',recovery:'private-canary'}),'prepare');
  assert.equal(JSON.stringify(result).includes('private-canary'),false);
});
test('diagnostico del host solo admite cifras y estados conocidos',()=>{
  const host={diskFreeMb:100,diskUsedPct:99,dbState:'exited',dbHealth:'unhealthy',loadVolumes:12};
  const result=commandStatus(payload({prepared:false,phase:'database',recovery:'succeeded',host}),'prepare');
  assert.deepEqual(result.host,host);
  assert.match(describeHost(result.host),/disco libre 100 MB \(99 % usado\), db exited\/unhealthy, volumenes de ensayos 12/);
  const hostile=commandStatus(payload({prepared:false,phase:'database',recovery:'succeeded',
    host:{diskFreeMb:'private-canary',diskUsedPct:1e9,dbState:'private-canary',dbHealth:{x:'private-canary'},loadVolumes:1.5,extra:'private-canary'}}),'prepare');
  assert.equal(JSON.stringify(hostile).includes('private-canary'),false);
  assert.deepEqual(hostile.host,{diskFreeMb:-1,diskUsedPct:100,dbState:'unknown',dbHealth:'unknown',loadVolumes:-1});
  assert.equal(describeHost(commandStatus(payload({prepared:false,phase:'database',recovery:'succeeded',host:null}),'prepare').host),'');
});
