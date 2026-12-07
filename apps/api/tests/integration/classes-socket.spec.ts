import { randomUUID } from 'node:crypto';
import { afterEach,beforeEach,expect,test } from 'vitest';
import { io,type Socket } from 'socket.io-client';
import { classesChatFixture,type ClassesChatFixture } from '../support/classes-chat-fixture.js';
import { accessSecrets } from '../../src/modules/identity/infrastructure/credentials.js';

// Real Socket.IO client, real application server, real PostgreSQL. No fake
// gateway/allowRequest. Ticket and positive namespace admission gates run first.
interface ServerEvents {'sync.required':(body:unknown)=>void}
interface ClientEvents {'message.send':(body:unknown)=>void;'class.join':(body:unknown)=>void}
type ClassSocket=Socket<ServerEvents,ClientEvents>;
type Outcome={kind:'CONNECTED'|'ERROR'|'TIMEOUT';code?:string};
let fixture:ClassesChatFixture,classId:string,probe:ClassSocket;
const active:ClassSocket[]=[],notices=new Map<ClassSocket,unknown[]>();
const cancelWaiters=new Set<()=>void>();
const path='/api/v1/classes/socket.io';
beforeEach(async()=>{
  fixture=await classesChatFixture('socket');classId=fixture.f.live.id;
  expect((await fixture.request('GET','/groups',undefined,fixture.f.admin.secret)).status).toBe(200);
  const ticket=await issue();probe=client(ticket);
  expect((await admit(probe)).kind,'T056 pending: real Socket.IO admission must succeed before socket negatives').toBe('CONNECTED');
  if(!(notices.get(probe)?.length))await event(probe,'sync.required');
},120000);
afterEach(async()=>{
  // forceNew gives each socket its own Manager; public disconnect also tears
  // down that manager once its only namespace is no longer active.
  try{for(const cancel of [...cancelWaiters])cancel();for(const socket of active.splice(0)){socket.removeAllListeners();socket.disconnect();}notices.clear();}
  finally{const owned=fixture;fixture=undefined!;await owned?.cleanup();}
});
const ticketRoute=(id=classId)=>`/sessions/${id}/socket-tickets`;
async function issue(id=classId,secret=fixture.f.student.secret) {
  const response=await fixture.request('POST',ticketRoute(id),{},secret);
  expect(response.status,'T051 pending: real POST socket-tickets must exist before socket assertions').toBe(200);
  expect(response.headers.get('cache-control')).toContain('no-store');const body=await response.json();expect(Object.keys(body)).toEqual(['data']);
  expect(Object.keys(body.data).sort()).toEqual(['expiresAt','ticket']);
  expect(typeof body.data.ticket).toBe('string');expect(body.data.ticket.length>=32).toBe(true);expect(body.data.expiresAt).toMatch(/\.\d{6}Z$/);
  return body.data as {ticket:string;expiresAt:string};
}
function client(ticket:{ticket:string},options:{secret?:string;classId?:string;origin?:string|null;transport?:'websocket'|'polling';path?:string;extraAuth?:Record<string,unknown>;query?:Record<string,string>}={}) {
  const headers:Record<string,string>={};if(options.origin!==null)headers.Origin=options.origin??fixture.http.origin;
  const secret=options.secret??fixture.f.student.secret;if(secret)headers.Cookie=`${fixture.http.cookie.name}=${secret}`;
  const socket:ClassSocket=io(fixture.http.url+'/classes',{path:options.path??path,transports:[options.transport??'websocket'],forceNew:true,reconnection:false,autoConnect:false,
    timeout:2500,extraHeaders:headers,auth:{classId:options.classId??classId,ticket:ticket.ticket,...options.extraAuth},query:options.query});
  active.push(socket);notices.set(socket,[]);socket.on('sync.required',payload=>{notices.get(socket)?.push(payload);});return socket;
}
function admit(socket:ClassSocket):Promise<Outcome>{return new Promise(resolve=>{
  const finish=(value:Outcome)=>{clearTimeout(timer);socket.off('connect',connected);socket.off('connect_error',failed);resolve(value);};
  const connected=()=>finish({kind:'CONNECTED'}),failed=(error:Error&{data?:{code?:unknown}})=>{
    const code=error.data?.code;
    // Never retain transport errors: they may contain request headers or auth.
    finish({kind:'ERROR',...(typeof code==='string'&&['AUTH_REQUIRED','NOT_FOUND','RATE_LIMITED','TEMPORARILY_UNAVAILABLE'].includes(code)?{code}:{})});
  };
  const timer=setTimeout(()=>finish({kind:'TIMEOUT'}),3500);socket.once('connect',connected);socket.once('connect_error',failed);socket.connect();
});}
function event(socket:ClassSocket,name:'sync.required'|'disconnect',timeout=6500):Promise<void>{
  const promise=new Promise<void>((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);socket.off(name,done);cancelWaiters.delete(cancel);};
    const done=()=>{cleanup();resolve();},cancel=()=>{cleanup();reject(new Error('Socket observation was cancelled during cleanup.'));};
    const timer=setTimeout(()=>{cleanup();reject(new Error('Expected socket event did not arrive within its bounded wait.'));},timeout);cancelWaiters.add(cancel);socket.once(name,done);
  });void promise.catch(()=>{});return promise;
}
async function deny(socket:ClassSocket){expect((await admit(socket)).kind).toBe('ERROR');expect(notices.get(socket)).toEqual([]);socket.disconnect();}
const activity=async()=>(await fixture.f.pool.query('SELECT "lastAcceptedAt"::text,"absoluteExpiresAt"::text FROM "Session" WHERE id=$1',[fixture.f.student.sessionId])).rows[0];
const micros=(value:string)=>{const m=/^(.*)\.(\d{6})Z$/.exec(value);if(!m)throw new Error('Expected a microsecond UTC instant');return BigInt(Date.parse(m[1]+'Z'))*1000n+BigInt(m[2]);};
async function siblingSession(){
  const issued=accessSecrets.issue();await fixture.f.pool.query(`INSERT INTO "Session" ("tokenHash","userId","authVersion","createdAt","lastAcceptedAt","absoluteExpiresAt")
    SELECT $1,"userId","authVersion","createdAt","lastAcceptedAt","absoluteExpiresAt" FROM "Session" WHERE id=$2`,[Buffer.from(issued.digest),fixture.f.student.sessionId]);
  return issued.secret;
}

