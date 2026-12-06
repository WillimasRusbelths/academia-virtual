import {createHash,randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {afterEach,beforeEach,expect,test} from 'vitest';
import {io,type Socket} from 'socket.io-client';
import {classesChatFixture,type ClassesChatFixture} from '../support/classes-chat-fixture.js';
import {classesProcess,type ClassProcessSample} from '../support/classes-process.js';
import {postgresInstantParameter} from '../../src/modules/enrollment/infrastructure/temporal.js';
import { CLASS_NOTICE_WINDOW_MS } from '../../src/modules/classes/entrypoints/realtime/class-socket.js';

let fixture:ClassesChatFixture,classId:string;
const sockets:Socket[]=[],waiters=new Set<()=>void>();
beforeEach(async()=>{fixture=await classesChatFixture('socket');classId=await fixture.freshClass();
  expect((await fixture.request('GET',`/sessions/${classId}/messages`)).status).toBe(200);
},120000);
afterEach(async()=>{try{for(const cancel of [...waiters])cancel();for(const socket of sockets.splice(0)){socket.removeAllListeners();socket.disconnect();}}
  finally{await fixture?.cleanup();}});
const route=(suffix:string)=>`/sessions/${classId}/${suffix}`;
const command=(text='Mensaje confirmado de historial')=>({commandId:randomUUID(),text});
async function data(response:Response,status=200){expect(response.status).toBe(status);const body=await response.json();expect(Object.keys(body)).toEqual(['data']);return body.data;}
async function denied(response:Response,status:number,code:string){expect(response.status).toBe(status);const body=await response.json();expect(Object.keys(body)).toEqual(['error']);expect(body.error.code).toBe(code);}
const send=(value=command(),secret=fixture.f.student.secret)=>fixture.request('POST',route('messages'),value,secret);
async function finish(){await data(await fixture.request('POST',route('finish'),{commandId:randomUUID(),expectedRevision:'2'},fixture.f.teacher.secret));}
async function fingerprint(ids=[classId]){
  const hash=createHash('sha256');
  for(const table of ['ClassSession','ClassMessage','ClassChange','ClassCommand','ClassAuditEvent']){
    const rows=(await fixture.f.pool.query(`SELECT to_jsonb(t) AS value FROM "${table}" t WHERE "${table==='ClassSession'?'id':'classId'}"=ANY($1::uuid[]) ORDER BY to_jsonb(t)::text`,[ids])).rows;
    hash.update(JSON.stringify(rows));
  }
  return hash.digest('hex');
}
function event(socket:Socket,name:'disconnect'|'sync.required'){
  const promise=new Promise<void>((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);socket.off(name,done);waiters.delete(cancel);};
    const done=()=>{cleanup();resolve();},cancel=()=>{cleanup();reject(new Error('History socket observation cancelled.'));};
    const timer=setTimeout(()=>{cleanup();reject(new Error('Expected history socket event did not arrive.'));},7500);
    waiters.add(cancel);socket.once(name,done);
  });void promise.catch(()=>{});return promise;
}
type Host={url:string;cookie:{name:string};headers(secret:string):Record<string,string>};
async function ticket(host:Host,secret:string){return data(await fetch(host.url+'/api/v1/classes'+route('socket-tickets'),{method:'POST',headers:host.headers(secret),body:'{}'}));}
async function connect(host:Host,secret:string,value?:{ticket:string},expectDenied=false){
  const issued=value??await ticket(host,secret),notices:unknown[]=[];
  const socket=io(host.url+'/classes',{path:'/api/v1/classes/socket.io',transports:['websocket'],forceNew:true,reconnection:false,autoConnect:false,
    timeout:2500,extraHeaders:{Origin:fixture.f.environment.appOrigin,Cookie:`${host.cookie.name}=${secret}`},auth:{classId,ticket:issued.ticket}});
  sockets.push(socket);socket.on('sync.required',body=>notices.push(body));
  const admitted=await new Promise<boolean>((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);socket.off('connect',yes);socket.off('connect_error',no);};
    const yes=()=>{cleanup();resolve(true);},no=()=>{cleanup();resolve(false);};
    const timer=setTimeout(()=>{cleanup();reject(new Error('History namespace admission timed out.'));},4000);
    socket.once('connect',yes);socket.once('connect_error',no);socket.connect();
  });expect(admitted).toBe(!expectDenied);
  if(!expectDenied&&!notices.length)await event(socket,'sync.required');
  if(expectDenied)expect(notices).toEqual([]);
  return {socket,notices};
}

