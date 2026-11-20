import {createServer,createConnection,type Socket as TcpSocket} from 'node:net';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach,beforeEach,expect,test} from 'vitest';
import {io,type Socket} from 'socket.io-client';
import {classesChatFixture,type ClassesChatFixture} from '../support/classes-chat-fixture.js';
import {us1Http} from '../support/us1-http.js';
import {SecurityEvents} from '../../src/infrastructure/logging/security-events.js';

// Advance only the isolated SQL clock. f.set() also renews fixture sessions and
// would conceal the expiry this suite must exercise. Identity uses milliseconds.
let fixture:ClassesChatFixture,at:bigint;
const sockets:Socket[]=[],waiters=new Set<()=>void>();
beforeEach(async()=>{
  fixture=await classesChatFixture('socket');
  at=((fixture.f.confirmedAt+1000n)/1000n)*1000n;await fixture.f.set(at);
  const response=await fixture.request('GET',`/sessions/${fixture.f.live.id}/messages`);
  expect(response.status).toBe(200);await response.body?.cancel();
},120000);
afterEach(async()=>{
  for(const cancel of [...waiters])cancel();for(const socket of sockets.splice(0)){socket.removeAllListeners();socket.disconnect();}
  await fixture?.cleanup();
});
const clock=async(value:bigint)=>{await fixture.f.pool.query('UPDATE "ClassesTestClock" SET instant=to_timestamp($1::numeric/1000000) WHERE id=1',[String(value)]);};
const activity=async(id=fixture.f.student.sessionId)=>(await fixture.f.pool.query(`SELECT "lastAcceptedAt"::text AS accepted,
  "absoluteExpiresAt"::text AS expires FROM "Session" WHERE id=$1`,[id])).rows[0];
const routes=()=>[`/sessions/${fixture.f.live.id}/changes?after=0`,`/sessions/${fixture.f.live.id}/video`,`/sessions/${fixture.f.live.id}/socket-tickets`];
async function passive(secret=fixture.f.student.secret,status=200){
  for(const route of routes()){
    const response=await fixture.request(route.endsWith('socket-tickets')?'POST':'GET',route,route.endsWith('socket-tickets')?{}:undefined,secret);
    expect(response.status).toBe(status);
    if(status!==200){expect(await response.json()).toMatchObject({error:{code:status===401?'AUTH_REQUIRED':'NOT_FOUND'}});}
    else await response.body?.cancel();
  }
}
function event(socket:Socket,name:'disconnect'|'sync.required'){
  const promise=new Promise<void>((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);socket.off(name,done);waiters.delete(cancel);};
    const done=()=>{cleanup();resolve();},cancel=()=>{cleanup();reject(new Error('Session socket observation cancelled.'));};
    const timer=setTimeout(()=>{cleanup();reject(new Error('Expected session socket event did not arrive.'));},7500);
    waiters.add(cancel);socket.once(name,done);
  });void promise.catch(()=>{});return promise;
}
async function connect(secret=fixture.f.student.secret,http=fixture.http){
  const response=await fetch(http.url+`/api/v1/classes/sessions/${fixture.f.live.id}/socket-tickets`,{
    method:'POST',headers:http.headers(secret),body:'{}'});
  expect(response.status).toBe(200);const {data}=await response.json();
  const socket=io(http.url+'/classes',{path:'/api/v1/classes/socket.io',transports:['websocket'],forceNew:true,reconnection:false,
    autoConnect:false,timeout:2500,extraHeaders:{Origin:http.origin,Cookie:`${http.cookie.name}=${secret}`},auth:{classId:fixture.f.live.id,ticket:data.ticket}});
  sockets.push(socket);
  await new Promise<void>((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);socket.off('connect',success);socket.off('connect_error',fail);};
    const success=()=>{cleanup();resolve();},fail=()=>{cleanup();reject(new Error('Positive real session socket admission failed. Details omitted.'));};
    const timer=setTimeout(fail,4000);socket.once('connect',success);socket.once('connect_error',fail);socket.connect();
  });
  return socket;
}

test.each(['student','teacher','admin'] as const)('CS01 %s: three passive HTTP routes preserve activity and absolute expiry',async role=>{
  const actor=fixture.f[role],before=await activity(actor.sessionId);await clock(at+120000000n);
  await passive(actor.secret);expect(await activity(actor.sessionId)).toEqual(before);
});

test('CS02 intentional snapshot renews activity, while later passive reads and tickets preserve that acceptance',async()=>{
  const before=await activity();await clock(at+120000000n);
  const response=await fixture.request('GET',`/sessions/${fixture.f.live.id}/messages`);expect(response.status).toBe(200);await response.body?.cancel();
  const accepted=await activity();expect(accepted.accepted).not.toBe(before.accepted);expect(accepted.expires).toBe(before.expires);
  await clock(at+240000000n);await passive();expect(await activity()).toEqual(accepted);
});