test('SO01 real namespace connects only by WebSocket and initial notifications carry no content',async()=>{
  expect(probe.io.engine.transport.name).toBe('websocket');expect(Boolean(probe.recovered)).toBe(false);
  if(!(notices.get(probe)?.length))await event(probe,'sync.required');
  for(const payload of notices.get(probe)??[]){expect(typeof payload==='object'&&payload!==null&&!Array.isArray(payload)).toBe(true);expect(Object.keys(payload as object)).toHaveLength(0);}
});
test('SO02 ticket TTL is thirty seconds from the authorized decision; issuing it is passive',async()=>{
  const before=await activity(),ticket=await issue();expect(micros(ticket.expiresAt)).toBe(fixture.f.confirmedAt+1n+30000000n);expect(await activity()).toEqual(before);
});
test.each([null,'https://foreign.example.invalid'])('SO03 missing/foreign Upgrade Origin %j cannot admit even a valid ticket',async origin=>{
  await deny(client(await issue(),{origin}));
});
test('SO04 cookie and ticket are both required',async()=>{await deny(client(await issue(),{secret:''}));await deny(client({ticket:''}));});
test('SO05 ticket cannot be used by another account with the same role',async()=>{
  await deny(client(await issue(),{secret:fixture.f.secondStudent.secret}));
});
test('SO06 ticket cannot be moved to another class',async()=>{await deny(client(await issue(),{classId:fixture.f.otherLive.id}));});
test('SO07 namespace auth is closed: client actor or role cannot grant authority',async()=>{
  await deny(client(await issue(),{extraAuth:{actorId:fixture.f.admin.userId,role:'ADMIN'}}));
});
test('SO08 a consumed ticket cannot be replayed by a second socket',async()=>{
  const ticket=await issue(),first=client(ticket);expect((await admit(first)).kind).toBe('CONNECTED');await deny(client(ticket));
});
test('SO09 competing consumes of one ticket admit exactly one connection',async()=>{
  const ticket=await issue(),outcomes=await Promise.all([admit(client(ticket)),admit(client(ticket))]);expect(outcomes.map(o=>o.kind).sort()).toEqual(['CONNECTED','ERROR']);
});
test('SO10 expires at the exact TTL boundary despite still-valid enrollment',async()=>{
  const ticket=await issue();await fixture.f.set(fixture.f.confirmedAt+1n+30000000n);await deny(client(ticket));
});
test('SO11 a ticket cannot appear in URL/query instead of namespace auth',async()=>{
  const ticket=await issue();await deny(client({ticket:''},{query:{ticket:ticket.ticket,classId}}));
});
test('SO12 polling cannot bypass the WebSocket-only admission policy',async()=>{await deny(client(await issue(),{transport:'polling'}));});
test('SO13 a different Engine.IO path cannot admit the class namespace',async()=>{await deny(client(await issue(),{path:'/api/v1/classes/other-socket'}));});
test('SO14 two authorized classmates receive empty post-commit notices; foreign class cannot join',async()=>{
  const second=client(await issue(classId,fixture.f.secondStudent.secret),{secret:fixture.f.secondStudent.secret});expect((await admit(second)).kind).toBe('CONNECTED');
  if(!(notices.get(second)?.length))await event(second,'sync.required');
  const one=event(probe,'sync.required'),two=event(second,'sync.required');
  const response=await fixture.request('POST',`/sessions/${classId}/messages`,{commandId:randomUUID(),text:'Texto sintético que no debe viajar por socket'},fixture.f.teacher.secret);expect(response.status).toBe(201);await response.body?.cancel();await Promise.all([one,two]);
  for(const socket of [probe,second])for(const payload of notices.get(socket)??[])expect(typeof payload==='object'&&payload!==null&&!Array.isArray(payload)&&Object.keys(payload).length===0).toBe(true);
  await deny(client(await issue(),{secret:fixture.f.otherStudent.secret}));
});
test('SO15 revocation closes an already-open connection within the auxiliary sweep bound',async()=>{
  const closed=event(probe,'disconnect');await fixture.f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[fixture.f.student.sessionId]);await closed;expect(probe.connected).toBe(false);
});
test('SO15b revoking one classmate closes only that socket; the revalidated classmate still gets the next notice',async()=>{
  const second=client(await issue(classId,fixture.f.secondStudent.secret),{secret:fixture.f.secondStudent.secret});expect((await admit(second)).kind).toBe('CONNECTED');
  if(!(notices.get(second)?.length))await event(second,'sync.required');
  const closed=event(probe,'disconnect');await fixture.f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[fixture.f.student.sessionId]);
  // Un aviso de aula revalida a ambos en la misma transacción: solo el revocado se cierra.
  const notice=event(second,'sync.required');
  const response=await fixture.request('POST',`/sessions/${classId}/messages`,{commandId:randomUUID(),text:'Aviso tras revocar a un compañero'},fixture.f.teacher.secret);
  expect(response.status).toBe(201);await response.body?.cancel();await Promise.all([closed,notice]);
  expect(probe.connected).toBe(false);expect(second.connected).toBe(true);
});
test('SO16 the original enrollment end closes an open temporal-student connection',async()=>{
  const socket=client(await issue(classId,fixture.f.temporalStudent.secret),{secret:fixture.f.temporalStudent.secret});expect((await admit(socket)).kind).toBe('CONNECTED');
  const closed=event(socket,'disconnect');await fixture.f.set(fixture.f.validUntil);await closed;expect(socket.connected).toBe(false);
});
test('SO17 reassignment closes the former teacher while the enrolled student remains authorized',async()=>{
  const socket=client(await issue(classId,fixture.f.teacher.secret),{secret:fixture.f.teacher.secret});expect((await admit(socket)).kind).toBe('CONNECTED');const closed=event(socket,'disconnect');
  await fixture.f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[fixture.f.groupId,fixture.f.otherTeacher.userId]);await closed;expect(probe.connected).toBe(true);
});
test('SO18 background notices, delta polling and additional tickets never renew the student session',async()=>{
  const before=await activity();await issue();const notice=event(probe,'sync.required');
  const response=await fixture.request('POST',`/sessions/${classId}/messages`,{commandId:randomUUID(),text:'Ensayo pasivo'},fixture.f.teacher.secret);expect(response.status).toBe(201);await response.body?.cancel();await notice;
  expect((await fixture.request('GET',`/sessions/${classId}/changes?after=0`)).status).toBe(200);expect(await activity()).toEqual(before);
});
test('SO19 an actual Engine.IO heartbeat cannot renew inactivity or absolute expiry',async()=>{
  const before=await activity();await new Promise<void>((resolve,reject)=>{
    const engine=probe.io.engine,done=()=>{clearTimeout(timer);engine.off('ping',done);resolve();};
    const timer=setTimeout(()=>{engine.off('ping',done);reject(new Error('Real Engine.IO heartbeat was not observed.'));},35000);engine.once('ping',done);
  });expect(await activity()).toEqual(before);
},40000);
test('SO20 forged business events never create messages, move rooms or renew the session',async()=>{
  const before=await activity(),count=async()=>(await fixture.f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1',[classId])).rows[0].n;
  const initial=await count();probe.emit('message.send',{commandId:randomUUID(),text:'No autorizado por socket'});probe.emit('class.join',{classId:fixture.f.otherLive.id});
  await new Promise(r=>setTimeout(r,100));expect(await count()).toBe(initial);expect(await activity()).toEqual(before);
});
test('SO21 four sockets per actor include other sessions of the same account; closing releases a slot',async()=>{
  const secret=await siblingSession();
  for(let i=0;i<3;i++){const socket=client(await issue());expect((await admit(socket)).kind).toBe('CONNECTED');}
  await deny(client(await issue(classId,secret),{secret}));
  probe.disconnect();await new Promise(r=>setTimeout(r,50));
  expect((await admit(client(await issue(classId,secret),{secret}))).kind).toBe('CONNECTED');
});
test('SO22 at most four unconsumed tickets per session; consuming one releases a pending slot',async()=>{
  const pending=[];for(let i=0;i<4;i++)pending.push(await issue());
  const rejected=await fixture.request('POST',ticketRoute(),{});expect(rejected.status).toBe(429);await rejected.body?.cancel();
  expect((await admit(client(pending[0]))).kind).toBe('CONNECTED');await issue();
});
test('SO23 finalization keeps authorized history but cannot authorize a new chat write',async()=>{
  const notice=event(probe,'sync.required');const response=await fixture.request('POST',`/sessions/${classId}/finish`,{commandId:randomUUID(),expectedRevision:'2'},fixture.f.teacher.secret);expect(response.status).toBe(200);await response.body?.cancel();await notice;
  expect((await fixture.request('GET',`/sessions/${classId}/messages`)).status).toBe(200);
  expect((await fixture.request('POST',`/sessions/${classId}/messages`,{commandId:randomUUID(),text:'Tardío'})).status).toBe(409);
});
test('SO24 a rolled-back send never produces a sync notice or a new message',async()=>{
  await fixture.f.isolated.ownerQuery(`CREATE FUNCTION reject_socket_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW."classId"='${classId}'::uuid AND NEW.operation::text='SEND' THEN RAISE EXCEPTION 'Synthetic socket audit failure' USING ERRCODE='XX000'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER socket_audit_failure BEFORE INSERT ON "ClassAuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_socket_audit();`);
  const before=notices.get(probe)!.length,count=(await fixture.f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1',[classId])).rows[0].n;
  const response=await fixture.request('POST',`/sessions/${classId}/messages`,{commandId:randomUUID(),text:'No confirmado'},fixture.f.teacher.secret);expect(response.status).toBe(503);await response.body?.cancel();
  await new Promise(r=>setTimeout(r,100));expect(notices.get(probe)!.length).toBe(before);
  expect((await fixture.f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1',[classId])).rows[0].n).toBe(count);
});
test('SO25 even a sibling session of the same account cannot consume the original session ticket',async()=>{
  const ticket=await issue(),secret=await siblingSession();await deny(client(ticket,{secret}));
});
test('SO26 a changed authorization version invalidates a ticket issued before the change',async()=>{
  const ticket=await issue();await fixture.f.pool.query('UPDATE "User" SET "authVersion"="authVersion"+1 WHERE id=$1',[fixture.f.student.userId]);await deny(client(ticket));
});
test('SO27 real application shutdown closes the socket server before closing its database',async()=>{
  const order:string[]=[],database=fixture.http.database,original=database.close.bind(database);
  fixture.http.app.getHttpServer().once('close',()=>order.push('HTTP_CLOSED'));
  database.close=async()=>{order.push('DATABASE_CLOSE');await original();};
  try{
    const closed=event(probe,'disconnect');await fixture.http.app.close();await closed;
    expect(order.slice(0,2)).toEqual(['HTTP_CLOSED','DATABASE_CLOSE']);expect(probe.connected).toBe(false);
  }finally{database.close=original;}
});