test('CH61A FINISHED exposes confirmed history to all authorized roles but permits no new messages',async()=>{
  const value=command(),confirmed=await data(await send(value),201);await finish();const before=await fingerprint();
  for(const actor of [fixture.f.student,fixture.f.teacher,fixture.f.admin]){
    const history=await data(await fixture.request('GET',route('messages'),undefined,actor.secret));
    expect(history.session.state).toBe('FINISHED');expect(history.items).toHaveLength(1);expect(history.items[0].id).toBe(confirmed.resource.id);
    await denied(await send(command('Nuevo envío denegado'),actor.secret),409,'CLASS_STATE_CONFLICT');
  }
  expect(await fingerprint()).toBe(before);
});

test('CH61B finalized history requires current group rights even for direct URLs',async()=>{
  await data(await send(),201);await finish();const before=await fingerprint();
  for(const secret of [fixture.f.otherStudent.secret,fixture.f.unEnrolledStudent.secret,fixture.f.previousTeacher.secret,'']){
    await denied(await fixture.request('GET',route('messages'),undefined,secret),secret?404:401,secret?'NOT_FOUND':'AUTH_REQUIRED');
  }
  expect(await fingerprint()).toBe(before);
});

test('CH61C replay at a full quota and after finish preserves one effect and emits no additional notice',async()=>{
  const values=Array.from({length:10},()=>command());for(const value of values)await data(await send(value),201);
  // Deja cerrar la ventana de agrupación: el aviso diferido de esos 10 envíos no es del replay.
  await new Promise(resolve=>setTimeout(resolve,CLASS_NOTICE_WINDOW_MS+300));
  const probe=await connect(fixture.http,fixture.f.student.secret),before=await fingerprint(),notices=probe.notices.length;
  await denied(await send(),429,'RATE_LIMITED');
  expect((await data(await send(values[0]))).command.replayed).toBe(true);expect(await fingerprint()).toBe(before);
  await new Promise(resolve=>setTimeout(resolve,200));expect(probe.notices).toHaveLength(notices);
  const changed=event(probe.socket,'sync.required');await finish();await changed;
  const finished=await fingerprint(),afterFinish=probe.notices.length;
  expect((await data(await send(values[0]))).command.replayed).toBe(true);
  const lookup=await data(await fixture.request('GET','/commands/'+values[0].commandId));expect(lookup.result).toBe('APPLIED');
  await new Promise(resolve=>setTimeout(resolve,200));expect(probe.notices).toHaveLength(afterFinish);expect(await fingerprint()).toBe(finished);
  expect((await fixture.f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1',[classId])).rows[0].n).toBe(10);
});

test('CH61D original enrollment end denies finalized history, confirmed replay and reconnection without altering the enrollment',async()=>{
  const {f}=fixture,value=command();await data(await send(value,f.temporalStudent.secret),201);await finish();
  await f.set(f.validUntil-1n);const probe=await connect(fixture.http,f.temporalStudent.secret),unused=await ticket(fixture.http,f.temporalStudent.secret);
  expect((await data(await fixture.request('GET',route('messages'),undefined,f.temporalStudent.secret))).session.state).toBe('FINISHED');
  const before=await fingerprint(),closed=event(probe.socket,'disconnect');
  for(const at of [f.validUntil,f.validUntil+1n]){
    await f.pool.query('UPDATE "ClassesTestClock" SET instant=$1::timestamptz WHERE id=1',[postgresInstantParameter(at)]);
    await denied(await fixture.request('GET',route('messages'),undefined,f.temporalStudent.secret),404,'NOT_FOUND');
    await denied(await send(value,f.temporalStudent.secret),404,'NOT_FOUND');
    await denied(await fixture.request('GET','/commands/'+value.commandId,undefined,f.temporalStudent.secret),404,'NOT_FOUND');
  }
  await connect(fixture.http,f.temporalStudent.secret,unused,true);await closed;expect(await fingerprint()).toBe(before);
});

test('CH61E separate API processes retain terminal states and tombstones, discard old tickets and expose bounded laboratory samples',async()=>{
  const {f}=fixture;await fixture.http.close();
  let runtime:Awaited<ReturnType<typeof classesProcess>>|undefined;
  const samples:Array<{phase:string;observedClassSockets:number;sample:ClassProcessSample}>=[];
  try{
    runtime=await classesProcess(f.environment);const firstPid=runtime.pid,value=command('Texto ficticio que no debe reaparecer');
    const confirmed=await data(await runtime.request('POST',route('messages'),f.student.secret,value),201);
    // A fixture fact, not acceptance of the future moderation command/UI.
    await fixture.hide(classId,confirmed.resource.id);
    await data(await runtime.request('POST',route('finish'),f.teacher.secret,{commandId:randomUUID(),expectedRevision:'2'}));
    await data(await runtime.request('POST',`/sessions/${f.prepared.id}/cancel`,f.teacher.secret,{commandId:randomUUID(),expectedRevision:'1'}));
    samples.push({phase:'before-restart-without-class-sockets',observedClassSockets:0,sample:await runtime.sample()});
    const one=await connect(runtime,f.student.secret),two=await connect(runtime,f.secondStudent.secret);
    samples.push({phase:'before-restart-with-two-class-sockets',observedClassSockets:Number(one.socket.connected)+Number(two.socket.connected),sample:await runtime.sample()});
    const unused=await ticket(runtime,f.student.secret),before=await fingerprint([classId,f.prepared.id]);
    const closed=event(one.socket,'disconnect');await runtime.close();await closed;
    runtime=await classesProcess(f.environment);expect(runtime.pid).not.toBe(firstPid);
    expect(await fingerprint([classId,f.prepared.id])).toBe(before);
    const history=await data(await runtime.request('GET',route('messages'),f.student.secret));
    expect(history.session.state).toBe('FINISHED');expect(history.items[0].hidden).toBe(true);expect(history.items[0]).not.toHaveProperty('text');
    const cancelled=await data(await runtime.request('GET',`/sessions/${f.prepared.id}`,f.teacher.secret));expect(cancelled.state).toBe('CANCELLED');
    await connect(runtime,f.student.secret,unused,true);await connect(runtime,f.student.secret);
    const replay=await data(await runtime.request('POST',route('messages'),f.student.secret,value));
    expect(replay.command.replayed).toBe(true);expect(replay.resource.hidden).toBe(true);expect(replay.resource).not.toHaveProperty('text');
    for(const [id,revision] of [[classId,'3'],[f.prepared.id,'2']])await denied(await runtime.request('POST',`/sessions/${id}/start`,f.teacher.secret,{commandId:randomUUID(),expectedRevision:revision}),409,'CLASS_STATE_CONFLICT');
    await denied(await runtime.request('POST',route('messages'),f.student.secret,command()),409,'CLASS_STATE_CONFLICT');
    expect(await fingerprint([classId,f.prepared.id])).toBe(before);
    for(const socket of sockets)socket.disconnect();await new Promise(resolve=>setTimeout(resolve,200));
    samples.push({phase:'after-restart-without-class-sockets',observedClassSockets:0,sample:await runtime.sample()});
    expect(samples[1].observedClassSockets).toBe(2);for(const entry of samples){expect(entry.sample.rssBytes).toBeGreaterThan(0);expect(entry.sample.pool.total).toBeLessThanOrEqual(f.environment.poolMax);}
    const destination=process.env.CLASSES_RESOURCE_REPORT;
    if(destination){if(!path.isAbsolute(destination)||path.basename(destination)!=='t061-t062-resources.json')throw new Error('Invalid private class resource report destination.');
      writeFileSync(destination,JSON.stringify({scope:'Two authorized class sockets; controlled Node process restart; no load or capacity claim',samples},null,2)+'\n');}
  }finally{await runtime?.close();}
},60000);
