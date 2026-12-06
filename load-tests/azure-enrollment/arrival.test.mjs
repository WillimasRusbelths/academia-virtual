import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVE_WINDOW_MS, PAUSES, arrivalAt, pause, scenarioName, schedule } from './arrival.mjs';
import { plateau } from './contract.mjs';

test('escenario por defecto es estres y solo se aceptan los dos perfiles',()=>{
  assert.equal(scenarioName(undefined),'estres');assert.equal(scenarioName(''),'estres');
  assert.equal(scenarioName('realista'),'realista');
  for(const invalid of ['Realista','real','estres;rm',null,1])assert.throws(()=>scenarioName(invalid));
});
test('calendario realista: 10 + 10 min desde 500 alumnos y ensayo corto por debajo',()=>{
  assert.deepEqual(schedule(2500),{arrivalSeconds:600,holdSeconds:600});
  assert.deepEqual(schedule(500),{arrivalSeconds:600,holdSeconds:600});
  assert.deepEqual(schedule(250),{arrivalSeconds:60,holdSeconds:120});
  for(const invalid of [0,-1,2.5,'2500'])assert.throws(()=>schedule(invalid));
});
test('llegada 40 % en 2 min, 75 % en 5 min y todos en 10 min, sin retrocesos',()=>{
  const users=2500,times=Array.from({length:users},(_,i)=>arrivalAt(i,users,600));
  const by=seconds=>times.filter(t=>t<=seconds).length/users;
  assert(Math.abs(by(120)-0.40)<0.001);assert(Math.abs(by(300)-0.75)<0.001);assert.equal(by(600),1);
  assert(times[0]>0&&times.at(-1)<600);
  assert(times.every((t,i)=>i===0||t>=times[i-1]));
  for(const invalid of [-1,2500,1.5])assert.throws(()=>arrivalAt(invalid,users,600));
});
test('pausas dentro del rango aprobado y ventana de actividad mayor que la pausa maxima',()=>{
  assert.equal(pause(PAUSES.readOffer,()=>0),10);assert.equal(pause(PAUSES.readOffer,()=>0.999999)<30,true);
  for(const [min,max] of Object.values(PAUSES))assert(min>0&&max>min);
  assert(ACTIVE_WINDOW_MS>=PAUSES.revisit[1]*1000+10_000);
});
test('meseta usa alumnos activos del servidor cuando existen',()=>{
  const samples=Array.from({length:62},(_,i)=>({at:new Date(i*1000).toISOString(),counts:{recentUsers:10,activeUsers:2500}}));
  assert.equal(plateau(samples,2500).passed,true);
  samples[30].counts.activeUsers=2499;assert.equal(plateau(samples,2500).passed,false);
});