test('CS03 a real open socket and successful passive traffic cannot prevent exact idle expiry',async()=>{
  const socket=await connect(),before=await activity();
  await clock(at+1799999000n);await passive();expect(await activity()).toEqual(before);
  const closed=event(socket,'disconnect');await clock(at+1800000000n);
  await passive(undefined,401);
  const response=await fixture.request('GET',`/sessions/${fixture.f.live.id}/messages`);expect(response.status).toBe(401);await response.body?.cancel();
  await closed;expect(socket.connected).toBe(false);expect(await activity()).toEqual(before);
});

test('CS04 intentional acceptance near eight hours never extends the absolute boundary or keeps its socket alive',async()=>{
  await fixture.f.pool.query(`UPDATE "Session" SET "createdAt"=clock_timestamp()-interval '7 hours 59 minutes',
    "lastAcceptedAt"=clock_timestamp(),"absoluteExpiresAt"=clock_timestamp()+interval '1 minute' WHERE id=$1`,[fixture.f.student.sessionId]);
  const socket=await connect(),before=await activity();await clock(at+30000000n);
  const response=await fixture.request('GET',`/sessions/${fixture.f.live.id}/messages`);expect(response.status).toBe(200);await response.body?.cancel();
  const accepted=await activity();expect(accepted.accepted).not.toBe(before.accepted);expect(accepted.expires).toBe(before.expires);
  await clock(at+59999000n);await passive();
  const closed=event(socket,'disconnect');await clock(at+60000000n);await passive(undefined,401);await closed;
  expect(await activity()).toEqual(accepted);expect(socket.connected).toBe(false);
});

test('CS05 enrollment ends with a socket open: no content, ticket or history at the original exact end',async()=>{
  const {f}=fixture;await f.set(f.validUntil-1000n);
  const secret=f.temporalStudent.secret,socket=await connect(secret),before=await activity(f.temporalStudent.sessionId);
  await passive(secret);const closed=event(socket,'disconnect');await clock(f.validUntil);
  await passive(secret,404);
  const response=await fixture.request('GET',`/sessions/${f.live.id}/messages`,undefined,secret);expect(response.status).toBe(404);await response.body?.cancel();
  await closed;expect(await activity(f.temporalStudent.sessionId)).toEqual(before);
});

// Transparent TCP fault gate affects only this application's connections. The
// database and the independent observer pool stay up; no shared role/DB changes.
async function databaseGate(connectionString:string){
  const upstream=new URL(connectionString),clients=new Set<TcpSocket>();let broken=false;
  const server=createServer(client=>{
    if(broken){client.destroy();return;}
    const remote=createConnection({host:upstream.hostname,port:Number(upstream.port||5432)});
    for(const socket of [client,remote]){clients.add(socket);socket.on('error',()=>{client.destroy();remote.destroy();});socket.on('close',()=>{clients.delete(socket);client.destroy();remote.destroy();});}
    client.pipe(remote);remote.pipe(client);
  });
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.off('error',reject);resolve();});});
  const address=server.address();if(!address||typeof address==='string')throw new Error('Private fault gate failed.');
  const url=new URL(connectionString);url.hostname='127.0.0.1';url.port=String(address.port);
  return {url:url.toString(),break(){broken=true;for(const client of clients)client.destroy();},restore(){broken=false;},
    async close(){for(const client of clients)client.destroy();await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}};
}

test('CS06 TCP loss to PostgreSQL denies content and closes an admitted socket without changing the prior intentional acceptance',async()=>{
  const {f}=fixture,gate=await databaseGate(f.environment.databaseUrl);
  const directory=mkdtempSync(path.join(tmpdir(),'classes-session-')),logs=new SecurityEvents(directory);
  let http:Awaited<ReturnType<typeof us1Http>>|undefined;
  try{
    http=await us1Http({context:f,clock:{configure(pool){f.clock.configure(pool);pool.options.connectionString=gate.url;}}},f.environment.appOrigin,logs);
    const server=http,request=(method:'GET'|'POST',route:string)=>fetch(server.url+'/api/v1/classes'+route,{
      method,headers:server.headers(f.student.secret),...(method==='POST'?{body:'{}'}:{})});
    await clock(at+120000000n);
    const snapshot=await request('GET',`/sessions/${f.live.id}/messages`);expect(snapshot.status).toBe(200);await snapshot.body?.cancel();
    const socket=await connect(f.student.secret,server),before=await activity(),notices:unknown[]=[];
    socket.on('sync.required',body=>notices.push(body));
    const closed=event(socket,'disconnect');gate.break();
    for(const route of [...routes(),`/sessions/${f.live.id}/messages`]){
      const response=await request(route.endsWith('socket-tickets')?'POST':'GET',route);expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({error:{code:'TEMPORARILY_UNAVAILABLE'}});
    }
    await closed;expect(socket.connected).toBe(false);expect(notices.every(n=>typeof n==='object'&&n!==null&&Object.keys(n).length===0)).toBe(true);
    expect(await activity()).toEqual(before);
    gate.restore();const recovered=await request('GET',routes()[0]);expect(recovered.status).toBe(200);await recovered.body?.cancel();
    expect(await activity()).toEqual(before);
  }finally{try{await http?.close();}finally{try{await gate.close();}finally{
    logs.onApplicationShutdown();if(path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});
  }}}
},30000);
