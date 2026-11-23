import { expect,test } from 'vitest';
import { ApiFailure } from '../../shared/api-client';
import { createPreview } from './dashboard-state';
import type { PagePreview,ViewScope } from './types';
const preview=(items:readonly string[]=['actual'],total=items.length):PagePreview<string>=>({items,total,page:1,pageSize:5,destination:'/mis-matriculas'});
const scope=(signal=new AbortController().signal):ViewScope=>({accountId:'alumno-a',role:'STUDENT',sessionGeneration:4,requestGeneration:0,signal});
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(done=>{resolve=done;});return {promise,resolve};}
test('limpia datos al consultar, conserva total parcial y diferencia cero de error',async()=>{
  let result=preview(['uno'],8),failure=false;
  const section=createPreview(scope(),async()=>{if(failure)throw Error('private details');return result;});
  expect(section.snapshot().status).toBe('IDLE');await section.load();expect(section.snapshot()).toEqual({status:'READY',preview:result});
  result=preview([]);const loading=section.load();expect(section.snapshot()).toEqual({status:'LOADING'});await loading;expect(section.snapshot().status).toBe('EMPTY');
  failure=true;await section.load();expect(section.snapshot()).toEqual({status:'ERROR'});
});
test('una sección fallida no retira ni falsifica la otra',async()=>{
  const studies=createPreview(scope(),async()=>preview()),orders=createPreview<string>(scope(),async()=>{throw new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','No disponible');});
  await Promise.all([studies.load(),orders.load()]);expect(studies.snapshot().status).toBe('READY');expect(orders.snapshot()).toEqual({status:'ERROR'});
});
test('rechaza más de cinco filas y totales incoherentes sin convertirlos en vacío',async()=>{
  for(const page of [preview(['1','2','3','4','5','6']),preview(['1'],0)]){const section=createPreview(scope(),async()=>page);await section.load();expect(section.snapshot()).toEqual({status:'ERROR'});}
});
test('aborta sesión y descarta respuesta tardía aunque el transporte ignore signal',async()=>{
  const session=new AbortController(),pending=deferred<PagePreview<string>>();let signal:AbortSignal|undefined;
  const section=createPreview(scope(session.signal),async request=>{signal=request.signal;return pending.promise;});
  const loading=section.load();session.abort();expect(signal?.aborted).toBe(true);expect(section.snapshot()).toEqual({status:'SUSPENDED'});
  pending.resolve(preview(['privado-anterior']));await loading;expect(section.snapshot()).toEqual({status:'SUSPENDED'});
  await section.load();expect(section.snapshot().status).toBe('SUSPENDED');
});
test('solo acepta la generación local actual; dispose no revive',async()=>{
  const older=deferred<PagePreview<string>>(),newer=deferred<PagePreview<string>>();let calls=0;
  const section=createPreview(scope(),async()=>++calls===1?older.promise:newer.promise);
  const first=section.load(),second=section.load();newer.resolve(preview(['actual']));await second;older.resolve(preview(['viejo']));await first;
  expect(section.snapshot().preview?.items).toEqual(['actual']);section.dispose();await section.load();expect(section.snapshot()).toEqual({status:'DISPOSED'});expect(calls).toBe(2);
});
test('403 retira datos de sección; recuperación es manual y solo de lectura',async()=>{
  let denied=true,calls=0;const section=createPreview(scope(),async()=>{calls++;if(denied)throw new ApiFailure(403,'FORBIDDEN','Acceso no permitido');return preview();});
  await section.load();expect(section.snapshot()).toEqual({status:'DENIED'});expect(calls).toBe(1);denied=false;await section.load();expect(section.snapshot().status).toBe('READY');expect(calls).toBe(2);
});
