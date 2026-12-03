import {test} from 'node:test';
import assert from 'node:assert/strict';
import {commandStatus} from './command-status.mjs';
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
